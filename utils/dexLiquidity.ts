import { Address } from "viem";
import { base, mainnet, optimism } from "viem/chains";
import { ADDRESS, ChainId } from "@frankencoin/zchf";
import { getAmountsForLiquidity, getSqrtRatioAtTick } from "./uniswapV3Math";

// A pool is either a concentrated liquidity pool in the style of Uniswap V3, which includes Aerodrome Slipstream, or a
// Curve twocrypto-ng pool of version 2.1 or later, which follows the stableswap invariant around its price scale.
export type DexPool = {
	address: Address;
	kind: "concentrated" | "curve";
};

export type Dex = {
	key: string;
	name: string;
	chainId: ChainId;
	zchf: Address;
	color: string;
	pools: DexPool[];
};

// The decentralized exchanges with relevant ZCHF liquidity against dollar tokens, in the order they are stacked in the
// liquidity overview at /amplifier. The colors are chosen to stay distinguishable with a color vision deficiency.
export const DEXES: Dex[] = [
	{
		key: "uniswap-mainnet",
		name: "Uniswap on Ethereum",
		chainId: mainnet.id,
		zchf: ADDRESS[mainnet.id].frankencoin,
		color: "#257DE0",
		pools: [{ address: "0x8E4318E2cb1ae291254B187001a59a1f8ac78cEF", kind: "concentrated" }], // ZCHF / USDT 0.01%
	},
	{
		key: "uniswap-optimism",
		name: "Uniswap on Optimism",
		chainId: optimism.id,
		zchf: ADDRESS[optimism.id].ccipBridgedFrankencoin,
		color: "#EE7FAC",
		pools: [
			{ address: "0xC8A2E29D58B91C37a9d8DC6ab2535EB0b42C8F4b", kind: "concentrated" }, // USDC / ZCHF 0.05%
			{ address: "0x56C7e6B073EA8437936B503F583D91d8651EE064", kind: "concentrated" }, // USDC / ZCHF 0.01%
		],
	},
	{
		key: "aerodrome-base",
		name: "Aerodrome on Base",
		chainId: base.id,
		zchf: ADDRESS[base.id].ccipBridgedFrankencoin,
		color: "#F2A600",
		pools: [{ address: "0x80891885537e20E240987385490017Fc03D9d7Ed", kind: "concentrated" }], // USDC / ZCHF 0.05%
	},
	{
		key: "curve-mainnet",
		name: "Curve on Ethereum",
		chainId: mainnet.id,
		zchf: ADDRESS[mainnet.id].frankencoin,
		color: "#008A17",
		pools: [{ address: "0x027B40F5917FCd0eac57d7015e120096A5F92ca9", kind: "curve" }], // crvUSD / ZCHF
	},
];

// How far around the current price of a pool its liquidity is looked at, in ticks of 0.01%. This is about 35% up and
// 26% down, far more than where liquidity for a pair of stable currencies is of any use.
export const LIQUIDITY_SCAN_TICKS = 3000;

// The capital a pool holds for trades within a price range, with prices in USD per ZCHF. Below the current price, it
// is USD that buys ZCHF as the price falls through the range. Above, it is ZCHF that is sold as the price rises.
export type LiquiditySegment = {
	low: number;
	high: number;
	zchf: number;
	usd: number;
};

export type PoolLiquidity = {
	kind: DexPool["kind"];
	price: number; // current price in USD per ZCHF
	zchf: number; // all ZCHF in the pool
	usd: number; // all USD tokens in the pool
	segments: LiquiditySegment[];
};

export type ConcentratedPoolState = {
	zchfIsToken0: boolean;
	usdDecimals: number;
	sqrtPriceX96: bigint;
	tick: number;
	liquidity: bigint; // liquidity that is active at the current tick
	tickLow: number; // range the ticks are known for
	tickHigh: number;
	ticks: { tick: number; liquidityNet: bigint }[]; // all initialized ticks within that range
};

/// @dev The price of ZCHF in USD at a tick of a concentrated liquidity pool.
export function tickToUsdPerZchf(tick: number, zchfIsToken0: boolean, usdDecimals: number): number {
	// the raw price is token1 per token0 in their smallest units
	const raw = Math.pow(1.0001, tick);
	return zchfIsToken0 ? raw * Math.pow(10, 18 - usdDecimals) : 1 / (raw * Math.pow(10, usdDecimals - 18));
}

/// @dev Splits the scanned range of a concentrated liquidity pool at its initialized ticks, between which the
///      liquidity is constant, and determines the tokens each part holds at the current price.
export function concentratedSegments(state: ConcentratedPoolState): LiquiditySegment[] {
	const { zchfIsToken0, usdDecimals, sqrtPriceX96, tick, tickLow, tickHigh } = state;
	if (tick < tickLow || tick >= tickHigh) return [];

	const liquidityNet = new Map(state.ticks.map((t) => [t.tick, t.liquidityNet]));
	const inner = Array.from(liquidityNet.keys())
		.filter((t) => t > tickLow && t < tickHigh)
		.sort((a, b) => a - b);
	const bounds = [tickLow, ...inner, tickHigh];

	// The pool only knows the liquidity at the current tick. Crossing an initialized tick upwards adds its net
	// liquidity, crossing it downwards removes it.
	const current = bounds.findIndex((bound, i) => i + 1 < bounds.length && bound <= tick && tick < bounds[i + 1]);
	const liquidity: bigint[] = new Array(bounds.length - 1).fill(0n);
	liquidity[current] = state.liquidity;
	for (let i = current + 1; i < liquidity.length; i++) liquidity[i] = liquidity[i - 1] + (liquidityNet.get(bounds[i]) ?? 0n);
	for (let i = current - 1; i >= 0; i--) liquidity[i] = liquidity[i + 1] - (liquidityNet.get(bounds[i + 1]) ?? 0n);

	return liquidity.map((amount, i) => {
		// a pool that changed while its ticks were read can leave a small inconsistency
		const active = amount > 0n ? amount : 0n;
		const amounts = getAmountsForLiquidity(
			sqrtPriceX96,
			getSqrtRatioAtTick(bounds[i]),
			getSqrtRatioAtTick(bounds[i + 1]),
			active,
			false
		);
		const priceA = tickToUsdPerZchf(bounds[i], zchfIsToken0, usdDecimals);
		const priceB = tickToUsdPerZchf(bounds[i + 1], zchfIsToken0, usdDecimals);
		return {
			low: Math.min(priceA, priceB),
			high: Math.max(priceA, priceB),
			zchf: Number(zchfIsToken0 ? amounts.amount0 : amounts.amount1) / 1e18,
			usd: Number(zchfIsToken0 ? amounts.amount1 : amounts.amount0) / Math.pow(10, usdDecimals),
		};
	});
}

export type StableswapPoolState = {
	usd: number; // balance of the USD token
	zchf: number; // balance of ZCHF
	priceScale: number; // price in USD per ZCHF around which the pool concentrates its liquidity
	amplification: number; // A of the stableswap invariant, times the number of coins
};

// The stableswap invariant for two coins with balances x and y, of which y is scaled to the value of x:
// A (x + y) + D = A D + D^3 / (4 x y)
// Dividing the balances by D leaves one curve for all pool sizes: A (x + y) + 1 = A + 1 / (4 x y)

/// @dev Normalized balance of the other coin for the given normalized balance of one coin.
function stableswapOther(x: number, a: number): number {
	// solution of the quadratic equation a y^2 + b y - 1 / (4 x) = 0, in the form that does not cancel out for large x
	const b = a * (x - 1) + 1;
	const root = Math.sqrt(b * b + a / x);
	return b > 0 ? 1 / (2 * x * (b + root)) : (root - b) / (2 * a);
}

/// @dev Price of the coin with normalized balance y in terms of the coin with normalized balance x.
function stableswapPrice(x: number, a: number): number {
	const y = stableswapOther(x, a);
	return (a + 1 / (4 * x * y * y)) / (a + 1 / (4 * x * x * y));
}

/// @dev Finds the argument at which a function that rises with it reaches zero.
function bisect(f: (value: number) => number, low: number, high: number): number {
	for (let i = 0; i < 100; i++) {
		const middle = (low + high) / 2;
		if (f(middle) < 0) low = middle;
		else high = middle;
	}
	return (low + high) / 2;
}

/// @dev The invariant D of a pool, which is what its balances add up to when they are of equal value, or zero for
///      a pool without liquidity.
function stableswapInvariant(state: StableswapPoolState): number {
	const { usd, amplification: a } = state;
	const zchf = state.zchf * state.priceScale; // scaled to the value of the USD token
	if (!(usd > 0 && zchf > 0 && a > 0)) return 0;
	return bisect((d) => d ** 3 / (4 * usd * zchf) + (a - 1) * d - a * (usd + zchf), 0, 2 * (usd + zchf));
}

/// @dev The current price of a Curve pool following the stableswap invariant in USD per ZCHF, ignoring fees.
export function stableswapCurrentPrice(state: StableswapPoolState): number {
	const d = stableswapInvariant(state);
	return d > 0 ? stableswapPrice(state.usd / d, state.amplification) * state.priceScale : 0;
}

/// @dev The tokens a Curve pool following the stableswap invariant holds for trades in each of the given number of
///      equal parts of the price range, ignoring fees.
export function stableswapSegments(state: StableswapPoolState, low: number, high: number, parts: number): LiquiditySegment[] {
	const { priceScale, amplification: a } = state;
	const d = stableswapInvariant(state);
	if (!(d > 0 && low > 0 && high > low)) return [];

	const current = state.usd / d;
	// with more USD and less ZCHF in the pool, ZCHF is worth more, so the price rises with the balance of USD
	const balanceAt = (price: number) => Math.exp(bisect((log) => stableswapPrice(Math.exp(log), a) * priceScale - price, -40, 40));

	const segments: LiquiditySegment[] = [];
	let from = balanceAt(low);
	for (let i = 1; i <= parts; i++) {
		const to = balanceAt(low + ((high - low) * i) / parts);
		// what the pool holds now is on one side of the current balance USD and on the other ZCHF
		const split = Math.min(Math.max(current, from), to);
		segments.push({
			low: low + ((high - low) * (i - 1)) / parts,
			high: low + ((high - low) * i) / parts,
			zchf: ((stableswapOther(split, a) - stableswapOther(to, a)) * d) / priceScale,
			usd: (split - from) * d,
		});
		from = to;
	}

	return segments;
}

// Capital within a price range, in one denomination
export type CapitalSegment = {
	low: number;
	high: number;
	value: number;
};

/// @dev The capital between each two neighbors of the given ascending prices, with the capital of each segment spread
///      evenly over its price range.
export function capitalBetween(segments: CapitalSegment[], prices: number[]): number[] {
	const capital: number[] = new Array(Math.max(prices.length - 1, 0)).fill(0);
	for (const segment of segments) {
		const width = segment.high - segment.low;
		if (!(width > 0) || segment.value == 0) continue;
		for (let i = 0; i < capital.length; i++) {
			const overlap = Math.min(segment.high, prices[i + 1]) - Math.max(segment.low, prices[i]);
			if (overlap > 0) capital[i] += (segment.value * overlap) / width;
		}
	}
	return capital;
}

/// @dev The price range beyond which the capital per unit of price stays below the given share of its peak, looking
///      at the given number of equal steps between the lowest and the highest price of the segments.
export function priceRangeOfDensity(segments: CapitalSegment[], share: number, steps: number = 1000): [number, number] | undefined {
	const low = Math.min(...segments.map((segment) => segment.low));
	const high = Math.max(...segments.map((segment) => segment.high));
	if (!(high > low)) return undefined;

	// with steps of equal width, the capital of a step stands for its density
	const prices = Array.from({ length: steps + 1 }, (_, i) => low + ((high - low) * i) / steps);
	const capital = capitalBetween(segments, prices);
	const threshold = Math.max(...capital) * share;
	if (!(threshold > 0)) return undefined;

	const dense = capital.map((value, i) => (value >= threshold ? i : -1)).filter((i) => i >= 0);
	return [prices[dense[0]], prices[dense[dense.length - 1] + 1]];
}

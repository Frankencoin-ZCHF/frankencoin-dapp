import { useEffect, useState } from "react";
import { Address, erc20Abi, formatUnits } from "viem";
import { readContracts } from "wagmi/actions";
import { ChainId } from "@frankencoin/zchf";
import { WAGMI_CONFIG } from "../app.config";
import { ConcentratedPoolABI, CurveTwocryptoABI } from "../abis/DexPools";
import { normalizeAddress } from "@utils";
import {
	DEXES,
	Dex,
	LIQUIDITY_SCAN_TICKS,
	PoolLiquidity,
	concentratedSegments,
	stableswapCurrentPrice,
	stableswapSegments,
	tickToUsdPerZchf,
} from "../utils/dexLiquidity";

export type DexLiquidity = {
	dex: Dex;
	pools: PoolLiquidity[];
	// whether a pool of the exchange is missing because it could not be read
	incomplete: boolean;
};

// A Curve pool spreads its liquidity smoothly over all prices. This is the number of equal parts into which the
// price range is split to capture that, enough to appear smooth in a chart that shows a fraction of the range.
const CURVE_PARTS = 1500;

/// Reads the liquidity around the current price of a Uniswap V3 or Aerodrome Slipstream pool from its ticks.
async function loadConcentratedPool(chainId: ChainId, zchf: Address, address: Address): Promise<PoolLiquidity> {
	const pool = { chainId, address, abi: ConcentratedPoolABI } as const;
	const [token0, token1, tickSpacing, liquidity, slot0] = await readContracts(WAGMI_CONFIG, {
		allowFailure: false,
		contracts: [
			{ ...pool, functionName: "token0" },
			{ ...pool, functionName: "token1" },
			{ ...pool, functionName: "tickSpacing" },
			{ ...pool, functionName: "liquidity" },
			{ ...pool, functionName: "slot0" },
		],
	});
	const zchfIsToken0 = normalizeAddress(token0) === normalizeAddress(zchf);
	const usd = zchfIsToken0 ? token1 : token0;
	const [sqrtPriceX96, tick] = slot0;
	const tickLow = tick - LIQUIDITY_SCAN_TICKS;
	const tickHigh = tick + LIQUIDITY_SCAN_TICKS;

	// The pool keeps one bit per possible tick, 256 of them per word, telling whether the tick is initialized
	const wordOf = (value: number) => Math.floor(value / tickSpacing) >> 8;
	const words = Array.from({ length: wordOf(tickHigh) - wordOf(tickLow) + 1 }, (_, i) => wordOf(tickLow) + i);
	const [[usdDecimals, zchfBalance, usdBalance], bitmaps] = await Promise.all([
		readContracts(WAGMI_CONFIG, {
			allowFailure: false,
			contracts: [
				{ chainId, address: usd, abi: erc20Abi, functionName: "decimals" },
				{ chainId, address: zchf, abi: erc20Abi, functionName: "balanceOf", args: [address] },
				{ chainId, address: usd, abi: erc20Abi, functionName: "balanceOf", args: [address] },
			],
		}),
		readContracts(WAGMI_CONFIG, {
			allowFailure: false,
			contracts: words.map((word) => ({ ...pool, functionName: "tickBitmap", args: [word] } as const)),
		}),
	]);

	const initialized: number[] = [];
	bitmaps.forEach((bitmap, i) => {
		for (let bit = 0; bit < 256; bit++) {
			const initializedTick = (words[i] * 256 + bit) * tickSpacing;
			if ((bitmap >> BigInt(bit)) & 1n && initializedTick > tickLow && initializedTick < tickHigh) initialized.push(initializedTick);
		}
	});
	const ticks =
		initialized.length == 0
			? []
			: await readContracts(WAGMI_CONFIG, {
					allowFailure: false,
					contracts: initialized.map((initializedTick) => ({ ...pool, functionName: "ticks", args: [initializedTick] } as const)),
			  });

	// the price within the current tick, which the pool stores as its square root
	const priceInTick = Math.log(Number(sqrtPriceX96) / 2 ** 96) / Math.log(Math.sqrt(1.0001));
	return {
		kind: "concentrated",
		price: tickToUsdPerZchf(priceInTick, zchfIsToken0, usdDecimals),
		zchf: Number(formatUnits(zchfBalance, 18)),
		usd: Number(formatUnits(usdBalance, usdDecimals)),
		segments: concentratedSegments({
			zchfIsToken0,
			usdDecimals,
			sqrtPriceX96,
			tick,
			liquidity,
			tickLow,
			tickHigh,
			ticks: initialized.map((initializedTick, i) => ({ tick: initializedTick, liquidityNet: ticks[i][1] })),
		}),
	};
}

/// Derives the liquidity around the current price of a Curve twocrypto-ng pool from its balances and parameters.
async function loadCurvePool(chainId: ChainId, zchf: Address, address: Address): Promise<PoolLiquidity> {
	const pool = { chainId, address, abi: CurveTwocryptoABI } as const;
	const [coin0, coin1, balance0, balance1, amplification, priceScale] = await readContracts(WAGMI_CONFIG, {
		allowFailure: false,
		contracts: [
			{ ...pool, functionName: "coins", args: [0n] },
			{ ...pool, functionName: "coins", args: [1n] },
			{ ...pool, functionName: "balances", args: [0n] },
			{ ...pool, functionName: "balances", args: [1n] },
			{ ...pool, functionName: "A" },
			{ ...pool, functionName: "price_scale" },
		],
	});
	const [decimals0, decimals1] = await readContracts(WAGMI_CONFIG, {
		allowFailure: false,
		contracts: [
			{ chainId, address: coin0, abi: erc20Abi, functionName: "decimals" },
			{ chainId, address: coin1, abi: erc20Abi, functionName: "decimals" },
		],
	});

	const zchfIsCoin0 = normalizeAddress(coin0) === normalizeAddress(zchf);
	const amount0 = Number(formatUnits(balance0, decimals0));
	const amount1 = Number(formatUnits(balance1, decimals1));
	// the pool scales the second coin with the price it has in terms of the first
	const scale = Number(formatUnits(priceScale, 18));
	const state = {
		usd: zchfIsCoin0 ? amount1 : amount0,
		zchf: zchfIsCoin0 ? amount0 : amount1,
		priceScale: zchfIsCoin0 ? 1 / scale : scale,
		// the pool returns A times the number of coins and a precision of 10000
		amplification: (Number(amplification) * 2) / 10_000,
	};

	// same range around the current price as for the concentrated pools
	const price = stableswapCurrentPrice(state);
	const reach = Math.pow(1.0001, LIQUIDITY_SCAN_TICKS);
	const segments = stableswapSegments(state, price / reach, price * reach, CURVE_PARTS);
	return { kind: "curve", price, zchf: state.zchf, usd: state.usd, segments };
}

/**
 * Loads the liquidity that the decentralized exchanges hold for trading ZCHF against dollar tokens, and at which
 * prices they hold it, directly from the pools. Read once, as liquidity moves slowly.
 */
export const useDexLiquidity = (): { dexes: DexLiquidity[]; isLoading: boolean } => {
	const [dexes, setDexes] = useState<DexLiquidity[]>([]);
	const [isLoading, setLoading] = useState<boolean>(true);

	useEffect(() => {
		let stale = false;

		const fetcher = async function () {
			const loaded = await Promise.all(
				DEXES.map(async (dex): Promise<DexLiquidity> => {
					const pools = await Promise.allSettled(
						dex.pools.map((pool) =>
							pool.kind == "curve"
								? loadCurvePool(dex.chainId, dex.zchf, pool.address)
								: loadConcentratedPool(dex.chainId, dex.zchf, pool.address)
						)
					);
					return {
						dex,
						pools: pools.flatMap((pool) => (pool.status == "fulfilled" ? [pool.value] : [])),
						incomplete: pools.some((pool) => pool.status == "rejected"),
					};
				})
			);
			if (stale) return;
			setDexes(loaded);
			setLoading(false);
		};

		fetcher();
		return () => {
			stale = true;
		};
	}, []);

	return { dexes, isLoading };
};

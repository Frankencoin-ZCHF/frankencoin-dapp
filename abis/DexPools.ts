import { parseAbi } from "viem";

// What it takes to read the liquidity of a concentrated liquidity pool. Uniswap V3 and Aerodrome Slipstream pools
// differ in what slot0() and ticks() return, but agree on the leading values, which are the only ones declared.
export const ConcentratedPoolABI = parseAbi([
	"function token0() view returns (address)",
	"function token1() view returns (address)",
	"function tickSpacing() view returns (int24)",
	"function liquidity() view returns (uint128)",
	"function slot0() view returns (uint160 sqrtPriceX96, int24 tick)",
	"function tickBitmap(int16 wordPosition) view returns (uint256)",
	"function ticks(int24 tick) view returns (uint128 liquidityGross, int128 liquidityNet)",
]);

// Curve twocrypto-ng pool
export const CurveTwocryptoABI = parseAbi([
	"function coins(uint256 index) view returns (address)",
	"function balances(uint256 index) view returns (uint256)",
	"function A() view returns (uint256)",
	"function price_scale() view returns (uint256)",
]);

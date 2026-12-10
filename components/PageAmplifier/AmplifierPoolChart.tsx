import { Address, formatUnits } from "viem";
import { useConnection } from "wagmi";
import AppCard from "@components/AppCard";
import { AmplifierPriceView, AmplifierStats, formatForexDeviation } from "../../hooks/useAmplifier";
import { AmplifiedPositionInfo } from "../../hooks/useAmplifiedPositions";
import { FormatType, formatCurrency, shortenAddress } from "@utils";
import { getAmountsForLiquidity, getSqrtRatioAtTick } from "../../utils/uniswapV3Math";
import PriceDensityChart, { DensityLayer, PriceMarker, formatPrice } from "./PriceDensityChart";

const OWN_COLOR = "#0F80F0"; // highlight: positions of the acting account
const OTHER_COLOR = "#6B7280"; // de-emphasized context: everyone else's positions
const PRICE_COLOR = "#F59E0B";
const ANCHOR_COLOR = "#9CA3AF";
const FOREX_COLOR = "#10B981";
const LIMIT_COLOR = "#6B7280";

interface Props {
	stats: AmplifierStats;
	priceView: AmplifierPriceView;
	positions: AmplifiedPositionInfo[];
	overwrite?: Address;
}

type Block = {
	address: Address;
	isOwn: boolean;
	low: number; // price range in the displayed orientation
	high: number;
	value: number; // total capital at the current price, in the displayed denomination
	density: number; // value per unit of price, which the chart scales to the block's height
};

/**
 * Visualizes how the pool's amplified liquidity is distributed over the price range.
 * Each position is a block: its width is the position's price range and its height the
 * capital per 1% change of the current price, so the block's area equals the position's
 * total value in ZCHF. Blocks are stacked with the largest positions at the bottom.
 */
export default function AmplifierPoolChart({ stats, priceView, positions, overwrite }: Props) {
	const { address: connected } = useConnection();
	const account = (overwrite ?? connected)?.toLowerCase();
	const priceUnit = priceView.unit;
	// capital follows the price denominator: ZCHF amounts on a ZCHF/USD axis, USD on a USD/ZCHF axis
	const valueUnit = priceView.inverted ? stats.usdSymbol || "USD" : stats.zchfSymbol;

	const blocks: Block[] = positions
		.filter((position) => position.liquidity > 0n && stats.sqrtPriceX96 > 0n && stats.pricePerUsd > 0)
		.map((position) => {
			const sqrtA = getSqrtRatioAtTick(position.tickLow);
			const sqrtB = getSqrtRatioAtTick(position.tickHigh);
			const amounts = getAmountsForLiquidity(stats.sqrtPriceX96, sqrtA, sqrtB, position.liquidity, false);
			const usdAmount = stats.zchfIsToken0 ? amounts.amount1 : amounts.amount0;
			const zchfAmount = stats.zchfIsToken0 ? amounts.amount0 : amounts.amount1;
			const zchfValue = Number(formatUnits(zchfAmount, 18)) + Number(formatUnits(usdAmount, stats.usdDecimals)) * stats.pricePerUsd;
			const value = priceView.inverted ? zchfValue * stats.usdPerZchf : zchfValue;
			const priceAtLow = priceView.atTick(position.tickLow);
			const priceAtHigh = priceView.atTick(position.tickHigh);
			const low = Math.min(priceAtLow, priceAtHigh);
			const high = Math.max(priceAtLow, priceAtHigh);
			return {
				address: position.address,
				isOwn: !!account && position.owner.toLowerCase() === account,
				low,
				high,
				value,
				density: high > low ? value / (high - low) : 0,
			};
		})
		.filter((block) => block.value > 0 && block.density > 0)
		.sort((a, b) => b.value - a.value); // stacked in this order, so the largest ends up at the bottom

	// without any liquidity the chart still shows the price axis with its markers
	const empty = blocks.length === 0;
	// the markers alone cannot size the chart, so bail out only if even those are missing
	if (empty && stats.minimumTick === stats.maximumTick && priceView.current <= 0) return null;

	const edges = blocks.flatMap((block) => [block.low, block.high]);
	// the x axis spans exactly the amplifier's allowed price range, from its lower to its upper
	// limit, even when the actual positions only occupy a narrow part of it
	const bounds = [priceView.atTick(stats.minimumTick), priceView.atTick(stats.maximumTick)];
	const rangeLow = Math.min(...bounds);
	const rangeHigh = Math.max(...bounds);
	const hasRange = rangeLow > 0 && rangeHigh > rangeLow;
	const prices = [priceView.current, priceView.anchor, priceView.forex, ...bounds].filter((price) => price > 0);
	const span = Math.max(...edges, ...prices) - Math.min(...edges, ...prices);
	const pad = span > 0 ? span * 0.05 : Math.max(...edges, ...prices) * 0.01;
	const xMin = hasRange ? rangeLow : Math.min(...edges, ...prices) - pad;
	const xMax = hasRange ? rangeHigh : Math.max(...edges, ...prices) + pad;

	const colorOf = (block: Block) => (block.isOwn ? OWN_COLOR : OTHER_COLOR);
	const isWithin = (block: Block, price: number) => price >= block.low && price < block.high;
	const layers: DensityLayer[] = blocks.map((block) => ({
		name: shortenAddress(block.address),
		color: colorOf(block),
		density: (low) => (isWithin(block, low) ? block.density : 0),
	}));

	const markers: PriceMarker[] = [
		...(hasRange
			? [
					{ price: xMin, label: `Lower limit ${formatPrice(xMin)}`, color: LIMIT_COLOR, limit: "lower" as const },
					{ price: xMax, label: `Upper limit ${formatPrice(xMax)}`, color: LIMIT_COLOR, limit: "upper" as const },
			  ]
			: []),
		{
			price: priceView.current,
			label: `Current ${formatPrice(priceView.current)}${formatForexDeviation(priceView)}`,
			color: PRICE_COLOR,
		},
		...(priceView.anchor > 0
			? [
					{
						price: priceView.anchor,
						label: `Anchor ${formatPrice(priceView.anchor)}`,
						color: ANCHOR_COLOR,
						dashed: true,
						offsetY: 20,
					},
			  ]
			: []),
		...(priceView.forex > 0
			? [{ price: priceView.forex, label: `Forex ${formatPrice(priceView.forex)}`, color: FOREX_COLOR, dashed: true, offsetY: 40 }]
			: []),
	];

	const hasOwn = blocks.some((block) => block.isOwn);
	const hasOther = blocks.some((block) => !block.isOwn);

	return (
		<AppCard>
			<div>
				<div className="text-lg font-bold text-center">Liquidity Distribution</div>
				<div className="mt-2 text-text-secondary">
					{empty ? (
						<>
							No liquidity is currently provided through this amplifier. The markers show where the current, anchor and forex
							prices sit within the allowed range, which the axis spans from its lower to its upper limit.
						</>
					) : (
						<>
							Each block is a position: its width is the position&apos;s price range and its area the position&apos;s current
							value in {valueUnit}. The largest positions are at the bottom.
						</>
					)}
				</div>
			</div>

			<div className="flex flex-row justify-center gap-6 text-sm text-text-secondary">
				{hasOwn && (
					<div className="flex items-center gap-2">
						<span className="h-3 w-3 rounded-sm" style={{ backgroundColor: OWN_COLOR }}></span>
						Your positions
					</div>
				)}
				{hasOther && (
					<div className="flex items-center gap-2">
						<span className="h-3 w-3 rounded-sm" style={{ backgroundColor: OTHER_COLOR }}></span>
						{hasOwn ? "Other positions" : "Positions"}
					</div>
				)}
			</div>

			<PriceDensityChart
				layers={layers}
				edges={edges}
				xMin={xMin}
				xMax={xMax}
				markers={markers}
				referencePrice={priceView.current}
				priceUnit={priceUnit}
				valueUnit={valueUnit}
				tooltipRows={(price) =>
					blocks
						.filter((block) => isWithin(block, price))
						.map((block) => ({
							color: colorOf(block),
							label: shortenAddress(block.address),
							value: `${formatCurrency(block.value, 0, 0, FormatType.us)} ${valueUnit}`,
						}))
				}
			/>
		</AppCard>
	);
}

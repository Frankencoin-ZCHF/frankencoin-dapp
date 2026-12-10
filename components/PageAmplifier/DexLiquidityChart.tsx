import { useMemo } from "react";
import AppCard from "@components/AppCard";
import { useDexLiquidity } from "@hooks";
import { FormatType, formatCurrency } from "@utils";
import { CapitalSegment, capitalBetween, priceRangeOfDensity } from "../../utils/dexLiquidity";
import PriceDensityChart, { DensityLayer, PriceMarker, PriceTooltipRow, formatPrice } from "./PriceDensityChart";

// the exchanges carry the colors, so the forex marker stays neutral
const FOREX_COLOR = "#6B7280";

// The price axis ends where the liquidity gets thinner than this share of its peak, which is too thin to be seen.
// Otherwise, liquidity spread thinly over prices far from the current one would squeeze everything else together.
const VISIBLE_SHARE = 0.01;

interface Props {
	inverted: boolean; // false: prices as ZCHF per USD and capital in ZCHF, true: USD per ZCHF and capital in USD
	usdPerChf: number; // forex reference rate, 0 while unknown
}

/**
 * Visualizes at which prices the decentralized exchanges hold how much liquidity for trading ZCHF against dollar
 * tokens, which all count as one dollar. The exchanges are stacked, and the area of each equals the capital it holds
 * for trades within the shown price range.
 */
export default function DexLiquidityChart({ inverted, usdPerChf }: Props) {
	const { dexes, isLoading } = useDexLiquidity();
	const priceUnit = inverted ? "USD/ZCHF" : "ZCHF/USD";
	const valueUnit = inverted ? "USD" : "ZCHF";

	const exchanges = useMemo(() => {
		// pool prices are USD per ZCHF, and each pool is valued at its own price
		const valueOf = (zchf: number, usd: number, price: number) => (inverted ? zchf * price + usd : zchf + usd / price);
		return dexes.map(({ dex, pools, incomplete }) => ({
			dex,
			incomplete,
			pools: pools
				.filter((pool) => pool.price > 0)
				.map((pool) => ({
					kind: pool.kind,
					price: inverted ? pool.price : 1 / pool.price,
					value: valueOf(pool.zchf, pool.usd, pool.price),
					segments: pool.segments.map(
						(segment): CapitalSegment => ({
							low: inverted ? segment.low : 1 / segment.high,
							high: inverted ? segment.high : 1 / segment.low,
							value: valueOf(segment.zchf, segment.usd, pool.price),
						})
					),
				})),
		}));
	}, [dexes, inverted]);

	const range = useMemo(
		() =>
			priceRangeOfDensity(
				exchanges.flatMap((exchange) => exchange.pools.flatMap((pool) => pool.segments)),
				VISIBLE_SHARE
			),
		[exchanges]
	);

	const pools = exchanges.flatMap((exchange) => exchange.pools);
	const total = pools.reduce((sum, pool) => sum + pool.value, 0);
	const formatValue = (value: number) => `${formatCurrency(value, 2, 2, FormatType.symbol)} ${valueUnit}`;

	if (isLoading || !range || !(total > 0)) {
		return (
			<AppCard>
				<div className="text-center text-text-secondary">
					{isLoading ? "Loading the liquidity of the exchanges..." : "The liquidity of the exchanges could not be loaded."}
				</div>
			</AppCard>
		);
	}

	const forex = usdPerChf > 0 ? (inverted ? usdPerChf : 1 / usdPerChf) : 0;
	// The pools differ in their price, so the capital density refers to their average price, weighted by capital
	const averagePrice = pools.reduce((sum, pool) => sum + pool.price * pool.value, 0) / total;

	const prices = [...range, ...pools.map((pool) => pool.price), ...(forex > 0 ? [forex] : [])];
	const pad = (Math.max(...prices) - Math.min(...prices)) * 0.05;
	const xMin = Math.min(...prices) - pad;
	const xMax = Math.max(...prices) + pad;

	const loaded = exchanges.filter((exchange) => exchange.pools.length > 0);
	const layers: DensityLayer[] = loaded.map((exchange) => {
		const segments = exchange.pools.flatMap((pool) => pool.segments);
		return {
			name: exchange.dex.name,
			color: exchange.dex.color,
			density: (low, high) => capitalBetween(segments, [low, high])[0] / (high - low),
		};
	});
	// Only the liquidity of concentrated pools changes in jumps. A Curve pool comes in parts far finer than the chart.
	const edges = pools
		.filter((pool) => pool.kind == "concentrated")
		.flatMap((pool) => pool.segments.flatMap((segment) => [segment.low, segment.high]));

	// The pools differ in their price, so there is no single current price. Each pool is marked where it trades now.
	const markers: PriceMarker[] = [
		...loaded.flatMap((exchange) => exchange.pools.map((pool) => ({ price: pool.price, color: exchange.dex.color }))),
		...(forex > 0 ? [{ price: forex, label: `Forex ${formatPrice(forex)}`, color: FOREX_COLOR, dashed: true }] : []),
	];

	// what it takes to move the price of each exchange from where it is to the given price
	const depthRows = (price: number): PriceTooltipRow[] => {
		const depths = loaded.map((exchange) =>
			exchange.pools.reduce(
				(sum, pool) => sum + capitalBetween(pool.segments, [Math.min(pool.price, price), Math.max(pool.price, price)])[0],
				0
			)
		);
		return [
			...loaded.map((exchange, i) => ({ color: exchange.dex.color, label: exchange.dex.name, value: formatValue(depths[i]) })),
			{ label: "Total", value: formatValue(depths.reduce((sum, depth) => sum + depth, 0)) },
		];
	};

	return (
		<AppCard>
			<div className="flex flex-row flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-text-secondary">
				{exchanges.map((exchange) => (
					<div className="flex items-center gap-2" key={exchange.dex.key}>
						<span className="h-3 w-3 rounded-sm" style={{ backgroundColor: exchange.dex.color }}></span>
						{exchange.dex.name}
						<span className="font-semibold text-text-primary">
							{exchange.pools.length > 0
								? formatValue(exchange.pools.reduce((sum, pool) => sum + pool.value, 0))
								: "unavailable"}
						</span>
						{exchange.incomplete && exchange.pools.length > 0 && <span>(incomplete)</span>}
					</div>
				))}
				<div className="flex items-center gap-2">
					Total
					<span className="font-semibold text-text-primary">{formatValue(total)}</span>
				</div>
			</div>

			<PriceDensityChart
				layers={layers}
				edges={edges}
				xMin={xMin}
				xMax={xMax}
				markers={markers}
				referencePrice={averagePrice}
				priceUnit={priceUnit}
				valueUnit={valueUnit}
				resolution={200}
				tooltipNote="Liquidity between here and the price of each pool"
				tooltipRows={depthRows}
			/>
		</AppCard>
	);
}

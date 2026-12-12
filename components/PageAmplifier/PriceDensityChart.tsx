import dynamic from "next/dynamic";
import { FormatType, escapeHtml, formatCurrency } from "@utils";

const ApexChart = dynamic(() => import("react-apexcharts"), { ssr: false });

export type DensityLayer = {
	name: string;
	color: string;
	// capital per unit of price between two neighboring points of the price axis
	density: (low: number, high: number) => number;
};

export type PriceMarker = {
	price: number;
	label?: string; // without a label, the marker is just a line
	color: string;
	dashed?: boolean;
	// moves the label down, to keep the labels of nearby markers apart
	offsetY?: number;
	// a limit of the price axis carries its label on top of the chart, extending inwards
	limit?: "lower" | "upper";
};

export type PriceTooltipRow = {
	color?: string; // rows without a color are set off as a summary
	label: string;
	value: string;
};

interface Props {
	layers: DensityLayer[]; // stacked in this order, the first at the bottom
	edges: number[]; // prices at which the density of a layer jumps
	xMin: number;
	xMax: number;
	markers: PriceMarker[];
	// price of which one percent is the price change that the capital density refers to, by default the middle of the axis
	referencePrice?: number;
	priceUnit: string;
	valueUnit: string;
	resolution?: number; // number of evenly spaced points of the price axis, in addition to the edges
	tooltipNote?: string;
	tooltipRows: (price: number) => PriceTooltipRow[];
}

export const formatPrice = (value: number) => formatCurrency(value, 2, 4, FormatType.us);

/**
 * Shows how capital is distributed over a price range, as stacked layers whose height is the capital per price change
 * of 1%, so that the area of a layer equals its capital. The price axis is linear, so the 1% are those of one
 * reference price everywhere. This keeps the layers in proportion, at the cost of the height being off the capital
 * per 1% of the local price by as much as that price differs from the reference price.
 */
export default function PriceDensityChart({
	layers,
	edges,
	xMin,
	xMax,
	markers,
	referencePrice,
	priceUnit,
	valueUnit,
	resolution = 60,
	tooltipNote,
	tooltipRows,
}: Props) {
	// without any layer the chart still shows the price axis with its markers
	const empty = layers.length === 0;

	// breakpoints at every edge; the step series hold their value until the next breakpoint.
	// A dense, even grid is mixed in because Apex renders numeric x axes unreliably with only a
	// handful of unevenly spaced data points.
	const grid = Array.from({ length: resolution + 1 }, (_, i) => xMin + ((xMax - xMin) * i) / resolution);
	const xs = Array.from(new Set([...grid, ...edges.filter((edge) => edge >= xMin && edge <= xMax)])).sort((a, b) => a - b);

	// Apex garbles numeric x-axis labels when the values span less than ~1 (all ticks collapse
	// to the minimum), so the data is plotted at a scaled-up x and scaled back in the labels
	const xScale = Math.pow(10, Math.max(0, Math.ceil(2 - Math.log10(xMax - xMin))));

	// Apex does not support numeric x axes on stacked charts, so the stacking is done manually:
	// series i is the cumulative density of the layers up to i, drawn back to front (the total
	// first) with opaque fills, so each layer remains visible as the band it adds to the stack.
	// width of a price change of 1% on the price axis, which turns capital per unit of price into capital per 1%
	const percent = (referencePrice && referencePrice > 0 ? referencePrice : (xMin + xMax) / 2) / 100;
	const densities = layers.map((layer) => {
		const values = xs.slice(0, -1).map((x, i) => layer.density(x, xs[i + 1]) * percent);
		return [...values, values[values.length - 1] ?? 0]; // the last point only ends the last step
	});
	const cumulative = layers.map((layer, i) => ({
		name: layer.name,
		data: xs.map((x, k) => [x * xScale, densities.slice(0, i + 1).reduce((sum, values) => sum + values[k], 0)] as [number, number]),
	}));
	// an all-zero placeholder series keeps Apex rendering the axes when there is nothing to stack
	const series = empty ? [{ name: "", data: xs.map((x) => [x * xScale, 0] as [number, number]) }] : cumulative.slice().reverse();
	const seriesColors = empty ? ["transparent"] : layers.map((layer) => layer.color).reverse();

	const formatYLabel = (value: number) =>
		value >= 1_000_000
			? `${(value / 1_000_000).toFixed(1)}M`
			: value >= 1_000
			? `${Math.round(value / 1_000)}k`
			: `${Math.round(value)}`;

	return (
		<div className="-mx-2">
			<ApexChart
				type="area"
				height={300}
				options={{
					chart: {
						type: "area",
						toolbar: { show: false },
						zoom: { enabled: false },
						background: "transparent",
						animations: { enabled: false },
						parentHeightOffset: 0,
					},
					colors: seriesColors,
					stroke: { curve: "stepline", width: 1.5, colors: ["#FFFFFF"] },
					fill: { type: "solid", opacity: 1 },
					dataLabels: { enabled: false },
					legend: { show: false },
					grid: {
						borderColor: "#E5E7EB",
						xaxis: { lines: { show: false } },
						yaxis: { lines: { show: true } },
						padding: { left: 8, right: 16 },
					},
					xaxis: {
						type: "numeric",
						min: xMin * xScale,
						max: xMax * xScale,
						tickAmount: 6,
						labels: {
							formatter: (value: string) => formatPrice(Number(value) / xScale) ?? "",
							style: { colors: "#6B7280", fontSize: "11px" },
						},
						axisBorder: { show: false },
						axisTicks: { show: false },
						title: { text: priceUnit, style: { color: "#6B7280", fontSize: "12px", fontWeight: 400 } },
					},
					yaxis: {
						min: 0,
						...(empty ? { max: 1, tickAmount: 1 } : {}),
						labels: {
							formatter: formatYLabel,
							style: { colors: "#6B7280", fontSize: "11px" },
						},
						title: {
							text: `Capital Density (${valueUnit} per 1% price change)`,
							style: { color: "#6B7280", fontSize: "12px", fontWeight: 400 },
						},
					},
					annotations: {
						xaxis: markers.map((marker) => ({
							x: marker.price * xScale,
							borderColor: marker.color,
							strokeDashArray: marker.dashed ? 4 : 0,
							label: {
								text: marker.label,
								borderColor: marker.color,
								orientation: "horizontal",
								...(marker.limit
									? { textAnchor: marker.limit == "lower" ? "start" : "end", position: "top", offsetY: -4 }
									: {}),
								...(marker.offsetY ? { offsetY: marker.offsetY } : {}),
								style: { color: "#FFFFFF", background: marker.color, fontSize: "11px" },
							},
						})),
					},
					tooltip: {
						shared: true,
						intersect: false,
						custom: ({ dataPointIndex }: { dataPointIndex: number }) => {
							const x = xs[dataPointIndex];
							const rows = tooltipRows(x)
								.map(
									(row) => `<div style="display:flex;align-items:center;gap:6px;margin-top:2px;font-weight:${
										row.color ? 400 : 600
									};">
										${row.color ? `<span style="width:8px;height:8px;border-radius:2px;background:${row.color};"></span>` : ""}
										<span>${escapeHtml(row.label)}</span>
										<span style="margin-left:auto;padding-left:12px;font-weight:${row.color ? 500 : 600};">${escapeHtml(row.value)}</span>
									</div>`
								)
								.join("");
							return `<div style="padding:8px 12px;font-size:12px;min-width:200px;">
								<div style="font-weight:600;margin-bottom:4px;">${formatPrice(x)} ${escapeHtml(priceUnit)}</div>
								${rows && tooltipNote ? `<div style="color:#6B7280;margin-bottom:4px;">${escapeHtml(tooltipNote)}</div>` : ""}
								${rows || `<div style="color:#6B7280;">No liquidity at this price</div>`}
							</div>`;
						},
					},
				}}
				series={series}
			/>
		</div>
	);
}

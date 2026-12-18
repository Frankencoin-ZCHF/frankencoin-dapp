import { MintingUpdateQuery, PositionQuery } from "@frankencoin/api";
import AppLink from "@components/AppLink";
import DataTable, { Column } from "@components/DataTable";
import { formatCurrency, formatDate, TxUrl } from "@utils";
import { formatUnits, Hash } from "viem";

type EnrichedUpdate = {
	update: MintingUpdateQuery;
	mintDelta: bigint;
	collDelta: bigint;
	isFirst: boolean;
};

interface Props {
	updates: MintingUpdateQuery[];
	position: PositionQuery;
}

const diff = (a: bigint, b: bigint) => Number(a - b);

/** Signed amount with a leading plus for increases, a dash for no change. */
function Delta({ value, decimals, unit }: { value: bigint; decimals: number; unit: string }) {
	if (value === 0n) return <span>—</span>;
	return (
		<span>
			{value > 0n ? "+" : ""}
			{formatCurrency(formatUnits(value, decimals))} {unit}
		</span>
	);
}

export default function MintingUpdatesTable({ updates, position }: Props) {
	const priceDigit = 36 - position.collateralDecimals;

	// Always compute deltas in chronological order (ascending count)
	const chronological = [...updates].sort((a, b) => a.count - b.count);
	const enriched: EnrichedUpdate[] = chronological.map((u, i) => ({
		update: u,
		mintDelta: BigInt(u.minted) - BigInt(chronological[i - 1]?.minted ?? "0"),
		collDelta: BigInt(u.size) - BigInt(chronological[i - 1]?.size ?? "0"),
		isFirst: i === 0,
	}));

	const columns: Column<EnrichedUpdate>[] = [
		{
			header: "Date",
			// date links to the tx
			cell: ({ update }) => (
				<AppLink className="" label={formatDate(update.created)} href={TxUrl(update.txHash as Hash)} external={true} />
			),
			sort: (a, b) => a.update.count - b.update.count,
		},
		{
			header: "Price",
			// highlighted if changed this tx
			cell: ({ update, isFirst }) => (
				<div className={`text-right ${!isFirst && BigInt(update.priceAdjusted) > 0n ? "text-amber-400 font-medium" : ""}`}>
					{formatCurrency(formatUnits(BigInt(update.price), priceDigit))} ZCHF
				</div>
			),
			sort: (a, b) => diff(BigInt(a.update.price), BigInt(b.update.price)),
		},
		{
			header: "Δ Minted",
			cell: ({ mintDelta }) => (
				<div className="text-right">
					<Delta value={mintDelta} decimals={18} unit="ZCHF" />
				</div>
			),
			sort: (a, b) => diff(a.mintDelta, b.mintDelta),
		},
		{
			header: "Δ Collateral",
			cell: ({ collDelta }) => (
				<div className="text-right">
					<Delta value={collDelta} decimals={position.collateralDecimals} unit={position.collateralSymbol} />
				</div>
			),
			sort: (a, b) => diff(a.collDelta, b.collDelta),
		},
		{
			header: "Fee Paid",
			cell: ({ update }) => {
				const feePaid = BigInt(update.feePaid);
				return (
					<div className="text-right">
						{feePaid > 0n ? (
							<>{formatCurrency(formatUnits(feePaid, 18))} ZCHF</>
						) : (
							<span className="text-text-secondary">—</span>
						)}
					</div>
				);
			},
			sort: (a, b) => diff(BigInt(a.update.feePaid), BigInt(b.update.feePaid)),
		},
	];

	return (
		<DataTable
			rows={enriched}
			columns={columns}
			rowKey={(r) => `${r.update.txHash}-${r.update.count}`}
			defaultSort="Date"
			empty="No minting updates found."
		/>
	);
}

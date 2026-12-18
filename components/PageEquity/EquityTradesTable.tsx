import AppLink from "@components/AppLink";
import DataTable, { Column } from "@components/DataTable";
import { EquityTrade } from "@data";
import { SupportedChains } from "@frankencoin/zchf";
import { TxUrl, formatCurrency } from "@utils";
import { formatUnits, Hash } from "viem";
import { compareBigInt } from "../../utils/compare";

interface Props {
	trades: EquityTrade[];
}

const formatDate = (timestamp: number) => {
	const [, month, day, year] = new Date(timestamp * 1000).toDateString().split(" ");
	return `${day} ${month} ${year}`;
};

const isInvest = (t: EquityTrade) => t.kind === "Invested" || t.kind === "FCS Deposit";
// Wrap/Unwrap are a strict 1:1 FPS<->FCS swap with no ZCHF leg — no amount or price to show.
const isWrap = (t: EquityTrade) => t.kind === "FCS Wrap" || t.kind === "FCS Unwrap";
const sharesLabel = (t: EquityTrade) => (t.kind === "FCS Deposit" || t.kind === "FCS Withdraw" || t.kind === "FCS Wrap" ? "FCS" : "FPS");

const COLUMNS: Column<EquityTrade>[] = [
	{
		header: "Date",
		cell: (t) => <AppLink label={formatDate(t.created)} href={TxUrl(t.txHash as Hash, SupportedChains.mainnet)} external={true} />,
		sort: (a, b) => a.created - b.created,
	},
	{
		header: "Amount",
		cell: (t) =>
			isWrap(t) ? (
				"—"
			) : (
				<>
					{isInvest(t) ? "-" : ""}
					{formatCurrency(formatUnits(t.amount, 18))} ZCHF
				</>
			),
		sort: (a, b) => compareBigInt(a.amount, b.amount),
	},
	{
		header: "Shares",
		cell: (t) => (
			<>
				{formatCurrency(formatUnits(t.shares, 18))} {sharesLabel(t)}
			</>
		),
		sort: (a, b) => compareBigInt(a.shares, b.shares),
	},
	{
		header: "Price",
		cell: (t) => (isWrap(t) || t.shares === 0n ? "1:1" : `${formatCurrency(formatUnits((t.amount * 10n ** 18n) / t.shares, 18))} ZCHF`),
		sort: (a, b) => compareBigInt(a.price, b.price),
	},
];

export default function EquityTradesTable({ trades }: Props) {
	return (
		<DataTable
			rows={trades}
			columns={COLUMNS}
			rowKey={(t) => `${t.txHash}-${t.kind}-${t.count}`}
			defaultSort="Date"
			empty="No trades yet."
		/>
	);
}

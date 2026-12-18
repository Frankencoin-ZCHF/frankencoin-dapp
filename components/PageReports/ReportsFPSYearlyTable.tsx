import { Address, formatUnits } from "viem";
import { ApiFpsYearlyRow } from "@frankencoin/api";
import DataTable, { Column } from "@components/DataTable";
import { formatCurrency } from "@utils";
import { compareBigInt } from "../../utils/compare";

export type AccountYearly = { year: number; earnings: bigint; balance: bigint; value: bigint };

interface Props {
	address?: Address;
	rows: ApiFpsYearlyRow[];
}

const COLUMNS: Column<AccountYearly>[] = [
	{ header: "Year", cell: (r) => (r.year == new Date().getFullYear() ? "Current" : r.year), sort: (a, b) => a.year - b.year },
	{
		header: "Income",
		cell: (r) => `${formatCurrency(formatUnits(r.earnings, 18))} ZCHF`,
		sort: (a, b) => compareBigInt(a.earnings, b.earnings),
	},
	{
		header: "Balance",
		cell: (r) => `${formatCurrency(formatUnits(r.balance, 18))} FPS`,
		sort: (a, b) => compareBigInt(a.balance, b.balance),
	},
	{
		header: "Value",
		cell: (r) => `${formatCurrency(formatUnits(r.value, 18))} ZCHF`,
		sort: (a, b) => compareBigInt(a.value, b.value),
	},
];

export default function ReportsFPSYearlyTable({ rows }: Props) {
	const accountYearly: AccountYearly[] = rows.map((r) => ({
		year: r.year,
		earnings: BigInt(r.earnings),
		balance: BigInt(r.balance),
		value: BigInt(r.value),
	}));

	return (
		<DataTable
			rows={accountYearly}
			columns={COLUMNS}
			rowKey={(r) => String(r.year)}
			defaultSort="Year"
			empty="There are no earnings accounted yet."
		/>
	);
}

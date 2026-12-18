import { Address, formatUnits } from "viem";
import DataTable, { Column } from "@components/DataTable";
import { formatCurrency } from "@utils";
import { OwnerPositionDebt, OwnerPositionFees, OwnerPositionValueLocked } from "../../pages/report";
import { compareBigInt } from "../../utils/compare";

export type AccountYearly = { year: number; interestPaid: bigint; openDebt: bigint; valueLocked: bigint };

interface Props {
	address?: Address;
	ownerPositionFees: OwnerPositionFees[];
	ownerPositionDebt: OwnerPositionDebt[];
	ownerPositionValueLocked: OwnerPositionValueLocked[];
}

const COLUMNS: Column<AccountYearly>[] = [
	{ header: "Year", cell: (r) => (r.year == new Date().getFullYear() ? "Current" : r.year), sort: (a, b) => a.year - b.year },
	{
		header: "Interest Paid",
		cell: (r) => `${formatCurrency(formatUnits(r.interestPaid, 18))} ZCHF`,
		sort: (a, b) => compareBigInt(a.interestPaid, b.interestPaid),
	},
	{
		header: "Debt",
		cell: (r) => `${formatCurrency(formatUnits(r.openDebt, 18))} ZCHF`,
		sort: (a, b) => compareBigInt(a.openDebt, b.openDebt),
	},
	{
		header: "Collateral Value",
		cell: (r) => `${formatCurrency(formatUnits(r.valueLocked, 18))} ZCHF`,
		sort: (a, b) => compareBigInt(a.valueLocked, b.valueLocked),
	},
];

export default function ReportsPositionsYearlyTable({ ownerPositionFees, ownerPositionDebt, ownerPositionValueLocked }: Props) {
	const entries = ownerPositionFees.map((i) => ({ year: new Date(i.t * 1000).getFullYear(), fee: i.f }));
	const entriesDebt = ownerPositionDebt.map((i) => ({ year: i.y, debt: i.d }));
	const entriesValueLocked = ownerPositionValueLocked.map((i) => ({ year: i.y, value: i.v }));

	const accountYears: string[] = [...entries, ...entriesDebt]
		.map((e) => String(e.year))
		.reduce<string[]>((a, b) => {
			return a.includes(b) ? a : [...a, b];
		}, [])
		.sort((a, b) => parseInt(a) - parseInt(b));

	const accountYearly: AccountYearly[] = accountYears.map((y) => {
		const items = entries.filter((e) => e.year == Number(y));

		return {
			year: parseInt(y),
			interestPaid: items.reduce<bigint>((a, b) => a + b.fee, 0n),
			openDebt: entriesDebt.find((i) => i.year == Number(y))?.debt || 0n,
			valueLocked: entriesValueLocked.find((i) => i.year == Number(y))?.value || 0n,
		};
	});

	return (
		<DataTable
			rows={accountYearly}
			columns={COLUMNS}
			rowKey={(r) => String(r.year)}
			defaultSort="Year"
			empty="There are no position costs accounted yet."
		/>
	);
}

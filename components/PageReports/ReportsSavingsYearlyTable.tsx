import { formatUnits } from "viem";
import { SavingsActivityQuery } from "@frankencoin/api";
import { ChainId, SupportedChainIds } from "@frankencoin/zchf";
import DataTable, { Column } from "@components/DataTable";
import { formatCurrency } from "@utils";
import { compareBigInt } from "../../utils/compare";

export type AccountYearly = { year: number; collected: bigint; balance: bigint };

interface Props {
	activity: SavingsActivityQuery[];
}

const COLUMNS: Column<AccountYearly>[] = [
	{ header: "Year", cell: (r) => (r.year == new Date().getFullYear() ? "Current" : r.year), sort: (a, b) => a.year - b.year },
	{
		header: "Interest Collected",
		cell: (r) => `${formatCurrency(formatUnits(r.collected, 18))} ZCHF`,
		sort: (a, b) => compareBigInt(a.collected, b.collected),
	},
	{
		header: "Year End Balance",
		cell: (r) => `${formatCurrency(formatUnits(r.balance, 18))} ZCHF`,
		sort: (a, b) => compareBigInt(a.balance, b.balance),
	},
];

export default function ReportsYearlyTable({ activity }: Props) {
	const accountYears: string[] = activity
		.map((i) => new Date(i.created * 1000).getFullYear().toString())
		.reduce<string[]>((a, b) => {
			return a.includes(b) ? a : [...a, b];
		}, []);

	const accountYearly: AccountYearly[] = [];

	for (const y of accountYears) {
		const items = activity.filter((i) => new Date(i.created * 1000).getFullYear().toString() == y);
		const itemsUntil = activity.filter((i) => new Date(i.created * 1000).getFullYear() <= Number(y));

		const collected = items
			.filter((i) => i.kind == "InterestCollected")
			.reduce<bigint>((a, b) => {
				return a + BigInt(b.amount);
			}, 0n);

		const balances: { [k in ChainId]: bigint } = {} as { [k in ChainId]: bigint };
		SupportedChainIds.forEach((c) => {
			const itemsChainId = itemsUntil.filter((i) => i.chainId == c);
			balances[c as ChainId] = BigInt(itemsChainId.at(0)?.balance || 0n);
		});

		const balance = Object.values(balances).reduce((a, b) => (a += b), 0n);

		accountYearly.push({
			year: parseInt(y),
			collected,
			balance,
		});
	}

	return <DataTable rows={accountYearly} columns={COLUMNS} rowKey={(r) => String(r.year)} defaultSort="Year" empty="No savings found" />;
}

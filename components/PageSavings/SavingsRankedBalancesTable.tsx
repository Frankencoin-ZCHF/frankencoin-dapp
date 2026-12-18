import { SavingsBalance } from "@frankencoin/api";
import { ChainId } from "@frankencoin/zchf";
import { Address, formatUnits } from "viem";
import { useSavingsRanking } from "@data";
import AppLink from "@components/AppLink";
import DataTable, { Column } from "@components/DataTable";
import { ContractUrl, formatCurrency, getChain, shortenAddress } from "@utils";

const formatDate = (timestamp: number) => {
	const [, month, day, year] = new Date(timestamp * 1000).toDateString().split(" ");
	return `${day} ${month} ${year}`;
};

const COLUMNS: Column<SavingsBalance>[] = [
	{ header: "Activity", cell: (r) => formatDate(r.updated), sort: (a, b) => a.updated - b.updated },
	{
		header: "Saver",
		cell: (r) => (
			<AppLink
				label={shortenAddress(r.account as Address)}
				href={ContractUrl(r.account as Address, getChain(r.chainId as ChainId))}
				external={true}
			/>
		),
		sort: (a, b) => a.account.localeCompare(b.account),
	},
	{ header: "Chain", cell: (r) => getChain(r.chainId as ChainId).name, sort: (a, b) => a.chainId - b.chainId },
	{
		header: "Claimed",
		cell: (r) => `${formatCurrency(formatUnits(BigInt(r.interest), 18))} ZCHF`,
		sort: (a, b) => Number(BigInt(a.interest) - BigInt(b.interest)),
	},
	{
		header: "Balance",
		cell: (r) => `${formatCurrency(formatUnits(BigInt(r.balance), 18))} ZCHF`,
		sort: (a, b) => Number(BigInt(a.balance) - BigInt(b.balance)),
	},
];

export default function SavingsRankedBalancesTable() {
	const ranked = useSavingsRanking();

	return (
		<DataTable
			rows={ranked}
			columns={COLUMNS}
			rowKey={(r) => `${r.chainId}-${r.module}-${r.account}`}
			defaultSort="Balance"
			limit={10}
			empty="There are no rankings yet."
		/>
	);
}

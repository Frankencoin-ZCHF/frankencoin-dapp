import { SavingsActivityQuery } from "@frankencoin/api";
import { useSavingsActivity } from "@data";
import { useConnection, useChainId } from "wagmi";
import { ADDRESS, ChainId } from "@frankencoin/zchf";
import { mainnet } from "viem/chains";
import { formatUnits, Hash } from "viem";
import AppLink from "@components/AppLink";
import DataTable, { Column } from "@components/DataTable";
import { formatCurrency, getChain, TxUrl } from "@utils";
import { normalizeAddress } from "../../utils/format";

const formatDate = (timestamp: number) => {
	const [, month, day, year] = new Date(timestamp * 1000).toDateString().split(" ");
	return `${day} ${month} ${year}`;
};

const COLUMNS: Column<SavingsActivityQuery>[] = [
	{
		header: "Date",
		cell: (r) => (
			<AppLink label={formatDate(r.created)} href={TxUrl(r.txHash as Hash, getChain(r.chainId as ChainId))} external={true} />
		),
		sort: (a, b) => a.created - b.created,
	},
	{
		header: "Kind",
		cell: (r) => (r.kind == "InterestCollected" ? "Interest Collected" : r.kind),
		sort: (a, b) => b.kind.localeCompare(a.kind),
	},
	{
		header: "Amount",
		cell: (r) => `${formatCurrency(formatUnits(BigInt(r.amount), 18))} ZCHF`,
		sort: (a, b) => Number(BigInt(a.amount) - BigInt(b.amount)),
	},
	{
		header: "Balance",
		cell: (r) => `${formatCurrency(formatUnits(BigInt(r.balance), 18))} ZCHF`,
		sort: (a, b) => Number(BigInt(a.balance) - BigInt(b.balance)),
	},
];

export default function SavingsRecentActivitiesTable() {
	const chainId = useChainId() as ChainId;
	const { address } = useConnection();

	const activities = useSavingsActivity(address);
	const ignoreModule = normalizeAddress(ADDRESS[mainnet.id].savingsV2);
	const matching = activities.filter((l) => l.chainId == chainId && normalizeAddress(l.module) !== ignoreModule).slice(0, 20);

	return (
		<DataTable
			rows={matching}
			columns={COLUMNS}
			rowKey={(r) => `${r.chainId}-${r.account}-${r.module}-${r.count}-${r.kind}`}
			defaultSort="Date"
			empty="There are no activities yet."
		/>
	);
}

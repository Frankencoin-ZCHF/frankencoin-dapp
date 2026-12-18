import AppLink from "@components/AppLink";
import TableRow from "@components/Table/TableRow";
import { SavingsActivityQuery } from "@frankencoin/api";
import { ContractUrl, formatCurrency, getChain, shortenAddress, TxUrl } from "@utils";
import { formatUnits, Hash } from "viem";
import { ChainId } from "@frankencoin/zchf";

interface Props {
	headers: string[];
	tab: string;
	item: SavingsActivityQuery;
}

export default function SavingsRecentActivitiesRow({ headers, tab, item }: Props) {
	const dateArr: string[] = new Date(item.created * 1000).toDateString().split(" ");
	const dateStr: string = `${dateArr[2]} ${dateArr[1]} ${dateArr[3]}`;

	return (
		<>
			<TableRow headers={headers} tab={tab} rawHeader={true}>
				<div className="flex flex-col md:text-left max-md:text-right">
					<AppLink
						className=""
						label={dateStr}
						href={TxUrl(item.txHash as Hash, getChain(item.chainId as ChainId))}
						external={true}
					/>
				</div>

				<div className="flex flex-col">{item.kind == "InterestCollected" ? "Interest Collected" : item.kind}</div>

				<div className="flex flex-col">{formatCurrency(formatUnits(BigInt(item.amount), 18))} ZCHF</div>

				<div className="flex flex-col">{formatCurrency(formatUnits(BigInt(item.balance), 18))} ZCHF</div>
			</TableRow>
		</>
	);
}

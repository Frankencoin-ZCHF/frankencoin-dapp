import { formatUnits } from "viem";
import TableRow from "../Table/TableRow";
import { formatCurrency } from "../../utils/format";
import { AnalyticsDailyLog, AnalyticsProfitLossLog } from "@frankencoin/api";

interface Props {
	headers: string[];
	tab: string;
	log: AnalyticsProfitLossLog;
	/** totals of the day the entry was logged (the log itself carries none) */
	daily?: AnalyticsDailyLog;
}

export default function LogsRow({ headers, tab, log, daily }: Props) {
	const dateArr = new Date(log.created * 1000).toLocaleString().split(", ");
	const kindArr = log.kind.split(":");

	return (
		<TableRow headers={headers} tab={tab}>
			<div className="md:text-left max-md:text-right">{dateArr[0] + " " + dateArr[1]}</div>
			<div>
				<div>{kindArr[0]}</div>
				<div>{kindArr[1]}</div>
			</div>
			<div>{formatCurrency(formatUnits(BigInt(log.amount), 18))}</div>

			{/* totals */}
			<div>{formatCurrency(formatUnits(BigInt(daily?.totalEquity ?? 0), 18 + 6))}M</div>
			<div>{formatCurrency(formatUnits(BigInt(daily?.totalSavings ?? 0), 18 + 6))}M</div>

			{/* FPS */}
			<div>{formatCurrency(formatUnits(BigInt(daily?.fpsPrice ?? 0), 18))}</div>
			<div>{formatCurrency(formatUnits(BigInt(daily?.fpsTotalSupply ?? 0), 18 + 3))}k</div>

			{/* analytics */}
			<div>{formatCurrency(formatUnits(BigInt(daily?.realizedNetEarnings ?? 0), 18 + 6))}M</div>
			<div>{formatCurrency(formatUnits(BigInt(daily?.earningsPerFPS ?? 0), 18))}</div>
		</TableRow>
	);
}

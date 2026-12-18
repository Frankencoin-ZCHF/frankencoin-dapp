import { useEffect, useMemo, useState } from "react";
import { formatUnits } from "viem";
import { useRouter } from "next/router";
import { AnalyticsDailyLog, AnalyticsProfitLossLog } from "@frankencoin/api";
import { useDailyLog } from "@data";
import { useLatestProfitLoss } from "../../data/logs";
import { formatCurrency } from "../../utils/format";
import { TabInput } from "@components/Input/TabInput";
import DataTable, { Column } from "@components/DataTable";

type LogRow = {
	log: AnalyticsProfitLossLog;
	/** totals of the day the entry was logged (the log itself carries none) */
	daily?: AnalyticsDailyLog;
};

const big = (value?: string | number | bigint) => BigInt(value ?? 0);

const COLUMNS: Column<LogRow>[] = [
	{
		header: "Date",
		cell: (r) => {
			const dateArr = new Date(r.log.created * 1000).toLocaleString().split(", ");
			return dateArr[0] + " " + dateArr[1];
		},
		sort: (a, b) => a.log.created - b.log.created,
	},
	{
		header: "Tx Kind",
		cell: (r) => {
			const kindArr = r.log.kind.split(":");
			return (
				<div>
					<div>{kindArr[0]}</div>
					<div>{kindArr[1]}</div>
				</div>
			);
		},
		sort: (a, b) => a.log.kind.localeCompare(b.log.kind),
	},
	{
		header: "Tx Amount",
		cell: (r) => formatCurrency(formatUnits(BigInt(r.log.amount), 18)),
		sort: (a, b) => Number(big(a.log.amount) - big(b.log.amount)),
	},
	{ header: "Equity", cell: (r) => `${formatCurrency(formatUnits(big(r.daily?.totalEquity), 18 + 6))}M` },
	{ header: "Savings", cell: (r) => `${formatCurrency(formatUnits(big(r.daily?.totalSavings), 18 + 6))}M` },
	{ header: "FPS Price", cell: (r) => formatCurrency(formatUnits(big(r.daily?.fpsPrice), 18)) },
	{ header: "FPS Supply", cell: (r) => `${formatCurrency(formatUnits(big(r.daily?.fpsTotalSupply), 18 + 3))}k` },
	{ header: "Earnings 365days", cell: (r) => `${formatCurrency(formatUnits(big(r.daily?.realizedNetEarnings), 18 + 6))}M` },
	{ header: "Earn. FPS (accum.)", cell: (r) => formatCurrency(formatUnits(big(r.daily?.earningsPerFPS), 18)) },
];

export default function LogsTable() {
	const logs = useLatestProfitLoss(200);
	const dailyLog = useDailyLog();
	const [filterKind, setFilterKind] = useState("");
	const router = useRouter();

	const queryKind = router.query.kind?.toString();

	// the daily log is ascending, an entry belongs to the last day that started before it
	const dailyOf = useMemo(() => {
		return (created: number) => {
			let found = undefined as (typeof dailyLog)[number] | undefined;
			for (const d of dailyLog) {
				if (d.timestamp > created) break;
				found = d;
			}
			return found;
		};
	}, [dailyLog]);

	const keysByKind = logs
		.map((i) => i.kind.split(":")[0])
		.reduce<string[]>((a, b) => {
			if (a.includes(b)) return a;
			else return [...a, b];
		}, []);

	useEffect(() => {
		if (filterKind.length > 0) return;
		if (queryKind == undefined) {
			setFilterKind("All");
			return;
		}

		setFilterKind(queryKind);
	}, [queryKind, filterKind]);

	const rows: LogRow[] = logs
		.filter((i) => filterKind == "All" || i.kind.split(":")[0].toLowerCase() == filterKind.toLowerCase())
		.map((log) => ({ log, daily: dailyOf(log.created) }));

	return (
		<>
			<TabInput tabs={["All", ...keysByKind]} tab={filterKind} setTab={setFilterKind} />
			<DataTable
				rows={rows}
				columns={COLUMNS}
				rowKey={(r) => `${r.log.chainId}-${r.log.count}-${r.log.amount}-${r.log.created}`}
				defaultSort="Date"
				rawFirstCell={false}
				empty="There are no logs yet."
			/>
		</>
	);
}

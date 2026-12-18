import Head from "next/head";
import AppTitle from "@components/AppTitle";
import LogsTable from "@components/PageLogs/LogsTable";

export default function LogsPage() {
	return (
		<div>
			<Head>
				<title>Frankencoin - Logs</title>
			</Head>

			<AppTitle title="Transaction Log">
				<div className="text-text-secondary">
					Track protocol activity, ZCHF metrics, and earnings across the Frankencoin ecosystem. Numbers accounted in ZCHF.
				</div>
			</AppTitle>

			<div className="mt-6">
				<LogsTable />
			</div>
		</div>
	);
}

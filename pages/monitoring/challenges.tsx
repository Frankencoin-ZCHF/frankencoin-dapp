import Head from "next/head";
import AppTitle from "@components/AppTitle";
import MonitoringAllChallengesTable from "@components/PageMonitoringChallenges/MonitoringAllChallengesTable";

export default function PageChallengesOverview() {
	return (
		<>
			<Head>
				<title>Frankencoin - Challenges Overview</title>
			</Head>

			<AppTitle title="Challenges & Bids">
				<div className="text-text-secondary">
					A complete overview of all challenges that have occurred, both averted and succeeded, along with their bids. This track
					record helps market participants assess the protocol&apos;s history and resilience.
				</div>
			</AppTitle>

			<div className="md:mt-8">
				<MonitoringAllChallengesTable />
			</div>
		</>
	);
}

import { ReactNode, useEffect, useState } from "react";
import { useQueries } from "@tanstack/react-query";
import LoadingScreen from "@components/LoadingScreen";
import { positionsQuery } from "./positions";
import { challengesQuery } from "./challenges";
import { pricesQuery } from "./prices";
import { collateralStatsQuery, fpsInfoQuery, frankencoinInfoQuery, mintersQuery } from "./ecosystem";
import { leadrateQuery, savingsInfoQuery } from "./savings";
import { useIndexerStatus } from "./status";
import LiveSync from "./LiveSync";

/** The datasets every page can assume. Everything else loads on demand, where it is used. */
const CORE = [
	{ id: "positions", title: "Positions", query: positionsQuery },
	{ id: "challenges", title: "Challenges", query: challengesQuery },
	{ id: "prices", title: "Prices", query: pricesQuery },
	{ id: "ecosystem", title: "Ecosystem", query: frankencoinInfoQuery },
	{ id: "collateral", title: "Collateral", query: collateralStatsQuery },
	{ id: "fps", title: "Equity", query: fpsInfoQuery },
	{ id: "minters", title: "Modules", query: mintersQuery },
	{ id: "savings", title: "Savings", query: savingsInfoQuery },
	{ id: "leadrate", title: "Leadrate", query: leadrateQuery },
] as const;

/** Do not hold the app back for longer than this, pages show what they have. */
const BREAKER_MS = 15_000;

/**
 * Starts the core datasets, shows the loading screen until each has answered (data or error), and keeps the
 * live ones fresh (LiveSync). A dead endpoint delays nothing beyond the breaker, because an error counts as answered.
 */
export default function DataGate({ children }: { children: ReactNode }) {
	const [released, setReleased] = useState(false);
	const status = useIndexerStatus();

	// @ts-ignore each query has its own data type, only the state is read here
	const states = useQueries({ queries: CORE.map((c) => c.query) });
	const settled = states.map((s) => s.isSuccess || s.isError);
	const allSettled = settled.every(Boolean);

	useEffect(() => {
		if (released) return;
		if (allSettled) return setReleased(true);

		const timer = setTimeout(() => {
			console.warn(`DataGate: breaker after ${BREAKER_MS} ms, continuing with what is loaded`);
			setReleased(true);
		}, BREAKER_MS);
		return () => clearTimeout(timer);
	}, [released, allSettled]);

	if (!released) {
		return (
			<LoadingScreen
				breakerMs={BREAKER_MS}
				loading={[
					{ id: "indexer", title: "Indexer", isLoaded: status.indexerOnline },
					{ id: "api", title: "Api", isLoaded: status.apiOnline },
					...CORE.map((c, i) => ({ id: c.id, title: c.title, isLoaded: settled[i] })),
				]}
			/>
		);
	}

	return (
		<>
			<LiveSync />
			{children}
		</>
	);
}

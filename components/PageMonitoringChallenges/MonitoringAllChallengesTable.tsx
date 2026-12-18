import { challengeId, useBids, useChallenges } from "@data";
import MonitoringAllChallengesRow from "./MonitoringAllChallengesRow";
import AppCard from "@components/AppCard";
import EmptyState from "@components/EmptyState";
import { useMemo } from "react";
import { BidQuery, ChallengeQuery } from "@frankencoin/api";

export default function MonitoringAllChallengesTable() {
	const challenges = useChallenges();
	const bids = useBids();

	const bidsByChallenges = useMemo(() => {
		const map: Record<string, BidQuery[]> = {};
		for (const b of bids) (map[challengeId(b)] ??= []).push(b);
		return map;
	}, [bids]);

	const sorted = useMemo(() => {
		return [...challenges].sort((a, b) => {
			return b.start - a.start;
		});
	}, [challenges]);

	if (sorted.length === 0) {
		return (
			<AppCard>
				<EmptyState title="No challenges have been recorded yet." />
			</AppCard>
		);
	}

	return (
		<div className="flex flex-col gap-4">
			{sorted.map((challenge: ChallengeQuery) => {
				const challengeBids: BidQuery[] = bidsByChallenges[challengeId(challenge)] ?? [];
				return <MonitoringAllChallengesRow key={challengeId(challenge)} challenge={challenge} bids={challengeBids} />;
			})}
		</div>
	);
}

import { queryOptions, useQuery } from "@tanstack/react-query";
import type { BidQuery, ChallengePhase, ChallengeQuery } from "@frankencoin/api";
import { Address } from "viem";
import { apiAll, apiGet } from "./client";
import { addr, EMPTY_ARRAY } from "./util";

export const challengesQuery = queryOptions({
	queryKey: ["api", "challenges"],
	queryFn: ({ signal }) => apiGet<ChallengeQuery[]>("/challenges", undefined, signal),
	meta: { live: true },
});

export const bidsQuery = (filter: { position?: Address; number?: number; bidder?: Address; chainId?: number } = {}) =>
	queryOptions({
		queryKey: ["api", "challenges", "bids", filter],
		queryFn: ({ signal }) => apiAll<BidQuery>("/challenges/bids", filter, signal),
		meta: { live: true },
	});

/** Stable key of a challenge: the API has no `id`, a challenge is its position and number on a chain. */
export const challengeId = (c: { chainId: number; position: string; number: number }) => `${c.chainId}:${addr(c.position)}:${c.number}`;

export function useChallenges(): ChallengeQuery[] {
	const { data } = useQuery(challengesQuery);
	return data ?? EMPTY_ARRAY;
}

export function useActiveChallenges(): ChallengeQuery[] {
	const challenges = useChallenges();
	return challenges.filter((c) => c.status === "Active");
}

export function useChallengesOf(filter: { position?: string; challenger?: string }): ChallengeQuery[] {
	const challenges = useChallenges();
	return challenges.filter(
		(c) => (!filter.position || c.position === addr(filter.position)) && (!filter.challenger || c.challenger === addr(filter.challenger))
	);
}

/** All bids. Large histories should use a filter. */
export function useBids(filter: { position?: Address; number?: number; bidder?: Address } = {}): BidQuery[] {
	const { data } = useQuery(bidsQuery(filter));
	return data ?? EMPTY_ARRAY;
}

export type { ChallengePhase };

// --------------------------------------------------------------------------------
// Auction state. The API reports phase and price of the moment it answered; an auction price moves with
// every second, so the app computes it again with the same rule as the hub's `price()`.

export type AuctionState = { phase: ChallengePhase; price: bigint };

/**
 * `now` in seconds. V1: the first phase ends at the position's expiration at the latest, so the position is needed.
 * Returns undefined for a V1 challenge whose position is unknown.
 */
export function auctionState(
	challenge: Pick<ChallengeQuery, "version" | "start" | "duration" | "liqPrice">,
	position: { expiration: number } | undefined,
	now: number = Math.floor(Date.now() / 1000)
): AuctionState | undefined {
	if (challenge.version === 1 && !position) return undefined;

	const period = challenge.duration;
	const liqPrice = BigInt(challenge.liqPrice);
	const firstPhase = challenge.version === 1 ? Math.min(Math.max(position!.expiration - challenge.start, 0), period) : period;
	const elapsed = now - (challenge.start + firstPhase);

	if (elapsed <= 0) return { phase: "averting", price: liqPrice };
	if (elapsed >= period) return { phase: "expired", price: 0n };
	// same order of operations as the contract
	return { phase: "auction", price: (liqPrice / BigInt(period)) * BigInt(period - elapsed) };
}

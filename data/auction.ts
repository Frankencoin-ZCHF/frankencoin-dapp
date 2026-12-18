import { useEffect, useMemo, useState } from "react";
import type { ChallengeQuery } from "@frankencoin/api";
import { ADDRESS, ChainIdMain, ChainIdSide } from "@frankencoin/zchf";
import { Address } from "viem";
import { useChallenges } from "./challenges";

/** Current time in ms, re-rendered every `intervalMs`. Auction phase and price depend on the clock, not on a refetch. */
export function useNow(intervalMs: number = 1000): number {
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		const id = setInterval(() => setNow(Date.now()), intervalMs);
		return () => clearInterval(id);
	}, [intervalMs]);

	return now;
}

/**
 * Timestamps (seconds) of an auction: when the price starts to decline and when it reaches zero.
 * Same phase rule as `auctionState`. Undefined for a V1 challenge whose position is unknown.
 */
export function auctionTimes(
	challenge: Pick<ChallengeQuery, "version" | "start" | "duration">,
	position: { expiration: number } | undefined
): { declineStart: number; end: number } | undefined {
	if (challenge.version === 1 && !position) return undefined;
	const period = challenge.duration;
	const firstPhase = challenge.version === 1 ? Math.min(Math.max(position!.expiration - challenge.start, 0), period) : period;
	return { declineStart: challenge.start + firstPhase, end: challenge.start + firstPhase + period };
}

const EMPTY_BY_POSITION: Record<Address, ChallengeQuery[]> = {};

/** All challenges (any status) grouped by lowercase position address. */
export function useChallengesByPosition(): Record<Address, ChallengeQuery[]> {
	const challenges = useChallenges();
	return useMemo(() => {
		if (challenges.length === 0) return EMPTY_BY_POSITION;
		const map: Record<Address, ChallengeQuery[]> = {};
		for (const c of challenges) (map[c.position] ??= []).push(c);
		return map;
	}, [challenges]);
}

/** ZCHF token of a chain (lowercase): the Frankencoin on mainnet, the CCIP bridged one on the other chains. */
export function zchfOf(chainId: number): Address {
	const a = ADDRESS[chainId as ChainIdMain | ChainIdSide] as { frankencoin?: Address; ccipBridgedFrankencoin?: Address } | undefined;
	return (a?.frankencoin ?? a?.ccipBridgedFrankencoin ?? ADDRESS[1].frankencoin).toLowerCase() as Address;
}

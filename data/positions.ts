import { queryOptions, useQuery } from "@tanstack/react-query";
import type { MintingUpdateQuery, OwnerTransferQuery, PositionQuery } from "@frankencoin/api";
import { Address } from "viem";
import { apiAll, apiGet } from "./client";
import { addr, EMPTY_ARRAY } from "./util";

// --------------------------------------------------------------------------------
// Queries

export const positionsQuery = queryOptions({
	queryKey: ["api", "positions"],
	queryFn: ({ signal }) => apiGet<PositionQuery[]>("/positions", undefined, signal),
	meta: { live: true },
});

export const mintingUpdatesQuery = (filter: { position?: Address; owner?: Address; chainId?: number; feePaid?: boolean }) =>
	queryOptions({
		queryKey: ["api", "positions", "mintingupdates", filter],
		queryFn: ({ signal }) => apiAll<MintingUpdateQuery>("/positions/mintingupdates", filter, signal),
		meta: { live: true },
	});

export const ownerTransfersQuery = (filter: { position?: Address; owner?: Address; chainId?: number }) =>
	queryOptions({
		queryKey: ["api", "positions", "transfers", filter],
		queryFn: ({ signal }) => apiAll<OwnerTransferQuery>("/positions/transfers", filter, signal),
	});

export const ownerReportQuery = (owner: Address | undefined) =>
	queryOptions({
		queryKey: ["api", "positions", "owner", owner],
		enabled: !!owner,
		queryFn: async ({ signal }) => {
			const [debt, history] = await Promise.all([
				apiGet<{ year: number; debt: string }[]>(`/positions/owners/${owner}/debt`, undefined, signal),
				apiGet<{ year: number; positions: { chainId: number; position: Address }[] }[]>(
					`/positions/owners/${owner}/history`,
					undefined,
					signal
				),
			]);
			return { debt, history };
		},
	});

export const ownerValueLockedQuery = (owner: Address | undefined) =>
	queryOptions({
		queryKey: ["api", "prices", "owner", owner, "value-locked"],
		enabled: !!owner,
		queryFn: ({ signal }) => apiGet<{ year: number; value: string }[]>(`/prices/owners/${owner}/value-locked`, undefined, signal),
	});

// --------------------------------------------------------------------------------
// Derived views. Computed once per fetched list (React Query keeps the result while the data is unchanged).

const DAY_MS = 24 * 60 * 60 * 1000;

export type PositionIndex = {
	/** every position the indexer knows */
	all: PositionQuery[];
	/** not closed, not denied, holds collateral */
	open: PositionQuery[];
	closed: PositionQuery[];
	denied: PositionQuery[];
	/** open positions that are originals (not clones) */
	originals: PositionQuery[];
	/** `all` by position address */
	byAddress: Record<Address, PositionQuery>;
	/** open positions grouped by original, one group per original */
	openByOriginal: PositionQuery[][];
	/** open positions grouped by collateral token, one group per collateral */
	openByCollateral: PositionQuery[][];
	/** `all` by lowercase owner address */
	byOwner: Record<Address, PositionQuery[]>;
};

export const isOpenPosition = (p: PositionQuery): boolean => !p.closed && !p.denied && BigInt(p.collateralBalance) > 0n;

/** Positions that may still be vetoed: within the application period or started within the last 5 days. Clock dependent, call at render time. */
export const isRequestedPosition = (p: PositionQuery, now = Date.now()): boolean => p.start * 1000 + 5 * DAY_MS > now && !p.denied;

function group<T>(items: T[], key: (item: T) => string): T[][] {
	const groups = new Map<string, T[]>();
	for (const item of items) {
		const k = key(item);
		const g = groups.get(k);
		if (g) g.push(item);
		else groups.set(k, [item]);
	}
	return [...groups.values()];
}

const EMPTY_INDEX: PositionIndex = {
	all: EMPTY_ARRAY,
	open: EMPTY_ARRAY,
	closed: EMPTY_ARRAY,
	denied: EMPTY_ARRAY,
	originals: EMPTY_ARRAY,
	byAddress: {},
	openByOriginal: EMPTY_ARRAY,
	openByCollateral: EMPTY_ARRAY,
	byOwner: {},
};

function toIndex(all: PositionQuery[]): PositionIndex {
	const open = all.filter(isOpenPosition);
	const byAddress: Record<Address, PositionQuery> = {};
	const byOwner: Record<Address, PositionQuery[]> = {};
	for (const p of all) {
		byAddress[p.position] = p;
		(byOwner[p.owner] ??= []).push(p);
	}

	return {
		all,
		open,
		closed: all.filter((p) => p.closed),
		denied: all.filter((p) => p.denied),
		originals: open.filter((p) => p.isOriginal),
		byAddress,
		// one group per open original, with its open clones
		openByOriginal: group(open, (p) => p.original).filter((g) => g.some((p) => p.isOriginal)),
		openByCollateral: group(open, (p) => p.collateral),
		byOwner,
	};
}

// @dev: stable function identity, so `select` is not re-run while the data is unchanged
const selectIndex = (all: PositionQuery[]) => toIndex(all);

// --------------------------------------------------------------------------------
// Hooks

export function usePositionIndex(): PositionIndex & { isLoading: boolean } {
	const { data, isLoading } = useQuery({ ...positionsQuery, select: selectIndex });
	return { ...(data ?? EMPTY_INDEX), isLoading };
}

/** All positions. Prefer `usePositionIndex` when you need open/closed/by-address views. */
export function usePositions(): PositionQuery[] {
	const { data } = useQuery(positionsQuery);
	return data ?? EMPTY_ARRAY;
}

export function usePosition(address?: string): PositionQuery | undefined {
	const { byAddress } = usePositionIndex();
	return address ? byAddress[addr(address)] : undefined;
}

/** Positions of an owner (any state). */
export function useOwnedPositions(owner?: string): PositionQuery[] {
	const { byOwner } = usePositionIndex();
	return (owner && byOwner[addr(owner)]) || EMPTY_ARRAY;
}

export function useMintingUpdates(filter: { position?: Address; owner?: Address; chainId?: number; feePaid?: boolean }, enabled = true) {
	const { data, isLoading } = useQuery({ ...mintingUpdatesQuery(filter), enabled });
	return { updates: data ?? EMPTY_ARRAY, isLoading };
}

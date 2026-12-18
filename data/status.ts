import { queryOptions, useQuery } from "@tanstack/react-query";
import { getBlockNumber } from "@wagmi/core";
import { mainnet } from "viem/chains";
import { WAGMI_CONFIG } from "../app.config";
import { apiGet, ponderGet } from "./client";

/** `GET /status` of the indexer: the indexed head per chain. */
type PonderStatus = Record<string, { id: number; block: { number: number; timestamp: number } }>;

/** Ethereum blocks the indexer may trail the chain head before its data is considered outdated. */
const MAX_BLOCK_LAG = 10;

export type IndexerStatus = {
	/** the API answers */
	apiOnline: boolean;
	/** the indexer answers */
	indexerOnline: boolean;
	/** the indexer has not finished its historical indexing, i.e. it is (re-)indexing */
	isSyncing: boolean;
	/** the indexer trails the Ethereum head by more than `MAX_BLOCK_LAG` blocks */
	isLagging: boolean;
};

const OFFLINE: IndexerStatus = { apiOnline: false, indexerOnline: false, isSyncing: false, isLagging: false };

export const statusQuery = queryOptions({
	queryKey: ["status"],
	refetchInterval: 60_000,
	staleTime: 30_000,
	queryFn: async ({ signal }): Promise<IndexerStatus> => {
		// settled independently: one failing request must neither hide nor fake another signal
		const [api, ready, indexerStatus, head] = await Promise.allSettled([
			apiGet("/status", undefined, signal),
			ponderGet("/ready", signal),
			ponderGet<PonderStatus>("/status", signal),
			getBlockNumber(WAGMI_CONFIG, { chainId: mainnet.id }),
		]);

		// the indexer answers 503 on /ready while it backfills
		const syncing = ready.status === "rejected" && (ready.reason as { status?: number })?.status === 503;
		const indexed =
			indexerStatus.status === "fulfilled" ? Object.values(indexerStatus.value).find((c) => c.id === mainnet.id)?.block.number ?? 0 : 0;

		return {
			apiOnline: api.status === "fulfilled",
			indexerOnline: ready.status === "fulfilled" || syncing,
			isSyncing: syncing,
			// 0 means the API has not read the indexer, not that it is at genesis
			isLagging: indexed > 0 && head.status === "fulfilled" && Number(head.value) - indexed > MAX_BLOCK_LAG,
		};
	},
});

export function useIndexerStatus(): IndexerStatus {
	return useQuery(statusQuery).data ?? OFFLINE;
}

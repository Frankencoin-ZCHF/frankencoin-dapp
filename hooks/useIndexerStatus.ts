import { useQuery } from "@tanstack/react-query";
import { getBlockNumber } from "@wagmi/core";
import { mainnet } from "viem/chains";
import { CONFIG, FRANKENCOIN_API_CLIENT, WAGMI_CONFIG } from "../app.config";

/** Ethereum blocks the indexer may trail the chain head before its data is considered outdated. */
const MAX_BLOCK_LAG = 10;
const REFETCH_MS = 60_000;

export type IndexerStatus = {
	/** Ponder has not finished its historical indexing, i.e. it is (re-)indexing on some chain. */
	isSyncing: boolean;
	/** The indexer trails the Ethereum head by more than `MAX_BLOCK_LAG` blocks. */
	isLagging: boolean;
};

/** Ethereum block of the indexer the API currently reads from. Its own `status` flag does not reflect lag. */
async function fetchIndexerBlock(): Promise<number> {
	const { data } = await FRANKENCOIN_API_CLIENT.get("/status");
	const { current, primary, backup } = data.dataSources;
	const block = Number((current === "backup" ? backup : primary).blockNumber);
	// 0 means the API has not read the indexer (not checked yet or failing), not that it is at genesis
	if (!block) throw new Error("Indexer block unknown");
	return block;
}

async function fetchIndexerStatus(): Promise<IndexerStatus> {
	// settled independently: a failing request must neither hide nor fake the other signal
	const [ready, indexed, head] = await Promise.allSettled([
		fetch(`${CONFIG.ponder}/ready`),
		fetchIndexerBlock(),
		getBlockNumber(WAGMI_CONFIG, { chainId: mainnet.id }),
	]);

	return {
		isSyncing: ready.status === "fulfilled" && ready.value.status === 503,
		isLagging: indexed.status === "fulfilled" && head.status === "fulfilled" && Number(head.value) - indexed.value > MAX_BLOCK_LAG,
	};
}

export function useIndexerStatus(): IndexerStatus {
	const { data } = useQuery({ queryKey: ["indexerStatus"], queryFn: fetchIndexerStatus, refetchInterval: REFETCH_MS });
	return data ?? { isSyncing: false, isLagging: false };
}

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { mainnet } from "viem/chains";
import { useLiveBlockNumber } from "../hooks/useLiveBlockNumber";

/** Refetch live datasets every N mainnet blocks (about 2 minutes). */
const BLOCKS_PER_REFRESH = 10;

/**
 * The only place that decides when server data is refreshed. Queries that declare `meta: { live: true }` are
 * refetched when the chain has advanced by `BLOCKS_PER_REFRESH` blocks, active ones immediately, the rest when used next.
 */
export default function LiveSync() {
	const queryClient = useQueryClient();
	const { data, error } = useLiveBlockNumber({ chainId: mainnet.id, watch: true });
	const last = useRef<number>(0);

	useEffect(() => {
		if (error || data === undefined) return;
		const height = Number(data);
		if (!last.current) {
			last.current = height; // first value: data was just loaded, nothing to refresh
			return;
		}
		if (height < last.current + BLOCKS_PER_REFRESH) return;

		last.current = height;
		queryClient.invalidateQueries({ predicate: (q) => q.meta?.live === true });
	}, [data, error, queryClient]);

	return null;
}

import { QueryClient } from "@tanstack/react-query";
import { HttpError } from "./client";

/**
 * THE cache of the app. Server data (API, indexer) and wagmi contract reads live in this one QueryClient,
 * there is no second store. It is shared with wagmi in components/Web3Modal.tsx.
 *
 * Freshness is by dataset, not by component:
 *   - `meta: { live: true }` queries are refetched when the chain advances (see data/LiveSync.tsx)
 *   - everything else is refetched when it is stale and used again
 */
export const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 30_000,
			gcTime: 10 * 60_000,
			refetchOnWindowFocus: false,
			retry: (count, error) => {
				// a missing resource or a bad request will not get better
				if (error instanceof HttpError && error.status >= 400 && error.status < 500) return false;
				return count < 2;
			},
		},
	},
});

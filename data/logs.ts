import { queryOptions, useQuery } from "@tanstack/react-query";
import type { AnalyticsProfitLossLog, Paginated } from "@frankencoin/api";
import { apiGet } from "./client";
import { EMPTY_ARRAY } from "./util";

/** The latest profit and loss log entries (newest first), one page only. */
export const latestProfitLossQuery = (limit = 200) =>
	queryOptions({
		queryKey: ["api", "analytics", "profitLoss", "latest", limit],
		queryFn: async ({ signal }) => (await apiGet<Paginated<AnalyticsProfitLossLog>>("/analytics/profitLoss", { limit }, signal)).items,
		staleTime: 5 * 60_000,
	});

export const useLatestProfitLoss = (limit = 200): AnalyticsProfitLossLog[] => useQuery(latestProfitLossQuery(limit)).data ?? EMPTY_ARRAY;

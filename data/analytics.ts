import { queryOptions, useQuery } from "@tanstack/react-query";
import type {
	AnalyticsDailyLog,
	AnalyticsProfitLossLog,
	ApiAnalyticsCollateralExposure,
	ApiAnalyticsFpsEarnings,
	ApiFcsDiscount,
	ApiFcsFees,
	ApiFcsInfo,
	ApiFpsYearlyRow,
	ApiMintingRevenue,
	ReportingToken,
	TransferReferenceQuery,
} from "@frankencoin/api";
import { Address } from "viem";
import { apiAll, apiGet } from "./client";
import { EMPTY_ARRAY } from "./util";

export const dailyLogQuery = queryOptions({
	queryKey: ["api", "analytics", "daily"],
	queryFn: ({ signal }) => apiGet<AnalyticsDailyLog[]>("/analytics/daily", undefined, signal),
	staleTime: 5 * 60_000,
});

export const profitLossQuery = queryOptions({
	queryKey: ["api", "analytics", "profitLoss"],
	queryFn: ({ signal }) => apiAll<AnalyticsProfitLossLog>("/analytics/profitLoss", undefined, signal),
	staleTime: 5 * 60_000,
});

export const fpsEarningsQuery = queryOptions({
	queryKey: ["api", "analytics", "fps", "earnings"],
	queryFn: ({ signal }) => apiGet<ApiAnalyticsFpsEarnings>("/analytics/fps/earnings", undefined, signal),
	staleTime: 5 * 60_000,
});

export const fpsExposureQuery = queryOptions({
	queryKey: ["api", "analytics", "fps", "exposure"],
	queryFn: ({ signal }) => apiGet<ApiAnalyticsCollateralExposure>("/analytics/fps/exposure", undefined, signal),
	staleTime: 5 * 60_000,
});

export const mintingRevenueQuery = queryOptions({
	queryKey: ["api", "analytics", "mintingRevenue"],
	queryFn: ({ signal }) => apiGet<ApiMintingRevenue>("/analytics/mintingRevenue", undefined, signal),
	staleTime: 5 * 60_000,
});

export const fcsInfoQuery = queryOptions({
	queryKey: ["api", "fcs", "info"],
	queryFn: ({ signal }) => apiGet<ApiFcsInfo>("/fcs/info", undefined, signal),
	meta: { live: true },
});

export const fcsDiscountQuery = queryOptions({
	queryKey: ["api", "fcs", "discount"],
	queryFn: ({ signal }) => apiGet<ApiFcsDiscount>("/fcs/discount", undefined, signal),
	meta: { live: true },
});

export const fcsFeesQuery = queryOptions({
	queryKey: ["api", "fcs", "fees"],
	queryFn: ({ signal }) => apiGet<ApiFcsFees>("/fcs/fees", undefined, signal),
	staleTime: 5 * 60_000,
});

export const yearlyReportQuery = (address: Address | undefined, token: ReportingToken, year?: number) =>
	queryOptions({
		queryKey: ["api", "reporting", "yearly", address, token, year],
		enabled: !!address,
		queryFn: ({ signal }) => apiGet<ApiFpsYearlyRow[]>("/reporting/fps/yearly", { address, token, year }, signal),
	});

export type TransferReferenceFilter = { chainId?: number; from?: string; to?: string; reference?: string; start?: number; end?: number };

export const transferReferencesQuery = (filter: TransferReferenceFilter, enabled = true) =>
	queryOptions({
		queryKey: ["api", "transfer", "reference", filter],
		queryFn: ({ signal }) => apiAll<TransferReferenceQuery>("/transfer/reference", filter, signal),
		enabled,
	});

export const useDailyLog = (): AnalyticsDailyLog[] => useQuery(dailyLogQuery).data ?? EMPTY_ARRAY;
export const useProfitLoss = (): AnalyticsProfitLossLog[] => useQuery(profitLossQuery).data ?? EMPTY_ARRAY;
export const useFcsInfo = (): ApiFcsInfo | undefined => useQuery(fcsInfoQuery).data;

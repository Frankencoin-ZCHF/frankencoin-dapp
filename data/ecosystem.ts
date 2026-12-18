import { queryOptions, useQuery } from "@tanstack/react-query";
import type {
	ApiEcosystemCollateralStats,
	ApiEcosystemFpsInfo,
	ApiEcosystemFrankencoinInfo,
	ApiFrankencoinKeyValue,
	ApiFrankencoinSupply,
	EcosystemCollateralItem,
	MinterQuery,
	StablecoinBridge,
	StablecoinBridgeEvent,
} from "@frankencoin/api";
import { apiAll, apiGet } from "./client";
import { EMPTY_ARRAY } from "./util";

export const collateralStatsQuery = queryOptions({
	queryKey: ["api", "ecosystem", "collateral", "stats"],
	queryFn: ({ signal }) => apiGet<ApiEcosystemCollateralStats>("/ecosystem/collateral/stats", undefined, signal),
	meta: { live: true },
});

export const collateralListQuery = queryOptions({
	queryKey: ["api", "ecosystem", "collateral"],
	queryFn: ({ signal }) => apiGet<EcosystemCollateralItem[]>("/ecosystem/collateral", undefined, signal),
	meta: { live: true },
});

export const fpsInfoQuery = queryOptions({
	queryKey: ["api", "ecosystem", "fps", "info"],
	queryFn: ({ signal }) => apiGet<ApiEcosystemFpsInfo>("/ecosystem/fps/info", undefined, signal),
	meta: { live: true },
});

export const frankencoinInfoQuery = queryOptions({
	queryKey: ["api", "ecosystem", "frankencoin", "info"],
	queryFn: ({ signal }) => apiGet<ApiEcosystemFrankencoinInfo>("/ecosystem/frankencoin/info", undefined, signal),
	meta: { live: true },
});

export const keyValuesQuery = (chainId?: number) =>
	queryOptions({
		queryKey: ["api", "ecosystem", "frankencoin", "keyvalues", chainId],
		queryFn: ({ signal }) => apiGet<ApiFrankencoinKeyValue[]>("/ecosystem/frankencoin/keyvalues", { chainId }, signal),
		meta: { live: true },
	});

export const supplyHistoryQuery = queryOptions({
	queryKey: ["api", "ecosystem", "frankencoin", "totalsupply"],
	queryFn: ({ signal }) => apiGet<ApiFrankencoinSupply[]>("/ecosystem/frankencoin/totalsupply", undefined, signal),
	staleTime: 5 * 60_000,
});

export const mintersQuery = queryOptions({
	queryKey: ["api", "ecosystem", "minter"],
	queryFn: ({ signal }) => apiGet<MinterQuery[]>("/ecosystem/minter/list", undefined, signal),
	meta: { live: true },
});

export const stablecoinBridgesQuery = queryOptions({
	queryKey: ["api", "ecosystem", "stablecoin-bridge"],
	queryFn: ({ signal }) => apiGet<{ num: number; list: StablecoinBridge[] }>("/ecosystem/stablecoin-bridge/list", undefined, signal),
	meta: { live: true },
});

export const stablecoinBridgeEventsQuery = (filter: { chainId?: number; bridge?: string; account?: string } = {}) =>
	queryOptions({
		queryKey: ["api", "ecosystem", "stablecoin-bridge", "events", filter],
		queryFn: ({ signal }) => apiAll<StablecoinBridgeEvent>("/ecosystem/stablecoin-bridge/events", filter, signal),
	});

export function useCollateralStats(): ApiEcosystemCollateralStats | undefined {
	return useQuery(collateralStatsQuery).data;
}

export function useFpsInfo(): ApiEcosystemFpsInfo | undefined {
	return useQuery(fpsInfoQuery).data;
}

export function useFrankencoinInfo(): ApiEcosystemFrankencoinInfo | undefined {
	return useQuery(frankencoinInfoQuery).data;
}

export function useMinters(): MinterQuery[] {
	return useQuery(mintersQuery).data ?? EMPTY_ARRAY;
}

export function useSupplyHistory(): ApiFrankencoinSupply[] {
	return useQuery(supplyHistoryQuery).data ?? EMPTY_ARRAY;
}

export function useStablecoinBridges(): StablecoinBridge[] {
	return useQuery({ ...stablecoinBridgesQuery, select: (d) => d.list }).data ?? EMPTY_ARRAY;
}

import { queryOptions, useQuery } from "@tanstack/react-query";
import type { PriceMarketChartObject, PriceQuery } from "@frankencoin/api";
import { Address } from "viem";
import { apiGet } from "./client";
import { addr, EMPTY_ARRAY, indexBy } from "./util";

export const pricesQuery = queryOptions({
	queryKey: ["api", "prices"],
	queryFn: ({ signal }) => apiGet<PriceQuery[]>("/prices", undefined, signal),
	// market prices come from external sources on their own schedule, no need to follow each block
	staleTime: 60_000,
	refetchInterval: 5 * 60_000,
});

export const marketChartQuery = queryOptions({
	queryKey: ["api", "prices", "market-chart"],
	queryFn: ({ signal }) => apiGet<PriceMarketChartObject>("/prices/market-chart", undefined, signal),
	staleTime: 10 * 60_000,
});

export type PriceHistory = { history: Record<number, number> };

export const priceHistoryQuery = queryOptions({
	queryKey: ["api", "prices", "history"],
	queryFn: ({ signal }) => apiGet<Record<Address, PriceQuery & PriceHistory>>("/prices/history", undefined, signal),
	staleTime: 10 * 60_000,
});

export const collateralRatioHistoryQuery = queryOptions({
	queryKey: ["api", "prices", "history", "ratio"],
	queryFn: ({ signal }) =>
		apiGet<{
			timestamp: number;
			collateralRatioBySupply: Record<string, number>;
			collateralRatioByFreeFloat: Record<string, number>;
		}>("/prices/history/ratio", undefined, signal),
	staleTime: 10 * 60_000,
});

const byAddress = (list: PriceQuery[]) => indexBy(list, (p) => addr(p.address));
const EMPTY_MAP: Record<Address, PriceQuery> = {};

/** All prices, by lowercase token address. */
export function usePrices(): Record<Address, PriceQuery> {
	const { data } = useQuery({ ...pricesQuery, select: byAddress });
	return data ?? EMPTY_MAP;
}

export function usePrice(address?: string): PriceQuery | undefined {
	const prices = usePrices();
	return address ? prices[addr(address)] : undefined;
}

export function usePriceList(): PriceQuery[] {
	const { data } = useQuery(pricesQuery);
	return data ?? EMPTY_ARRAY;
}

export function useMarketChart() {
	const { data } = useQuery(marketChartQuery);
	return data;
}

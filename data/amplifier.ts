import { queryOptions, useQuery } from "@tanstack/react-query";
import type { AmplifierActivityQuery, AmplifierPositionQuery, AmplifierQuery } from "@frankencoin/api";
import { apiAll, apiGet } from "./client";
import { EMPTY_ARRAY } from "./util";

export const amplifiersQuery = queryOptions({
	queryKey: ["api", "amplifier"],
	queryFn: ({ signal }) => apiGet<AmplifierQuery[]>("/amplifier", undefined, signal),
	meta: { live: true },
});

export const amplifierPositionsQuery = (filter: { amplifier?: string; chainId?: number; owner?: string } = {}) =>
	queryOptions({
		queryKey: ["api", "amplifier", "positions", filter],
		queryFn: ({ signal }) => apiGet<AmplifierPositionQuery[]>("/amplifier/positions", filter, signal),
		meta: { live: true },
	});

export const amplifierActivityQuery = (filter: { amplifier?: string; chainId?: number; position?: string } = {}) =>
	queryOptions({
		queryKey: ["api", "amplifier", "activity", filter],
		queryFn: ({ signal }) => apiAll<AmplifierActivityQuery>("/amplifier/activity", filter, signal),
	});

export const useAmplifiers = (): AmplifierQuery[] => useQuery(amplifiersQuery).data ?? EMPTY_ARRAY;

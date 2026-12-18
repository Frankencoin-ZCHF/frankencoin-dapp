import { queryOptions, useQuery } from "@tanstack/react-query";
import type {
	ApiSavingsInfo,
	LeadrateModule,
	LeadrateProposedQuery,
	LeadrateRateQuery,
	SavingsActivityQuery,
	SavingsBalance,
	SavingsReferrerAccount,
	SavingsReferrerEarning,
} from "@frankencoin/api";
import { Address } from "viem";
import { apiAll, apiGet } from "./client";
import { addr, EMPTY_ARRAY } from "./util";

export const savingsInfoQuery = queryOptions({
	queryKey: ["api", "savings"],
	queryFn: ({ signal }) => apiGet<ApiSavingsInfo>("/savings", undefined, signal),
	meta: { live: true },
});

export const leadrateQuery = queryOptions({
	queryKey: ["api", "savings", "leadrate"],
	queryFn: ({ signal }) => apiGet<LeadrateModule[]>("/savings/leadrate", undefined, signal),
	meta: { live: true },
});

export const leadrateRatesQuery = queryOptions({
	queryKey: ["api", "savings", "leadrate", "rates"],
	queryFn: ({ signal }) => apiGet<LeadrateRateQuery[]>("/savings/leadrate/rates", undefined, signal),
	meta: { live: true },
});

export const leadrateProposalsQuery = queryOptions({
	queryKey: ["api", "savings", "leadrate", "proposals"],
	queryFn: ({ signal }) => apiGet<LeadrateProposedQuery[]>("/savings/leadrate/proposals", undefined, signal),
	meta: { live: true },
});

/** Savings balances, biggest first. Without `account` this is the full ranking (all pages). */
export const savingsAccountsQuery = (filter: { account?: string; chainId?: number; module?: string } = {}) =>
	queryOptions({
		queryKey: ["api", "savings", "accounts", filter],
		queryFn: ({ signal }) => apiAll<SavingsBalance>("/savings/accounts", filter, signal),
		meta: { live: true },
	});

export const savingsActivityQuery = (filter: { account?: string; chainId?: number; module?: string }, enabled = true) =>
	queryOptions({
		queryKey: ["api", "savings", "activity", filter],
		queryFn: ({ signal }) => apiAll<SavingsActivityQuery>("/savings/activity", filter, signal),
		enabled,
		meta: { live: true },
	});

export const referrerQuery = (referrer: Address | undefined) =>
	queryOptions({
		queryKey: ["api", "savings", "referrer", referrer],
		enabled: !!referrer,
		queryFn: async ({ signal }) => {
			const [accounts, earnings] = await Promise.all([
				apiGet<SavingsReferrerAccount[]>(`/savings/referrer/${referrer}/accounts`, undefined, signal),
				apiGet<SavingsReferrerEarning[]>(`/savings/referrer/${referrer}/earnings`, undefined, signal),
			]);
			return { accounts, earnings };
		},
	});

export function useSavingsInfo(): ApiSavingsInfo | undefined {
	return useQuery(savingsInfoQuery).data;
}

/** Lead rate state of every savings module, one entry per chain and module. */
export function useLeadrateModules(): LeadrateModule[] {
	return useQuery(leadrateQuery).data ?? EMPTY_ARRAY;
}

/** Lead rate state of one module. */
export function useLeadrateModule(chainId: number, module?: string): LeadrateModule | undefined {
	const modules = useLeadrateModules();
	return modules.find((m) => m.chainId === chainId && (!module || m.module === addr(module)));
}

export function useLeadrateRates(filter?: { chainId?: number; module?: string }): LeadrateRateQuery[] {
	const rates = useQuery(leadrateRatesQuery).data ?? EMPTY_ARRAY;
	if (!filter) return rates;
	return rates.filter((r) => (filter.chainId === undefined || r.chainId === filter.chainId) && (!filter.module || r.module === addr(filter.module)));
}

export function useLeadrateProposals(filter?: { chainId?: number; module?: string }): LeadrateProposedQuery[] {
	const proposals = useQuery(leadrateProposalsQuery).data ?? EMPTY_ARRAY;
	if (!filter) return proposals;
	return proposals.filter(
		(r) => (filter.chainId === undefined || r.chainId === filter.chainId) && (!filter.module || r.module === addr(filter.module))
	);
}

/** Full ranking of all savers. */
export function useSavingsRanking(): SavingsBalance[] {
	return useQuery(savingsAccountsQuery()).data ?? EMPTY_ARRAY;
}

/** Latest savings activity of all accounts, or of one account. */
export function useSavingsActivity(account?: string, enabled = true): SavingsActivityQuery[] {
	return useQuery(savingsActivityQuery({ account: account ? addr(account) : undefined }, enabled)).data ?? EMPTY_ARRAY;
}

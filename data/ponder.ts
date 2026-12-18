import { queryOptions, useQuery } from "@tanstack/react-query";
import { ADDRESS } from "@frankencoin/zchf";
import { Address, isAddressEqual, zeroAddress } from "viem";
import { mainnet } from "viem/chains";
import { ponderAll } from "./client";
import { addr, EMPTY_ARRAY } from "./util";

/**
 * Data that only the indexer has and that the API does not serve (yet): holder lists, delegations, per-account trades.
 * These are read with the same QueryClient as everything else, so they are cached, shared and deduplicated.
 */

// --------------------------------------------------------------------------------
// FPS holders

export type TokenHolder = { account: Address; balance: bigint; updated: number };

// 0.001 token (18 decimals) drops dust accounts, keeps every real holder
const MIN_BALANCE = "1000000000000000";

// @dev: voting power is balance x holding duration, so ranking/limiting by balance would drop long-held small
// positions that carry a large share of votes. Walk every holder instead.
export const holdersQuery = (token: Address = ADDRESS[mainnet.id].equity) =>
	queryOptions({
		queryKey: ["ponder", "holders", addr(token)],
		queryFn: async ({ signal }): Promise<TokenHolder[]> => {
			const rows = await ponderAll<{ account: Address; balance: string; updated: string }>(
				"eRC20BalanceMappings",
				["account", "balance", "updated"],
				{ where: { chainId: mainnet.id, token: addr(token), balance_gt: MIN_BALANCE }, orderBy: "balance", orderDirection: "desc", signal }
			);
			return rows.map((r) => ({ account: addr(r.account), balance: BigInt(r.balance), updated: Number(r.updated) }));
		},
		staleTime: 5 * 60_000,
	});

export function useTokenHolders(token?: Address): { loading: boolean; holders: TokenHolder[] } {
	const { data, isLoading } = useQuery(holdersQuery(token));
	return { loading: isLoading, holders: data ?? EMPTY_ARRAY };
}

// --------------------------------------------------------------------------------
// Delegations

export type VotingSystem = "fps" | "fcs";

// Real on-chain quorum per system (Governance.sol: QUORUM = 200 on the already-deployed, immutable FPS Equity
// contract = 2%, vs 100 on FCS's freshly-deployed MainnetVotes/BridgedVotes = 1%). Single source of truth: both
// the display cutoff on the voters table and the actual qualification gate key off this.
export const QUORUM_RATIO: Record<VotingSystem, number> = { fps: 0.02, fcs: 0.01 };

export type DelegationQuery = {
	owners: Record<Address, Address>;
	delegatees: Record<Address, Address[]>;
	allOwners: Address[];
	allDelegatees: Address[];
};

const EMPTY_DELEGATION: DelegationQuery = { owners: {}, delegatees: {}, allOwners: [], allDelegatees: [] };

// FPS delegation lives on the Equity token itself. FCS delegation lives on MainnetVotes/BridgedVotes (a separate
// governance-helper contract) and is synced across chains; mainnet is the source of truth for qualification.
export const delegationsQuery = (system: VotingSystem) =>
	queryOptions({
		queryKey: ["ponder", "delegations", system],
		queryFn: async ({ signal }): Promise<DelegationQuery> => {
			const rows = await ponderAll<{ owner: Address; delegatedTo: Address }>(
				system === "fcs" ? "fCSDelegations" : "equityDelegations",
				["owner", "delegatedTo"],
				{ where: { chainId: mainnet.id }, signal }
			);

			const out: DelegationQuery = { owners: {}, delegatees: {}, allOwners: [], allDelegatees: [] };
			const seen = new Set<Address>();
			for (const r of rows) {
				const owner = addr(r.owner);
				const to = addr(r.delegatedTo);
				out.owners[owner] = to;
				out.allOwners.push(owner);
				(out.delegatees[to] ??= []).push(owner);
				if (!seen.has(to)) {
					seen.add(to);
					out.allDelegatees.push(to);
				}
			}
			return out;
		},
		staleTime: 2 * 60_000,
	});

export function useDelegations(system: VotingSystem = "fps"): DelegationQuery {
	return useQuery(delegationsQuery(system)).data ?? EMPTY_DELEGATION;
}

// --------------------------------------------------------------------------------
// Equity trades of one account (FPS invest/redeem and FCS deposit/withdraw/wrap/unwrap)

export interface EquityTrade {
	count: number;
	created: number;
	txHash: string;
	kind: string;
	amount: bigint;
	shares: bigint;
	price: bigint;
}

type Raw = { amount?: string; assets?: string; kind?: string; price?: string; shares?: string; txHash: string; count: string; created: string };

// FCS deposit/withdraw share the ZCHF<->shares shape of FPS invest/redeem, so they normalize into the same fields.
// Wrap/unwrap are a strict 1:1 FPS<->FCS swap with no ZCHF leg: amount and price stay 0n, the row renderer special-cases them.
const common = (r: Raw) => ({ count: Number(r.count), created: Number(r.created), txHash: r.txHash });

export const equityTradesQuery = (account: Address | undefined) =>
	queryOptions({
		queryKey: ["ponder", "equity-trades", account && addr(account)],
		enabled: !!account && !isAddressEqual(account, zeroAddress),
		queryFn: async ({ signal }): Promise<EquityTrade[]> => {
			const a = addr(account!);
			const base = { chainId: mainnet.id };
			const [equity, deposits, withdraws, wraps, unwraps] = await Promise.all([
				ponderAll<Raw>("equityTrades", ["amount", "kind", "price", "shares", "txHash", "count", "created"], {
					where: { ...base, trader: a },
					signal,
				}),
				ponderAll<Raw>("fCSDeposits", ["assets", "shares", "txHash", "count", "created"], { where: { ...base, owner: a }, signal }),
				ponderAll<Raw>("fCSWithdraws", ["assets", "shares", "txHash", "count", "created"], { where: { ...base, owner: a }, signal }),
				ponderAll<Raw>("fCSWrappeds", ["amount", "txHash", "count", "created"], { where: { ...base, who: a }, signal }),
				ponderAll<Raw>("fCSUnwrappeds", ["amount", "txHash", "count", "created"], { where: { ...base, who: a }, signal }),
			]);

			const assetTrade =
				(kind: string) =>
				(r: Raw): EquityTrade => {
					const assets = BigInt(r.assets!);
					const shares = BigInt(r.shares!);
					return { ...common(r), kind, amount: assets, shares, price: shares > 0n ? (assets * 10n ** 18n) / shares : 0n };
				};
			const swapTrade =
				(kind: string) =>
				(r: Raw): EquityTrade => ({ ...common(r), kind, amount: 0n, shares: BigInt(r.amount!), price: 0n });

			return [
				...equity.map((r): EquityTrade => ({ ...common(r), kind: r.kind!, amount: BigInt(r.amount!), shares: BigInt(r.shares!), price: BigInt(r.price!) })),
				...deposits.map(assetTrade("FCS Deposit")),
				...withdraws.map(assetTrade("FCS Withdraw")),
				...wraps.map(swapTrade("FCS Wrap")),
				...unwraps.map(swapTrade("FCS Unwrap")),
			];
		},
		staleTime: 60_000,
	});

export function useEquityTrades(account: Address): EquityTrade[] {
	return useQuery(equityTradesQuery(account)).data ?? EMPTY_ARRAY;
}

// --------------------------------------------------------------------------------
// Savings referrer mappings (every account that saves with a referrer)

export interface SavingsReferrerMapping {
	chainId: number;
	module: Address;
	referrer: Address;
	account: Address;
	balance: bigint;
}

export const savingsReferrerMappingsQuery = queryOptions({
	queryKey: ["ponder", "savings-referrer-mappings"],
	queryFn: async ({ signal }): Promise<SavingsReferrerMapping[]> => {
		const rows = await ponderAll<{ chainId: number; module: Address; referrer: Address; account: Address; balance: string }>(
			"savingsReferrerMappings",
			["chainId", "module", "referrer", "account", "balance"],
			{ where: { referrer_not: zeroAddress }, orderBy: "balance", orderDirection: "desc", signal }
		);
		return rows.map((r) => ({
			chainId: r.chainId,
			module: addr(r.module),
			referrer: addr(r.referrer),
			account: addr(r.account),
			balance: BigInt(r.balance),
		}));
	},
	staleTime: 2 * 60_000,
});

export function useSavingsReferrerMappings(): { loading: boolean; mappings: SavingsReferrerMapping[] } {
	const { data, isLoading } = useQuery(savingsReferrerMappingsQuery);
	return { loading: isLoading, mappings: data ?? EMPTY_ARRAY };
}

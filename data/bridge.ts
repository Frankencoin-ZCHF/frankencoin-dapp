import { queryOptions, useQuery } from "@tanstack/react-query";
import { apiGet } from "./client";
import { EMPTY_ARRAY } from "./util";

// @dev: the API does not export these row types yet, so they are declared here to match `GET /bridge/*`
export type CcipProposal = {
	chainId: number;
	hash: string;
	proposer: string | null;
	type: string | null;
	deadline: number;
	status: string;
	details: string | null;
	created: number;
	txHash: string;
	deniedAt: number | null;
	deniedTxHash: string | null;
	enactedAt: number | null;
	enactedTxHash: string | null;
};

export type CcipChain = {
	chainId: number;
	remoteChainSelector: string;
	active: boolean;
	remoteTokenAddress: string | null;
	outboundEnabled: boolean;
	outboundCapacity: string;
	outboundRate: string;
	inboundEnabled: boolean;
	inboundCapacity: string;
	inboundRate: string;
	rateLimitUpdatedAt: number | null;
};

export const ccipProposalsQuery = queryOptions({
	queryKey: ["api", "bridge", "proposals"],
	queryFn: ({ signal }) => apiGet<CcipProposal[]>("/bridge/proposals", undefined, signal),
	meta: { live: true },
});

export const ccipChainsQuery = queryOptions({
	queryKey: ["api", "bridge", "chains"],
	queryFn: ({ signal }) => apiGet<CcipChain[]>("/bridge/chains", undefined, signal),
	meta: { live: true },
});

export const useCcipProposals = (): CcipProposal[] => useQuery(ccipProposalsQuery).data ?? EMPTY_ARRAY;
export const useCcipChains = (): CcipChain[] => useQuery(ccipChainsQuery).data ?? EMPTY_ARRAY;

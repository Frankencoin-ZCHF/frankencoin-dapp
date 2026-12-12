import { ADDRESS, BridgedGovernanceABI, BridgedVotesABI, ChainIdSide } from "@frankencoin/zchf";
import { useReadContracts } from "wagmi";
import { Address } from "viem";
import { mainnet } from "viem/chains";
import { VotingSystem } from "./useDelegationQuery";

export type VotesToSync = {
	system: VotingSystem; // which mainnet sender to push through, see GovernanceSyncAction
	voters: Address[];
};

const MAINNET = ADDRESS[mainnet.id];

// The FPS votes held by the FCS contract reach the FCS governance modules through the delegation chain
// FCS -> InterestGovernance -> MinterGovernance -> CCIPGovernance, so each link has to be known on the side chain.
const FCS_FPS_VOTERS: Address[] = [MAINNET.fcs, MAINNET.interestGovernance, MAINNET.minterGovernance];

// A wallet that qualifies on mainnet has no veto power on a side chain until its votes have been pushed there
// through CCIP. This replays the checkQualified calls a governance action on `chainId` runs into and returns the
// votes that still have to be synced for it to pass — undefined if there are none, as is always the case on mainnet.
//
// FPS: BridgedGovernance.checkQualified(sender, helpers), as called by e.g. CCIPAdmin.
// FCS: BridgedVotes.checkQualified(sender, helpers), as called by the FCS module (CCIPGovernance, ...). The module
//      then acts with the FPS votes of the FCS contract, which BridgedGovernance has to know about as well.
//
// `helpers` and `system` are the ones the action itself uses, see useQualifiedVotingSystem.
export const useVotesToSync = (chainId: number, address: Address | undefined, helpers: Address[], system: VotingSystem) => {
	const side = chainId !== mainnet.id ? ADDRESS[chainId as ChainIdSide] : undefined;

	const checks: { votes: VotesToSync; contract: object }[] = [];
	if (side && address) {
		const fps = { address: side.ccipBridgedGovernance, abi: BridgedGovernanceABI, chainId, functionName: "checkQualified" };
		const own: Address[] = [address, ...helpers];
		if (system === "fcs") {
			checks.push({
				votes: { system: "fcs", voters: own },
				contract: {
					address: side.bridgedVotes,
					abi: BridgedVotesABI,
					chainId,
					functionName: "checkQualified",
					args: [address, helpers],
				},
			});
			checks.push({
				votes: { system: "fps", voters: FCS_FPS_VOTERS },
				contract: { ...fps, args: [side.ccipGovernance, [MAINNET.fcs]] },
			});
		} else {
			checks.push({ votes: { system: "fps", voters: own }, contract: { ...fps, args: [address, helpers] } });
		}
	}

	const { data, isLoading } = useReadContracts({
		contracts: checks.map((c) => c.contract) as any,
		query: {
			enabled: checks.length > 0,
			// keep looking while a sync is outstanding, so the action unlocks by itself once the CCIP message lands
			refetchInterval: (query) => (query.state.data?.some((r) => r.status === "failure") ? 20_000 : false),
		},
	});

	// checkQualified returns nothing and reverts when not qualified, so a failed read is the answer
	const failed = checks.find((_, i) => data?.[i]?.status === "failure");

	return { votesToSync: failed?.votes, isLoading };
};

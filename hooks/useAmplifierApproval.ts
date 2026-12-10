import { useReadContract } from "wagmi";
import { Address, zeroAddress } from "viem";
import { mainnet } from "viem/chains";
import { ADDRESS, ChainId, ChainIdSide, FrankencoinABI } from "@frankencoin/zchf";

export type AmplifierApproval = "loading" | "approved" | "rejected" | "error";

/**
 * Checks whether an address may be treated as an amplifier. Anyone can deploy a contract that
 * mimics the amplifier interface, so only active Frankencoin minters qualify. The question is
 * always put to the canonical ZCHF contract of the chain, never to an address reported by the
 * contract under test.
 */
export const useAmplifierApproval = (amplifier: Address | undefined, chainId: ChainId): AmplifierApproval => {
	const zchf = chainId === mainnet.id ? ADDRESS[mainnet.id].frankencoin : ADDRESS[chainId as ChainIdSide].ccipBridgedFrankencoin;

	const { data: isMinter, isError } = useReadContract({
		chainId,
		address: zchf,
		abi: FrankencoinABI,
		functionName: "isMinter",
		args: [amplifier ?? zeroAddress],
		query: { enabled: !!amplifier },
	});

	if (!amplifier) return "loading";
	if (isMinter === true) return "approved";
	if (isMinter === false) return "rejected";
	return isError ? "error" : "loading";
};

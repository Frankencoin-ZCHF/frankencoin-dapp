import AppCard from "@components/AppCard";
import { Address, formatUnits, isAddress, zeroAddress } from "viem";
import { KeyValueList, KeyValueRow } from "@components/KeyValue";
import AppLink from "@components/AppLink";
import { mainnet } from "viem/chains";
import { ContractUrl, shortenAddress } from "@utils";
import { ADDRESS, ChainIdSide, SupportedChain } from "@frankencoin/zchf";
import { CCIPLaneCapacity, formatLaneState } from "../../hooks/useCCIPLaneCapacity";

interface Props {
	senderAddress: Address | undefined;
	recipientAddress: Address | undefined;
	chain: SupportedChain | undefined;
	recipientChain: SupportedChain | undefined;
	ccipFee: bigint;
	lane?: CCIPLaneCapacity;
}

export default function TransferDetailsCard({ senderAddress, recipientAddress, chain, recipientChain, ccipFee, lane }: Props) {
	const isSameChain = recipientChain?.id == chain?.id;

	// The CCIP message is sent by the contract the user calls (TransferReference on mainnet, BridgedFrankencoin
	// on sidechains), not by the user's wallet, so the explorer has to be filtered by that contract.
	const ccipSender: Address | undefined =
		chain == undefined
			? undefined
			: chain.id == mainnet.id
			? ADDRESS[mainnet.id].transferReference
			: ADDRESS[chain.id as ChainIdSide]?.ccipBridgedFrankencoin;
	const ccipExplorerUrl = `https://ccip.chain.link${ccipSender ? `/address/${ccipSender}` : ""}`;

	senderAddress = senderAddress || zeroAddress;
	recipientAddress = recipientAddress || zeroAddress;

	return (
		<AppCard title="Outcome">
			<KeyValueList className="p-4">
				<KeyValueRow label="Sender">
					<AppLink
						className=""
						label={isAddress(senderAddress) ? shortenAddress(senderAddress) : "Invalid Input"}
						href={ContractUrl(senderAddress || zeroAddress, chain)}
						external={true}
					/>
				</KeyValueRow>
				<KeyValueRow label="From">{chain?.name}</KeyValueRow>

				<div className="md:mt-4" />

				<KeyValueRow label="Recipient">
					<AppLink
						className=""
						label={isAddress(recipientAddress) ? shortenAddress(recipientAddress) : "Invalid Input"}
						href={ContractUrl(recipientAddress || zeroAddress, recipientChain)}
						external={true}
					/>
				</KeyValueRow>
				<KeyValueRow label="To">{recipientChain?.name}</KeyValueRow>
			</KeyValueList>

			<div className="md:mt-4 text-lg font-bold text-text-primary">CCIP Details</div>
			<KeyValueList className="p-4">
				<KeyValueRow label="Bridging ZCHF">{isSameChain ? "False" : "True"}</KeyValueRow>

				{!isSameChain && lane && (
					<>
						<KeyValueRow label="Outgoing Lane">{formatLaneState(lane.outbound)}</KeyValueRow>
						<KeyValueRow label="Incoming Lane">{formatLaneState(lane.inbound)}</KeyValueRow>
					</>
				)}

				<KeyValueRow label="CCIP Fee">
					{Math.round(Number(formatUnits(ccipFee, 18)) * 100000000) / 100000000} {chain?.nativeCurrency.symbol}
				</KeyValueRow>
				<KeyValueRow label="CCIP Explorer">
					<AppLink className="" label="All Transfers" external={true} href={ccipExplorerUrl} />
				</KeyValueRow>
			</KeyValueList>
		</AppCard>
	);
}

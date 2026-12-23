import AppCard from "@components/AppCard";
import AddressInput from "@components/Input/AddressInput";
import TokenInput from "@components/Input/TokenInput";
import { useEffect, useState } from "react";
import { Address, isAddress } from "viem";
import { useConnection, useChainId } from "wagmi";
import { WAGMI_CHAIN, WAGMI_CHAINS, WAGMI_CONFIG } from "../../app.config";
import { ADDRESS, BridgedFrankencoinABI, ChainId, ChainIdMain, ChainIdSide, SupportedChain, TransferReferenceABI } from "@frankencoin/zchf";
import { useRouter } from "next/router";
import AddressInputChain from "@components/Input/AddressInputChain";
import { mainnet } from "viem/chains";
import TransferActionMainnet from "./TransferActionMainnet";
import TransferActionSidechain from "./TransferActionSidechain";
import { useUserBalance } from "../../hooks/useUserBalance";
import { readContract, switchChain } from "wagmi/actions";
import TransferDetailsCard from "./TransferDetailsCard";
import { AppKitNetwork } from "@reown/appkit/networks";
import { useAppKitNetwork } from "@reown/appkit/react";
import { getChain } from "@utils";
import { formatLaneAmount, laneAvailableAmount, laneRefillLabel, useCCIPLaneCapacity } from "../../hooks/useCCIPLaneCapacity";
import { useCCIPSupportedDestinations } from "../../hooks/useCCIPSupportedLanes";

export default function TransferInteractionCard() {
	const router = useRouter();
	const chainId = useChainId() as ChainId;
	const { address } = useConnection();
	const AppKitNetwork = useAppKitNetwork();
	const chain = getChain(chainId);
	const isMainnetChain = chainId == mainnet.id;

	const userBalance = useUserBalance();
	const balance = userBalance[chainId as ChainId]?.frankencoin ?? 0n;

	const [recipient, setRecipient] = useState<string>((router.query.recipient as string) ?? "");
	const [recipientChainName, setRecipientChainName] = useState<string>((router.query.chain as string) ?? WAGMI_CHAIN.name);
	const [recipientChain, setRecipientChain] = useState<SupportedChain>(WAGMI_CHAIN);

	const [refToggle, setRefToggle] = useState<boolean>(((router.query.reference as string) ?? "").length > 0);
	const [reference, setReference] = useState<string>((router.query.reference as string) ?? "");
	const [amount, setAmount] = useState<bigint>(BigInt((router.query.amount as string) ?? "0"));
	const [ccipFee, setCcipFee] = useState<bigint>(0n);
	const [isLoaded, setLoaded] = useState<boolean>(false);

	const isCrossChain = recipientChain.id != chainId;
	const supportedDestinations = useCCIPSupportedDestinations(chainId);
	const destinationChains = WAGMI_CHAINS.filter(
		(c) => c.id == chainId || supportedDestinations == undefined || supportedDestinations.includes(c.id as ChainId)
	).map((c) => c.name);
	const isLaneSupported =
		!isCrossChain || supportedDestinations == undefined || supportedDestinations.includes(recipientChain.id as ChainId);
	const lane = useCCIPLaneCapacity(chainId, isCrossChain && isLaneSupported ? (recipientChain.id as ChainId) : undefined);

	// a cross chain transfer cannot exceed what the lane can take right now, so "Max" is the smaller of that and the balance
	const laneAvailable = isCrossChain ? laneAvailableAmount(lane) : null;
	const maxAmount = laneAvailable != null && laneAvailable < balance ? laneAvailable : balance;

	useEffect(() => {
		if (isLoaded) {
			setReference("");
			setAmount(0n);
			setRecipient("");
			setLoaded(false);
		}
	}, [isLoaded]);

	// a pair without a direct CCIP lane is not offered, fall back to staying on the sender chain
	useEffect(() => {
		if (!isLaneSupported && chain) setRecipientChainName(chain.name);
	}, [isLaneSupported, chain]);

	useEffect(() => {
		if (reference.length > 0 && !refToggle) setRefToggle(true);
		else if (reference.length == 0 && refToggle) setRefToggle(false);
	}, [reference, refToggle]);

	useEffect(() => {
		let targetChainToCheck = recipientChainName.toLowerCase();

		if (targetChainToCheck == "optimism") {
			targetChainToCheck = "OP Mainnet";
		} else if (targetChainToCheck == "arbitrum") {
			targetChainToCheck = "Arbitrum One";
		}

		const targetChain = WAGMI_CHAINS.find((c) => c.name.toLowerCase() == targetChainToCheck.toLowerCase());
		if (!targetChain) {
			setRecipientChain(WAGMI_CHAIN);
			setRecipientChainName(WAGMI_CHAIN.name);
			console.error("targetChain not found");
			return;
		} else {
			setRecipientChain(targetChain);
			setRecipientChainName(targetChain.name);
		}

		if (targetChain.id == chainId) {
			setCcipFee(0n);
			return;
		}

		const fetcher = async () => {
			if (isAddress(recipient) && targetChain) {
				if (chainId == mainnet.id) {
					const getCCIPFee = await readContract(WAGMI_CONFIG, {
						address: ADDRESS[chainId as ChainIdMain].transferReference,
						abi: TransferReferenceABI,
						functionName: "getCCIPFee",
						args: [BigInt(ADDRESS[targetChain.id as ChainIdSide].chainSelector), recipient, amount, true],
					});

					setCcipFee(getCCIPFee);
				} else {
					const getCCIPFee = await readContract(WAGMI_CONFIG, {
						address: ADDRESS[chainId as ChainIdSide].ccipBridgedFrankencoin,
						abi: BridgedFrankencoinABI,
						functionName: "getCCIPFee",
						args: [BigInt(ADDRESS[targetChain.id as ChainIdSide].chainSelector), recipient, amount, true],
					});

					setCcipFee(getCCIPFee);
				}
			}
		};

		fetcher();
	}, [amount, chainId, recipient, recipientChainName]);

	const errorRecipient = () => {
		if (recipient != "" && !isAddress(recipient)) return "Invalid recipient address";
		else return "";
	};

	// All lane checks block the transfer: exceeding the outgoing bucket reverts on the source chain, and exceeding the
	// incoming bucket leaves the message stuck on the destination until the lane has refilled, which can take a long time.
	const errorAmount = () => {
		if (!isLaneSupported) return `No direct CCIP lane from ${chain?.name} to ${recipientChain.name}.`;
		if (isCrossChain && lane.loaded) {
			const laneError = laneErrorAmount();
			if (laneError) return laneError;
		}
		if (amount > balance) return `Not enough ZCHF in your wallet.`;
		return "";
	};

	const laneErrorAmount = () => {
		const { outbound, inbound } = lane;
		if (outbound?.isEnabled && amount > outbound.capacity) {
			return `Exceeds the lane capacity of ${formatLaneAmount(outbound.capacity)} ZCHF from ${chain?.name} to ${
				recipientChain.name
			}.`;
		}
		if (inbound?.isEnabled && amount > inbound.capacity) {
			return `Exceeds the incoming lane capacity of ${formatLaneAmount(inbound.capacity)} ZCHF on ${recipientChain.name}.`;
		}
		if (outbound?.isEnabled && amount > outbound.tokens) {
			const refill = laneRefillLabel(outbound, amount);
			return `Only ${formatLaneAmount(outbound.tokens)} ZCHF can currently be sent to ${recipientChain.name}${
				refill ? `, enough capacity in ${refill}` : ""
			}.`;
		}
		if (inbound?.isEnabled && amount > inbound.tokens) {
			const refill = laneRefillLabel(inbound, amount);
			return `Only ${formatLaneAmount(inbound.tokens)} ZCHF can currently be received on ${recipientChain.name}${
				refill ? `, enough capacity in ${refill}` : ""
			}.`;
		}
		return "";
	};

	const onChangeAmount = (value: string) => {
		const valueBigInt = BigInt(value);
		setAmount(valueBigInt);
	};

	const onChangeChain = (value: string) => {
		const chain = WAGMI_CHAINS.find((c) => c.name == value) as AppKitNetwork;
		if (chain == undefined) return;
		// without a connected wallet AppKit has no chain to switch, so set the chain of the wagmi config directly
		if (address) AppKitNetwork.switchNetwork(chain);
		else switchChain(WAGMI_CONFIG, { chainId: chain.id as ChainId });
	};

	const isDisabled = !isAddress(recipient) || (refToggle && reference.length == 0) || amount == 0n || errorAmount() != "";

	return (
		<section className="grid grid-cols-1 md:grid-cols-2 gap-4 mx-auto">
			<AppCard>
				<div className="mt-4 text-lg font-bold text-center">Transfer Parameters</div>

				<AddressInputChain label="Sender" disabled={true} value={address} chain={chain?.name} onChangeChain={onChangeChain} />

				<TokenInput
					symbol="ZCHF"
					label="Amount"
					chain={chain?.name || WAGMI_CHAIN.name}
					value={amount.toString()}
					digit={18}
					onChange={onChangeAmount}
					max={maxAmount}
					reset={0n}
					limit={balance}
					limitDigit={18}
					limitLabel="Balance"
					error={errorAmount()}
				/>

				<AddressInputChain
					label="Recipient"
					placeholder="0x1a2b3c..."
					value={recipient}
					onChange={setRecipient}
					own={address}
					error={errorRecipient()}
					chain={recipientChain?.name}
					onChangeChain={setRecipientChainName}
					chains={destinationChains}
				/>

				<AddressInput
					label="Reference"
					placeholder="Invoice 123"
					value={reference}
					onChange={setReference}
					isTextLeft={true}
					reset=""
				/>

				{isMainnetChain ? (
					<TransferActionMainnet
						recipientChain={recipientChain}
						recipient={recipient as Address}
						ccipFee={ccipFee}
						addReference={refToggle}
						reference={reference}
						amount={amount}
						disabled={isDisabled}
						setLoaded={setLoaded}
					/>
				) : (
					<TransferActionSidechain
						recipientChain={recipientChain}
						addReference={refToggle}
						ccipFee={ccipFee}
						recipient={recipient as Address}
						reference={reference}
						amount={amount}
						disabled={isDisabled}
						setLoaded={setLoaded}
					/>
				)}
			</AppCard>

			<TransferDetailsCard
				senderAddress={address}
				recipientAddress={recipient as Address}
				chain={chain}
				recipientChain={recipientChain}
				ccipFee={ccipFee}
				lane={lane}
			/>
		</section>
	);
}

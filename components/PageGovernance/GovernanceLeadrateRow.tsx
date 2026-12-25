import { Address, erc20Abi, formatUnits, Hash, maxUint256, encodeAbiParameters } from "viem";
import TableRow from "../Table/TableRow";
import { formatCurrency, normalizeAddress, shortenAddress } from "../../utils/format";
import { useEffect, useState } from "react";
import { waitForTransactionReceipt, writeContract, readContract } from "wagmi/actions";
import { ACTIVE_SIDE_CHAIN_IDS, WAGMI_CONFIG } from "../../app.config";
import { ADDRESS, EquityABI, LeadrateSenderABI, SavingsABI } from "@frankencoin/zchf";
import { LeadrateModule, LeadrateProposedQuery } from "@frankencoin/api";
import AppButton from "@components/AppButton";
import { toast } from "react-toastify";
import { renderErrorTxToast, renderErrorTxToastDecode, TxToast } from "@components/TxToast";
import AppLink from "@components/AppLink";
import { ContractUrl, TxUrl } from "@utils";
import { mainnet } from "viem/chains";
import GuardSupportedChain from "@components/Guards/GuardSupportedChain";
import { useConnection } from "wagmi";
import { useDelegationHelpers } from "@hooks";

/** An open lead rate proposal of a savings module, flattened out of `LeadrateModule`. */
export type LeadrateProposedOpen = {
	details: LeadrateProposedQuery;
	currentRate: number;
	nextRate: number;
	nextChange: number;
	isProposal: boolean;
	isPending: boolean;
	isSynced: boolean;
};

export const toOpenProposal = (m: LeadrateModule): LeadrateProposedOpen => {
	const proposal = m.proposal as LeadrateProposedQuery;
	return {
		details: proposal,
		currentRate: m.rate.approvedRate,
		nextRate: proposal.nextRate,
		nextChange: proposal.nextChange,
		isProposal: m.isProposal,
		isPending: m.isPending,
		isSynced: m.isSynced,
	};
};

const MintModule = normalizeAddress(ADDRESS[mainnet.id].savingsV2);
const SaveModule = normalizeAddress(ADDRESS[mainnet.id].savingsReferral);

interface Props {
	headers: string[];
	tab: string;
	proposal: LeadrateProposedOpen;
}

export default function GovernanceLeadrateRow({ headers, tab, proposal }: Props) {
	const [isDenying, setDenying] = useState<boolean>(false);
	const [isApplying, setApplying] = useState<boolean>(false);
	const [isApproving, setApproving] = useState<boolean>(false);
	const [isSyncing, setSyncing] = useState<boolean>(false);
	const [isHidden, setHidden] = useState<boolean>(false);

	const [chainSelectors, setChainSelectors] = useState<bigint[]>([]);
	const [targets, setTargets] = useState<Address[]>([]);
	const [ccipFee, setCcipFee] = useState<bigint>(0n);

	const [userLinkBalance, setUserLinkBalance] = useState<bigint>(0n);
	const [userLinkAllowance, setUserLinkAllowance] = useState<bigint>(0n);

	const { address } = useConnection();
	const { helpers } = useDelegationHelpers(address);

	const chainId = mainnet.id;

	const vetoUntil = proposal.nextChange * 1000;
	const hoursUntil: number = (vetoUntil - Date.now()) / 1000 / 60 / 60;
	const stateStr: string = `${hoursUntil < 10 && hoursUntil > 0 ? Math.round(hoursUntil * 10) / 10 : Math.round(hoursUntil)} hours left`;

	const dateArr: string[] = new Date(proposal.details.created * 1000).toDateString().split(" ");
	const dateStr: string = `${dateArr[2]} ${dateArr[1]} ${dateArr[3]}`;

	const leadrateSenderAddress = ADDRESS[mainnet.id].ccipLeadrateSender;

	useEffect(() => {
		if (address == undefined) return;
		if (proposal.isProposal || proposal.isPending || proposal.isSynced) return;

		const _chainSelectors: bigint[] = [];
		const _targets: Address[] = [];

		// @dev: only active chains, a CCIP message to a retired chain has no lane and would revert
		for (const chainId of ACTIVE_SIDE_CHAIN_IDS) {
			_chainSelectors.push(BigInt(ADDRESS[chainId].chainSelector));
			_targets.push(ADDRESS[chainId].ccipBridgedSavings);
		}

		setChainSelectors(_chainSelectors);
		setTargets(_targets);

		const overwriteABI = [
			{
				name: "getCCIPFee",
				type: "function",
				stateMutability: "view",
				inputs: [
					{
						name: "chain",
						type: "uint64",
					},
					{
						name: "target",
						type: "address",
					},
					{
						name: "nativeToken",
						type: "bool",
					},
				],
				outputs: [
					{
						name: "",
						type: "uint256",
					},
				],
			},
		] as const;

		const fetcher = async () => {
			const _userLinkBalance = await readContract(WAGMI_CONFIG, {
				address: ADDRESS[chainId].linkToken,
				chainId: chainId,
				abi: erc20Abi,
				functionName: "balanceOf",
				args: [address],
			});
			setUserLinkBalance(_userLinkBalance);

			const _userLinkAllowance = await readContract(WAGMI_CONFIG, {
				address: ADDRESS[chainId].linkToken,
				chainId: chainId,
				abi: erc20Abi,
				functionName: "allowance",
				args: [address, leadrateSenderAddress],
			});
			setUserLinkAllowance(_userLinkAllowance);

			const promises = [];
			for (let i = 0; i < _chainSelectors.length; i++) {
				promises.push(
					readContract(WAGMI_CONFIG, {
						address: ADDRESS[chainId].ccipLeadrateSender,
						chainId: chainId,
						abi: overwriteABI,
						functionName: "getCCIPFee",
						args: [_chainSelectors[i], _targets[i], false],
					})
				);
			}

			const fee = (await Promise.allSettled(promises)).reduce((a, b) => {
				if (b.status == "fulfilled") {
					return a + b.value;
				}
				return a;
			}, 0n);

			setCcipFee(fee);
		};

		fetcher();
	}, [address, chainId, proposal, leadrateSenderAddress]);

	const handleOnDeny = async function (e: any) {
		e.preventDefault();
		if (address == undefined) return;

		try {
			setDenying(true);

			const writeHash = await writeContract(WAGMI_CONFIG, {
				address: proposal.details.module as Address,
				chainId: chainId,
				abi: SavingsABI,
				functionName: "proposeChange",
				args: [proposal.currentRate, helpers],
			});

			const toastContent = [
				{
					title: `Current: `,
					value: `${formatCurrency(proposal.currentRate / 10000)}%`,
				},
				{
					title: `Denying: `,
					value: `${formatCurrency(proposal.nextRate / 10000)}%`,
				},
				{
					title: "Transaction: ",
					hash: writeHash,
				},
			];

			await toast.promise(waitForTransactionReceipt(WAGMI_CONFIG, { hash: writeHash, confirmations: 1 }), {
				pending: {
					render: <TxToast title={`Denying new rate...`} rows={toastContent} />,
				},
				success: {
					render: <TxToast title="Successfully denied" rows={toastContent} />,
				},
			});

			setHidden(true);
		} catch (error) {
			toast.error(renderErrorTxToastDecode(error, EquityABI));
		} finally {
			setDenying(false);
		}
	};

	const handleOnApply = async function (e: any) {
		e.preventDefault();
		if (address == undefined) return;

		try {
			setApplying(true);

			const writeHash = await writeContract(WAGMI_CONFIG, {
				address: proposal.details.module as Address,
				chainId: chainId,
				abi: SavingsABI,
				functionName: "applyChange",
			});

			const toastContent = [
				{
					title: `From: `,
					value: `${formatCurrency(proposal.currentRate / 10000)}%`,
				},
				{
					title: `Applying to: `,
					value: `${formatCurrency(proposal.nextRate / 10000)}%`,
				},
				{
					title: "Transaction: ",
					hash: writeHash,
				},
			];

			await toast.promise(waitForTransactionReceipt(WAGMI_CONFIG, { hash: writeHash, confirmations: 1 }), {
				pending: {
					render: <TxToast title={`Applying new rate...`} rows={toastContent} />,
				},
				success: {
					render: <TxToast title="Successfully applied" rows={toastContent} />,
				},
			});

			if (proposal.isSynced) {
				setHidden(true);
			}
		} catch (error) {
			toast.error(renderErrorTxToast(error));
		} finally {
			setApplying(false);
		}
	};

	const handleOnSync = async function (e: any) {
		e.preventDefault();
		if (address == undefined) return;

		try {
			setSyncing(true);

			if (userLinkBalance < ccipFee) {
				toast.warn(
					<TxToast
						title={`Insufficient LINK in wallet`}
						rows={[
							{
								title: `Needed: `,
								value: `${formatCurrency(formatUnits(ccipFee, 18))} LINK`,
							},
						]}
					/>
				);
				return;
			}

			if (userLinkAllowance < ccipFee) {
				setApproving(true);

				const writeHash = await writeContract(WAGMI_CONFIG, {
					address: ADDRESS[chainId].linkToken,
					chainId: chainId,
					abi: erc20Abi,
					functionName: "approve",
					args: [leadrateSenderAddress, maxUint256],
				});

				const toastContent = [
					{
						title: "Amount:",
						value: "infinite",
					},
					{
						title: "Spender: ",
						value: shortenAddress(leadrateSenderAddress),
					},
					{
						title: "Transaction:",
						hash: writeHash,
					},
				];

				await toast.promise(waitForTransactionReceipt(WAGMI_CONFIG, { hash: writeHash, confirmations: 1 }), {
					pending: {
						render: <TxToast title={`Approving LINK`} rows={toastContent} />,
					},
					success: {
						render: <TxToast title={`Successfully Approved LINK`} rows={toastContent} />,
					},
				});
			}

			const overwriteABI = [
				{
					name: "pushLeadrate",
					type: "function",
					stateMutability: "nonpayable",
					inputs: [
						{
							name: "chains",
							type: "uint64[]",
						},
						{
							name: "targets",
							type: "bytes[]",
						},
					],
					outputs: [],
				},
			] as const;

			const targetsAsBytes = targets.map((target) => encodeAbiParameters([{ type: "address" }], [target]));

			// needs to be paid in LINK token
			const writeHash = await writeContract(WAGMI_CONFIG, {
				address: ADDRESS[chainId].ccipLeadrateSender,
				chainId: chainId,
				abi: overwriteABI,
				functionName: "pushLeadrate",
				args: [chainSelectors, targetsAsBytes],
			});

			const toastContent = [
				{
					title: `From: `,
					value: `${formatCurrency(proposal.currentRate / 10000)}%`,
				},
				{
					title: `Applying to: `,
					value: `${formatCurrency(proposal.nextRate / 10000)}%`,
				},
				{
					title: "Transaction: ",
					hash: writeHash,
				},
			];

			await toast.promise(waitForTransactionReceipt(WAGMI_CONFIG, { hash: writeHash, confirmations: 1 }), {
				pending: {
					render: <TxToast title={`Applying new rate...`} rows={toastContent} />,
				},
				success: {
					render: <TxToast title="Successfully applied" rows={toastContent} />,
				},
			});

			setHidden(true);
		} catch (error) {
			toast.error(renderErrorTxToast(error));
		} finally {
			setApproving(false);
			setSyncing(false);
		}
	};

	return (
		<>
			<TableRow
				headers={headers}
				tab={tab}
				rawHeader={true}
				actionCol={
					proposal.isPending ? (
						<GuardSupportedChain chain={mainnet}>
							<AppButton className="h-10" disabled={isHidden} isLoading={isDenying} onClick={(e) => handleOnDeny(e)}>
								Deny
							</AppButton>
						</GuardSupportedChain>
					) : proposal.isProposal && !proposal.isPending ? (
						<GuardSupportedChain chain={mainnet}>
							<AppButton className="h-10" disabled={isHidden} isLoading={isApplying} onClick={(e) => handleOnApply(e)}>
								Apply
							</AppButton>
						</GuardSupportedChain>
					) : !proposal.isProposal && !proposal.isPending && !proposal.isSynced ? (
						<GuardSupportedChain chain={mainnet}>
							<AppButton className="h-10" disabled={isHidden} isLoading={isSyncing} onClick={(e) => handleOnSync(e)}>
								Sync
							</AppButton>
						</GuardSupportedChain>
					) : (
						<></>
					)
				}
			>
				<div className="flex flex-col md:text-left max-md:text-right">
					<AppLink label={dateStr} href={TxUrl(proposal.details.txHash as Hash)} external={true} className="" />
				</div>

				<div className="flex flex-col">
					<AppLink
						label={shortenAddress(proposal.details.proposer as Address)}
						href={ContractUrl(proposal.details.proposer as Address)}
						external={true}
						className=""
					/>
				</div>

				<div className="flex flex-col">
					<AppLink
						label={normalizeAddress(proposal.details.module) === MintModule ? "Mint" : "Save"}
						href={ContractUrl(proposal.details.module as Address)}
						external={true}
						className=""
					/>
				</div>

				<div className={`flex flex-col font-semibold`}>{proposal.nextRate / 10_000} %</div>

				<div className={`flex flex-col`}>{hoursUntil > 0 ? stateStr : "Ready"}</div>
			</TableRow>
		</>
	);
}

import { useEffect, useState } from "react";
import { PositionQuery } from "@frankencoin/api";
import { erc20Abi, Address, formatUnits } from "viem";
import TokenInput from "@components/Input/TokenInput";
import AppApproveAction from "@components/AppApproveAction";
import GuardSupportedChain from "@components/Guards/GuardSupportedChain";
import { TxToast, renderErrorTxToast } from "@components/TxToast";
import { formatBigInt, formatCurrency, normalizeAddress, shortenAddress } from "@utils";
import { useConnection } from "wagmi";
import { useSelector } from "react-redux";
import { RootState } from "../../redux/redux.store";
import { readContract, waitForTransactionReceipt, writeContract } from "wagmi/actions";
import { WAGMI_CONFIG } from "../../app.config";
import { ADDRESS, MintingHubV1ABI, MintingHubV2ABI } from "@frankencoin/zchf";
import { toast } from "react-toastify";
import { track, useLiveBlockNumber } from "@hooks";
import { mainnet } from "viem/chains";

interface Props {
	position: PositionQuery;
	onChallengeSuccess: () => void;
}

export default function ChallengeAction({ position, onChallengeSuccess }: Props) {
	const [amount, setAmount] = useState(0n);
	const [isInit, setInit] = useState(false);
	const [isApproving, setApproving] = useState(false);
	const [isChallenging, setChallenging] = useState(false);
	const [userAllowance, setUserAllowance] = useState(0n);
	// @dev: undefined until fetched, so a balance that is still loading does not look like an empty wallet
	const [userBalance, setUserBalance] = useState<bigint>();

	const { data } = useLiveBlockNumber({ watch: true });
	const account = useConnection();
	const chainId = mainnet.id;
	const prices = useSelector((state: RootState) => state.prices.coingecko);
	const marketPriceChf = prices[normalizeAddress(position.collateral)]?.price?.chf;
	const challengesPositions = useSelector((state: RootState) => state.challenges.positions);

	// same ratio as the "Challenges" column in MonitoringRow, so this matches the list view
	const toCollateralUnits = (value: bigint | string): number => Number(formatUnits(BigInt(value), position.collateralDecimals));
	const challengesActive = (challengesPositions.map[normalizeAddress(position.position)] || []).filter((c) => c.status === "Active");
	const challengedCollateral = challengesActive.reduce((acc, c) => acc + toCollateralUnits(c.size) - toCollateralUnits(c.filledSize), 0);
	const collateralBalanceNumber = toCollateralUnits(position.collateralBalance);
	const challengedPct = collateralBalanceNumber > 0 ? (challengedCollateral / collateralBalanceNumber) * 100 : 0;

	// ---------------------------------------------------------------------------
	useEffect(() => {
		const acc: Address | undefined = account.address;
		if (acc === undefined) return;
		if (!position || !position.collateral) return;

		const fetchAsync = async function () {
			const _balanceColl = await readContract(WAGMI_CONFIG, {
				address: position.collateral,
				chainId,
				abi: erc20Abi,
				functionName: "balanceOf",
				args: [acc],
			});
			setUserBalance(_balanceColl);

			const _allowanceColl = await readContract(WAGMI_CONFIG, {
				address: position.collateral,
				chainId,
				abi: erc20Abi,
				functionName: "allowance",
				args: [acc, position.version === 1 ? ADDRESS[chainId].mintingHubV1 : ADDRESS[chainId].mintingHubV2],
			});
			setUserAllowance(_allowanceColl);
		};

		fetchAsync();
	}, [data, account.address, position, chainId]);

	useEffect(() => {
		if (isInit || position == undefined) return;
		setAmount(BigInt(position.collateralBalance));
		setInit(true);
	}, [isInit, position]);

	// ---------------------------------------------------------------------------
	const _collBal: bigint = BigInt(position.collateralBalance);
	const belowMinBalance: boolean = _collBal < BigInt(position.minimumCollateral);

	const walletBalance: bigint = userBalance ?? 0n;
	const maxAmount: bigint = walletBalance > _collBal ? _collBal : walletBalance;

	// @dev: derived on every render, so it also covers the prefilled amount and balances that arrive later
	let error = "";
	if (isInit) {
		if (userBalance !== undefined && amount > userBalance) {
			error = `Not enough ${position.collateralSymbol} in your wallet.`;
		} else if (amount > _collBal && !belowMinBalance) {
			error = "Amount cannot be larger than the underlying position";
		} else if (amount < BigInt(position.minimumCollateral) && !belowMinBalance) {
			error = "Amount must be at least the minimum";
		}
	}

	// ---------------------------------------------------------------------------
	const onChangeAmount = (value: string) => {
		let valueBigInt = BigInt(value);
		if (valueBigInt > _collBal && !belowMinBalance) {
			valueBigInt = _collBal;
		}
		setAmount(valueBigInt);
	};

	const handleApprove = async () => {
		try {
			setApproving(true);

			const approveWriteHash = await writeContract(WAGMI_CONFIG, {
				address: position.collateral as Address,
				chainId,
				abi: erc20Abi,
				functionName: "approve",
				args: [position.version === 1 ? ADDRESS[chainId].mintingHubV1 : ADDRESS[chainId].mintingHubV2, amount],
			});

			const toastContent = [
				{
					title: "Amount:",
					value: formatBigInt(amount, position.collateralDecimals) + " " + position.collateralSymbol,
				},
				{
					title: "Spender: ",
					value: shortenAddress(ADDRESS[chainId].mintingHubV1),
				},
				{
					title: "Transaction:",
					hash: approveWriteHash,
				},
			];

			await toast.promise(waitForTransactionReceipt(WAGMI_CONFIG, { hash: approveWriteHash, confirmations: 1 }), {
				pending: {
					render: <TxToast title={`Approving ${position.collateralSymbol}`} rows={toastContent} />,
				},
				success: {
					render: <TxToast title={`Successfully Approved ${position.collateralSymbol}`} rows={toastContent} />,
				},
			});

			track("collateral_approved", { collateral: position.collateralSymbol });
		} catch (error) {
			toast.error(renderErrorTxToast(error));
		} finally {
			setApproving(false);
		}
	};

	const handleChallenge = async () => {
		try {
			setChallenging(true);

			const challengeWriteHash = await writeContract(WAGMI_CONFIG, {
				address: position.version === 1 ? ADDRESS[chainId].mintingHubV1 : ADDRESS[chainId].mintingHubV2,
				chainId,
				abi: position.version === 1 ? MintingHubV1ABI : MintingHubV2ABI,
				functionName: "challenge",
				args: [position.position, amount, BigInt(position.price)],
			});

			const toastContent = [
				{
					title: "Size:",
					value: formatBigInt(amount, position.collateralDecimals) + " " + position.collateralSymbol,
				},
				{
					title: "Price: ",
					value: formatBigInt(BigInt(position.price), 36 - position.collateralDecimals) + " ZCHF",
				},
				{
					title: "Transaction:",
					hash: challengeWriteHash,
				},
			];

			await toast.promise(waitForTransactionReceipt(WAGMI_CONFIG, { hash: challengeWriteHash, confirmations: 1 }), {
				pending: {
					render: <TxToast title={`Launching a challenge`} rows={toastContent} />,
				},
				success: {
					render: <TxToast title={`Successfully Launched challenge`} rows={toastContent} />,
				},
			});

			track("position_challenged", {
				collateral: position.collateralSymbol,
				amount: formatBigInt(amount, position.collateralDecimals),
			});
			onChallengeSuccess();
		} catch (error) {
			toast.error(renderErrorTxToast(error));
		} finally {
			setChallenging(false);
		}
	};

	return (
		<div className="flex flex-col gap-4">
			<TokenInput
				symbol={position.collateralSymbol}
				min={BigInt(position.minimumCollateral)}
				max={maxAmount}
				balanceLabel="Your balance:"
				digit={position.collateralDecimals}
				value={amount.toString()}
				onChange={onChangeAmount}
				error={error}
				label="Amount"
				placeholder="Collateral Amount"
				limit={maxAmount}
				limitDigit={position.collateralDecimals}
				limitLabel="Maximum"
			/>

			<div className="flex flex-col gap-1.5 text-sm">
				<div className="flex justify-between items-center">
					<span className="text-text-secondary">Starting price</span>
					<span className="text-text-primary font-medium">
						{formatBigInt(BigInt(position.price), 36 - position.collateralDecimals)} ZCHF
					</span>
				</div>
				<div className="flex justify-between items-center">
					<span className="text-text-secondary">Potential reward (2%)</span>
					<span className="text-text-primary font-medium">
						{formatCurrency(formatUnits((BigInt(position.price) * amount * 2n) / 100n, 36), 2, 2)} ZCHF
					</span>
				</div>
				<div className="flex justify-between items-center">
					<span className="text-text-secondary">Collateral in position</span>
					<span className="text-text-primary font-medium">
						{formatBigInt(BigInt(position.collateralBalance), position.collateralDecimals)} {position.collateralSymbol}
					</span>
				</div>
				<div className="flex justify-between items-center">
					<span className="text-text-secondary">Minimum amount</span>
					<span className="text-text-primary font-medium">
						{formatBigInt(BigInt(position.minimumCollateral), position.collateralDecimals)} {position.collateralSymbol}
					</span>
				</div>
				<div className="flex justify-between items-center">
					<span className="text-text-secondary">Phase duration</span>
					<span className="text-text-primary font-medium">{Math.round(position.challengePeriod / 3600)} h</span>
				</div>
				{challengedPct > 0 && (
					<div className="flex justify-between items-center">
						<span className="text-text-secondary">Already challenged</span>
						<span className="text-red-400 font-medium">
							{formatCurrency(challengedPct, 1, 1)}% ({formatCurrency(challengedCollateral, 2, 2)} {position.collateralSymbol}
							)
						</span>
					</div>
				)}
			</div>

			<GuardSupportedChain chain={mainnet}>
				<AppApproveAction
					tokenSymbol={position.collateralSymbol}
					actionLabel="Challenge"
					needsApproval={userAllowance == 0n || amount > userAllowance}
					isApproving={isApproving}
					isActing={isChallenging}
					disabled={!!error || amount == 0n || userBalance === undefined}
					onApprove={() => handleApprove()}
					onAction={() => handleChallenge()}
				/>
			</GuardSupportedChain>
		</div>
	);
}

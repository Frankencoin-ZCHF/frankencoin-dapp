import AppCard from "@components/AppCard";
import AppLink from "@components/AppLink";
import AppDialog from "@components/AppDialog";
import AppToggle from "@components/AppToggle";
import TokenInputChain from "@components/Input/TokenInputChain";
import AddressInput from "@components/Input/AddressInput";
import { TabInput } from "@components/Input/TabInput";
import { SavingsChainAccount, track, useCalcData } from "@hooks";
import { ContractUrl, formatCurrency, shortenAddress } from "@utils";
import { Address, formatUnits, isAddress } from "viem";
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import SavingsActionSave from "./SavingsActionSave";
import SavingsActionWithdraw from "./SavingsActionWithdraw";
import SavingsActionInterest from "./SavingsActionInterest";
import SavingsActionSaveOnBehalf from "./SavingsActionSaveOnBehalf";
import SavingsActionInterestToFCS from "./SavingsActionInterestToFCS";
import { mainnet } from "viem/chains";

const TAB_DEPOSIT = "Deposit";
const TAB_WITHDRAW = "Withdraw";
const OFFER_TITLE = "Put your interest into Frankencoin Shares";
const POPUP_CLOSED_KEY = "savings_fcs_popup_closed";
const POPUP_MIN_INTEREST = 10n ** 18n; // 1 ZCHF
const PREVIEW_AMOUNT = 5000n * 10n ** 18n; // pre-filled while no wallet is connected, to show what it would earn

interface Props {
	savings: SavingsChainAccount;
	hasAccount: boolean; // false while no wallet is connected, balances are unknown then
	readOnly: boolean; // viewing someone else's savings, all actions disabled
	isLoading: boolean;
	onChangeChain: (chainName: string) => void;
	onSuccess: () => void;
	/** the amount in the input changed, e.g. to show projected earnings next to the card */
	onAmountChange?: (amount: bigint) => void;
}

export default function SavingsInteractionCard({
	savings,
	hasAccount,
	readOnly,
	isLoading,
	onChangeChain,
	onSuccess,
	onAmountChange,
}: Props) {
	const router = useRouter();
	const { chain, module, walletBalance, saved, netInterest, withdrawable, ratePPM } = savings;

	const [tab, setTab] = useState<string>(TAB_DEPOSIT);
	const [amount, setAmount] = useState(0n);
	const [isMax, setMax] = useState(false);
	const [onbehalfToggle, setOnbehalfToggle] = useState(false);
	const [onbehalfAddress, setOnbehalfAddress] = useState("");
	const [newReferrer, setNewReferrer] = useState<Address | undefined>(undefined);
	const [newReferralFeePPM, setNewReferralFeePPM] = useState(0n);

	// accrued interest can buy FCS, on mainnet only (that is where FCS lives)
	const isMainnet = chain.id == mainnet.id;
	const { data: calc } = useCalcData();
	const roe = calc?.current.roe12m ?? null;
	const offerFcs = hasAccount && !readOnly && isMainnet && netInterest > 0n;
	const offerText = (
		<>
			Your {formatCurrency(formatUnits(netInterest, 18))} ZCHF of accrued interest can buy FCS, the equity of the protocol
			{roe !== null && roe > 0 ? ` (${(roe * 100).toFixed(1)}% return on equity in the last 12 months)` : ""}. Your savings stay
			untouched. You confirm once in a wallet that can batch transactions, otherwise up to three times.{" "}
			<AppLink className="" label="About FCS" href="/equity" />
		</>
	);

	// The same offer as a popup: once per browser session, and only when the interest is worth a transaction.
	const [popupClosed, setPopupClosed] = useState(true);
	const [popupBusy, setPopupBusy] = useState(false);
	const [inlineBusy, setInlineBusy] = useState(false);
	useEffect(() => {
		try {
			setPopupClosed(sessionStorage.getItem(POPUP_CLOSED_KEY) == "1");
		} catch {
			setPopupClosed(false);
		}
	}, []);
	const popupOpen = popupBusy || (offerFcs && !isLoading && !popupClosed && netInterest >= POPUP_MIN_INTEREST);
	const closePopup = () => {
		setPopupClosed(true);
		try {
			sessionStorage.setItem(POPUP_CLOSED_KEY, "1");
		} catch {}
	};
	useEffect(() => {
		if (popupOpen) track("savings_fcs_popup_shown");
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [popupOpen]);

	const isWithdraw = tab == TAB_WITHDRAW;
	const withdrawAll = isWithdraw && amount > 0n && (isMax || amount == withdrawable);

	const queryReferrer = router.query.referrer as string | undefined;
	const queryReferralFeePPM = router.query.referralFeePPM as string | undefined;

	useEffect(() => {
		if (queryReferrer && isAddress(queryReferrer)) setNewReferrer(queryReferrer);
		if (queryReferralFeePPM && /^\d+$/.test(queryReferralFeePPM) && BigInt(queryReferralFeePPM) > 0n) {
			setNewReferralFeePPM(BigInt(queryReferralFeePPM));
		}
	}, [queryReferrer, queryReferralFeePPM]);

	useEffect(() => {
		setAmount(!hasAccount && tab == TAB_DEPOSIT ? PREVIEW_AMOUNT : 0n);
		setMax(false);
	}, [tab, chain.id, hasAccount]);

	useEffect(() => {
		onAmountChange?.(isWithdraw ? 0n : amount);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [amount, isWithdraw]);

	// keep "max" in sync with the growing interest, the transaction itself uses adjust(0) anyway
	useEffect(() => {
		if (isMax && isWithdraw) setAmount(withdrawable);
	}, [isMax, isWithdraw, withdrawable]);

	// ---------------------------------------------------------------------------

	const onChangeAmount = (value: string) => {
		setMax(false);
		setAmount(value == "" ? 0n : BigInt(value));
	};

	const onActionSuccess = () => {
		setAmount(0n);
		setMax(false);
		onSuccess();
	};

	const onbehalfError = onbehalfAddress == "" || isAddress(onbehalfAddress) ? "" : "Address is not valid.";

	const amountError = (): string => {
		if (isLoading || !hasAccount) return "";
		if (isWithdraw) {
			if (amount > withdrawable)
				return `You can withdraw at most ${formatCurrency(formatUnits(withdrawable, 18))} ZCHF on ${chain.name}.`;
		} else {
			if (amount > walletBalance) return "Not enough ZCHF in your wallet.";
			if (ratePPM == 0n && amount > 0n) return `The savings module on ${chain.name} is currently disabled.`;
		}
		return "";
	};
	const error = amountError();
	const disabled = readOnly || isLoading || amount == 0n || error != "";
	const reinvest = !isWithdraw && !onbehalfToggle && amount == 0n && netInterest > 0n;

	return (
		<AppCard>
			<TabInput tabs={[TAB_DEPOSIT, TAB_WITHDRAW]} tab={tab} setTab={setTab} />

			<TokenInputChain
				label={isWithdraw ? "You withdraw" : hasAccount ? "You deposit" : "If you deposit"}
				chain={chain.name}
				symbol="ZCHF"
				tokenLogo="ZCHF"
				placeholder="ZCHF Amount"
				value={amount.toString()}
				onChange={onChangeAmount}
				onMax={() => setMax(isWithdraw)}
				max={!hasAccount ? undefined : isWithdraw ? withdrawable : walletBalance}
				limit={isWithdraw ? withdrawable : walletBalance}
				limitDigit={18}
				limitLabel={!hasAccount ? undefined : isWithdraw ? "Saved" : "Wallet"}
				onChangeChain={onChangeChain}
				error={error}
			/>

			{!isWithdraw ? (
				<div className="">
					{onbehalfToggle ? (
						<AddressInput
							label="To address"
							placeholder="0x1a2b3c..."
							error={onbehalfError}
							value={onbehalfAddress}
							onChange={setOnbehalfAddress}
						/>
					) : null}
					<AppToggle label="Save on behalf of another address" enabled={onbehalfToggle} onChange={setOnbehalfToggle} />
				</div>
			) : null}

			<div className="mx-auto my-4 w-full flex-col flex gap-4">
				{isWithdraw ? (
					<>
						<SavingsActionWithdraw
							savingsModule={module}
							amount={amount}
							withdrawAll={withdrawAll}
							disabled={disabled}
							onSuccess={onActionSuccess}
						/>
						{netInterest > 0n ? (
							<SavingsActionInterest
								savingsModule={module}
								saved={saved}
								interest={netInterest}
								disabled={readOnly || isLoading}
								onSuccess={onActionSuccess}
							/>
						) : null}
					</>
				) : onbehalfToggle ? (
					<SavingsActionSaveOnBehalf
						savingsModule={module}
						amount={amount}
						onBehalf={onbehalfAddress as Address}
						disabled={disabled || onbehalfError != "" || onbehalfAddress == ""}
						onSuccess={onActionSuccess}
					/>
				) : (
					<SavingsActionSave
						savingsModule={module}
						amount={amount}
						interest={netInterest}
						newReferrer={newReferrer}
						newReferralFeePPM={newReferralFeePPM}
						disabled={reinvest ? readOnly || isLoading : disabled}
						onSuccess={onActionSuccess}
					/>
				)}
				{!isWithdraw && !onbehalfToggle && amount > 0n && netInterest > 0n ? (
					<div className="-mt-2 text-sm text-text-secondary text-center">Also reinvests accrued interest</div>
				) : null}
			</div>

			{offerFcs || inlineBusy ? (
				<div className="flex flex-col gap-3 rounded-xl bg-card-content-primary p-4">
					<div>
						<div className="font-bold text-text-primary">{OFFER_TITLE}</div>
						{offerFcs ? <div className="text-sm text-text-secondary">{offerText}</div> : null}
					</div>
					{/* stays mounted while the flow runs: the first step pays the interest out, so the offer itself disappears */}
					<SavingsActionInterestToFCS
						savingsModule={module}
						saved={saved}
						interest={netInterest}
						disabled={isLoading}
						onBusy={(busy) => {
							setInlineBusy(busy);
							if (!busy) onSuccess();
						}}
					/>
				</div>
			) : null}

			<AppDialog title={OFFER_TITLE} isOpen={popupOpen} onClose={closePopup} preventClose={popupBusy}>
				<div className="text-text-secondary">{offerText}</div>
				<SavingsActionInterestToFCS
					savingsModule={module}
					saved={saved}
					interest={netInterest}
					disabled={isLoading}
					onBusy={(busy) => {
						setPopupBusy(busy);
						if (!busy) onSuccess(); // refresh after any outcome, the first step may have paid the interest out
					}}
					onSuccess={closePopup}
				/>
				<button
					type="button"
					disabled={popupBusy}
					onClick={closePopup}
					className="text-sm font-semibold text-text-secondary hover:text-text-primary disabled:opacity-50"
				>
					Not now
				</button>
			</AppDialog>

			{!isWithdraw && !onbehalfToggle && !reinvest && newReferrer ? (
				<div className="text-text-secondary text-sm mt-4">
					<span className="font-semibold">Notice: </span>
					You are about to set the referrer{" "}
					<AppLink className="" label={shortenAddress(newReferrer)} href={ContractUrl(newReferrer, chain)} external={true} /> who
					will receive <span className="font-semibold">{Number(newReferralFeePPM) / 10_000}%</span> of your earned interest on{" "}
					{chain.name}.
				</div>
			) : null}
		</AppCard>
	);
}

import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { Address, isAddress, zeroAddress } from "viem";
import { ChainId } from "@frankencoin/zchf";
import AppButton from "@components/AppButton";
import AppCard from "@components/AppCard";
import AppTitle from "@components/AppTitle";
import AppLink from "@components/AppLink";
import AmplifierSummary from "@components/PageAmplifier/AmplifierSummary";
import AmplifierPoolChart from "@components/PageAmplifier/AmplifierPoolChart";
import AmplifierPositionsTable from "@components/PageAmplifier/AmplifierPositionsTable";
import { AmplifierPositionAction } from "@components/PageAmplifier/AmplifierPositionRow";
import AmplifierPositionAddDialog from "@components/PageAmplifier/AmplifierPositionAddDialog";
import AmplifierPositionRemoveDialog from "@components/PageAmplifier/AmplifierPositionRemoveDialog";
import AmplifierPositionCollectDialog from "@components/PageAmplifier/AmplifierPositionCollectDialog";
import AmplifierPositionCreateDialog from "@components/PageAmplifier/AmplifierPositionCreateDialog";
import AmplifierOverviewTable from "@components/PageAmplifier/AmplifierOverviewTable";
import DexLiquidityChart from "@components/PageAmplifier/DexLiquidityChart";
import Notice from "@components/Notice";
import EmptyState from "@components/EmptyState";
import AppSelect from "@components/AppSelect";
import {
	AmplifiedPositionInfo,
	AmplifierApproval,
	useAmplifier,
	useAmplifierApproval,
	useAmplifiedPositions,
	useChfUsdRate,
	useContractUrl,
} from "@hooks";
import { getPriceView } from "../../hooks/useAmplifier";
import { isDateExpired, shortenAddress } from "@utils";
import { AMPLIFIER_PRICE_BASE_KEY, getAmplifierChain, resolveAmplifierChainId, uniswapChainSlug } from "../../utils/amplifierConstants";

interface DetailsProps {
	amplifier: Address;
	chainId: ChainId;
	overwrite?: Address;
}

function usePriceBase() {
	// base currency of the displayed numbers: CHF (prices as ZCHF per USD, the default)
	// or USD (prices as USD per ZCHF), remembered across visits
	const [priceBase, setPriceBase] = useState("CHF");
	useEffect(() => {
		if (localStorage.getItem(AMPLIFIER_PRICE_BASE_KEY) === "USD") setPriceBase("USD");
	}, []);
	const changePriceBase = (base: string) => {
		setPriceBase(base);
		localStorage.setItem(AMPLIFIER_PRICE_BASE_KEY, base);
	};
	const priceBaseSelect = (
		<AppSelect
			className="w-40"
			options={[
				{ value: "CHF", label: "Base CHF" },
				{ value: "USD", label: "Base USD" },
			]}
			value={priceBase}
			onChange={changePriceBase}
		/>
	);

	return { priceBase, priceBaseSelect };
}

// only to be rendered for approved amplifiers, as it reads from and transacts with the contract
function AmplifierDetails({ amplifier, chainId, overwrite }: DetailsProps) {
	const chain = getAmplifierChain(chainId);

	const stats = useAmplifier(amplifier, chainId);
	const forex = useChfUsdRate();

	const { priceBase, priceBaseSelect } = usePriceBase();
	const priceView = getPriceView(stats, priceBase === "USD", forex.usdPerChf);

	// positions created in this session, remembered across navigation because
	// the Aktionariat API only picks up new contracts with a delay
	const storageKey = `amplifier-created-${chainId}-${amplifier.toLowerCase()}`;
	const [createdPositions, setCreatedPositions] = useState<Address[]>([]);
	useEffect(() => {
		try {
			setCreatedPositions(JSON.parse(sessionStorage.getItem(storageKey) ?? "[]"));
		} catch {}
	}, [storageKey]);

	const { positions, isLoading, apiError } = useAmplifiedPositions(amplifier, chainId, createdPositions, overwrite);
	const amplifierUrl = useContractUrl(amplifier, chain);
	const usdUrl = useContractUrl(stats.usd ?? zeroAddress, chain);
	const poolUrl = `https://app.uniswap.org/explore/pools/${uniswapChainSlug(chainId)}/${stats.pool}`;

	const [dialog, setDialog] = useState<{ action: AmplifierPositionAction; position: AmplifiedPositionInfo } | null>(null);
	const [showCreate, setShowCreate] = useState(false);

	// keep an open dialog fed with the position's per-block refreshed state
	const dialogPosition = dialog
		? positions.find((p) => p.address.toLowerCase() === dialog.position.address.toLowerCase()) ?? dialog.position
		: undefined;

	const expired = stats.expiration > 0n && isDateExpired(stats.expiration);

	if (stats.invalid) {
		return (
			<AmplifierNotice title="Not an Amplifier">
				The contract <AppLink className="" label={shortenAddress(amplifier)} href={amplifierUrl} external={true} /> does not seem to
				be a UniswapAmplifier on {chain.name}.
			</AmplifierNotice>
		);
	}

	return (
		<>
			<Head>
				<title>Frankencoin - Amplifier</title>
			</Head>

			{/* Section Amplifier Overview */}
			<AppTitle title="Uniswap Amplifier" actions={priceBaseSelect}>
				<div className="text-text-secondary">
					The <AppLink className="" label="amplifier" href={amplifierUrl} external={true} /> lets you provide liquidity to the{" "}
					<AppLink
						className=""
						label={`${stats.zchfSymbol} / ${stats.usdSymbol || "..."} Uniswap pool`}
						href={poolUrl}
						external={true}
					/>{" "}
					while only supplying{" "}
					<AppLink className="" label={stats.usdSymbol || "the paired token"} href={usdUrl} external={true} /> — the{" "}
					{stats.zchfSymbol} side is borrowed from the Frankencoin protocol, cutting the capital costs of liquidity provisioning
					in half.
				</div>
			</AppTitle>

			<AmplifierSummary stats={stats} priceView={priceView} />

			<div className="mt-4">
				<AmplifierPoolChart stats={stats} priceView={priceView} positions={positions} overwrite={overwrite} />
			</div>

			{/* Section Positions */}
			<AppTitle
				title="Amplified Positions"
				actions={
					<AppButton className="h-10 px-4" width="w-auto" disabled={expired} onClick={() => setShowCreate(true)}>
						Create Position
					</AppButton>
				}
			>
				<div className="text-text-secondary">All positions created through this amplifier. Yours (if any) are listed first.</div>
			</AppTitle>

			{expired && (
				<Notice tone="warning" className="mt-4">
					This amplifier has expired. Anyone can now close remaining positions and collect their liquidity at the owners&apos;
					expense, so you should withdraw yours now.
				</Notice>
			)}

			<div className="mt-4">
				<AmplifierPositionsTable
					stats={stats}
					priceView={priceView}
					positions={positions}
					isLoading={isLoading}
					apiError={apiError}
					overwrite={overwrite}
					created={createdPositions}
					onAction={(action, position) => setDialog({ action, position })}
				/>
			</div>

			{/* Dialogs for state changes */}
			{dialog && dialogPosition && dialog.action === "add" && (
				<AmplifierPositionAddDialog stats={stats} priceView={priceView} position={dialogPosition} onClose={() => setDialog(null)} />
			)}
			{dialog && dialogPosition && dialog.action === "remove" && (
				<AmplifierPositionRemoveDialog stats={stats} position={dialogPosition} onClose={() => setDialog(null)} />
			)}
			{dialog && dialogPosition && dialog.action === "collect" && (
				<AmplifierPositionCollectDialog stats={stats} position={dialogPosition} onClose={() => setDialog(null)} />
			)}
			{showCreate && (
				<AmplifierPositionCreateDialog
					stats={stats}
					priceView={priceView}
					onClose={() => setShowCreate(false)}
					onCreated={(position) => {
						sessionStorage.setItem(storageKey, JSON.stringify([...createdPositions, position]));
						setCreatedPositions((current) => [...current, position]);
					}}
				/>
			)}
		</>
	);
}

// page frame shown if no individual amplifier is displayed
function AmplifierOverview({ children }: { children: React.ReactNode }) {
	return (
		<>
			<Head>
				<title>Frankencoin - Amplifier</title>
			</Head>
			<AppTitle title="Uniswap Amplifiers">
				<div className="text-text-secondary">
					Amplifiers let you provide liquidity to a ZCHF Uniswap pool while only supplying the paired dollar token — the ZCHF side
					is borrowed from the Frankencoin protocol, cutting the capital costs of liquidity provisioning in half. Open an
					amplifier to see its positions and to create your own.
				</div>
			</AppTitle>
			<div className="mt-4">{children}</div>
		</>
	);
}

// liquidity of ZCHF on the decentralized exchanges, shown below the overview table
function DexLiquiditySection() {
	const forex = useChfUsdRate();
	const { priceBase, priceBaseSelect } = usePriceBase();

	return (
		<>
			<AppTitle title="DEX Liquidity" actions={priceBaseSelect}>
				<div className="text-text-secondary">
					The liquidity for trading ZCHF against dollar tokens on decentralized exchanges, by the price at which it is available.
					The area of each color is the capital the exchange holds for trades in that price range: dollars that buy ZCHF where
					ZCHF is cheaper than now, and ZCHF that is sold where it is more expensive. The vertical lines mark the price at which
					each pool trades now. The legend states the total capital in the pools.
				</div>
			</AppTitle>
			<div className="mt-4">
				<DexLiquidityChart inverted={priceBase === "USD"} usdPerChf={forex.usdPerChf} />
			</div>
		</>
	);
}

// shown instead of the table if there is no approved amplifier to display
function AmplifierNotice({ title, children }: { title: string; children: React.ReactNode }) {
	return (
		<AmplifierOverview>
			<AppCard>
				<EmptyState
					title={title}
					hint={children}
					action={
						<AppButton className="h-10 px-4 mx-auto" width="w-auto" to="/amplifier">
							Show Amplifiers
						</AppButton>
					}
				/>
			</AppCard>
		</AmplifierOverview>
	);
}

// shown while the address is not confirmed to be an amplifier
function AmplifierGate({ amplifier, chainId, approval }: { amplifier: Address; chainId: ChainId; approval: AmplifierApproval }) {
	const chain = getAmplifierChain(chainId);
	const url = useContractUrl(amplifier, chain);
	const link = <AppLink className="" label={shortenAddress(amplifier)} href={url} external={true} />;

	return (
		<AmplifierNotice title={approval === "rejected" ? "Not an Approved Amplifier" : "Uniswap Amplifier"}>
			{approval === "loading" && <>Verifying the contract {link} ...</>}
			{approval === "error" && (
				<>
					Could not verify the contract {link} on {chain.name}. Please try again later.
				</>
			)}
			{approval === "rejected" && (
				<>
					The contract {link} is not an approved Frankencoin minter on {chain.name} and therefore cannot be displayed.
				</>
			)}
		</AmplifierNotice>
	);
}

export default function AmplifierPage() {
	const router = useRouter();
	const param = router.query.contract as string;
	const amplifier: Address | undefined = param && isAddress(param) ? param : undefined;
	const paramAddr = router.query.address as string;
	const overwrite: Address | undefined = paramAddr && isAddress(paramAddr) ? paramAddr : undefined;
	const chainId = resolveAmplifierChainId(router.query.chain as string, amplifier);
	const approval = useAmplifierApproval(amplifier, chainId);

	if (!router.isReady) return null;
	// the overview is only shown if no contract was asked for, not as a fallback for a broken address
	if (router.query.contract === undefined) {
		return (
			<AmplifierOverview>
				<AmplifierOverviewTable />
				<DexLiquiditySection />
			</AmplifierOverview>
		);
	}
	if (!amplifier) {
		return <AmplifierNotice title="Invalid Address">The provided contract address is not a valid address.</AmplifierNotice>;
	}
	if (approval !== "approved") return <AmplifierGate amplifier={amplifier} chainId={chainId} approval={approval} />;

	// keyed so that no state is carried over from one amplifier to another
	return <AmplifierDetails key={`${chainId}-${amplifier}`} amplifier={amplifier} chainId={chainId} overwrite={overwrite} />;
}

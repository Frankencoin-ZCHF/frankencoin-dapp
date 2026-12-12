import Head from "next/head";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";
import { Address, isAddress, zeroAddress } from "viem";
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
import AppSelect from "@components/AppSelect";
import { AmplifiedPositionInfo, useAmplifier, useAmplifiedPositions, useChfUsdRate, useContractUrl } from "@hooks";
import { getPriceView } from "../../hooks/useAmplifier";
import { isDateExpired, shortenAddress } from "@utils";
import { getAmplifierChain, isTestAmplifier, resolveAmplifierChainId, uniswapChainSlug } from "../../utils/amplifierConstants";

export default function AmplifierPage() {
	const router = useRouter();
	const param = router.query.contract as string;
	const amplifier: Address | undefined = param && isAddress(param) ? param : undefined;
	const paramAddr = router.query.address as string;
	const overwrite: Address | undefined = paramAddr && isAddress(paramAddr) ? paramAddr : undefined;
	const chainId = resolveAmplifierChainId(router.query.chain as string, amplifier);
	const chain = getAmplifierChain(chainId);

	const stats = useAmplifier(amplifier, chainId);
	const forex = useChfUsdRate();

	// base currency of the displayed numbers: CHF (prices as ZCHF per USD, the default)
	// or USD (prices as USD per ZCHF), remembered across visits
	const [priceBase, setPriceBase] = useState("CHF");
	useEffect(() => {
		if (localStorage.getItem("amplifier-price-base") === "USD") setPriceBase("USD");
	}, []);
	const priceView = getPriceView(stats, priceBase === "USD", forex.usdPerChf);
	const changePriceBase = (base: string) => {
		setPriceBase(base);
		localStorage.setItem("amplifier-price-base", base);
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

	// positions created in this session, remembered across navigation because
	// the Aktionariat API only picks up new contracts with a delay
	const storageKey = amplifier ? `amplifier-created-${chainId}-${amplifier.toLowerCase()}` : undefined;
	const [createdPositions, setCreatedPositions] = useState<Address[]>([]);
	useEffect(() => {
		if (!storageKey) return;
		try {
			setCreatedPositions(JSON.parse(sessionStorage.getItem(storageKey) ?? "[]"));
		} catch {}
	}, [storageKey]);

	const { positions, isLoading, apiError } = useAmplifiedPositions(amplifier, chainId, createdPositions, overwrite);
	const amplifierUrl = useContractUrl(amplifier ?? zeroAddress, chain);
	const usdUrl = useContractUrl(stats.usd ?? zeroAddress, chain);
	const poolUrl = `https://app.uniswap.org/explore/pools/${uniswapChainSlug(chainId)}/${stats.pool}`;

	const [dialog, setDialog] = useState<{ action: AmplifierPositionAction; position: AmplifiedPositionInfo } | null>(null);
	const [showCreate, setShowCreate] = useState(false);

	// keep an open dialog fed with the position's per-block refreshed state
	const dialogPosition = dialog
		? positions.find((p) => p.address.toLowerCase() === dialog.position.address.toLowerCase()) ?? dialog.position
		: undefined;

	const expired = stats.expiration > 0n && isDateExpired(stats.expiration);

	if (router.isReady && !amplifier) {
		return (
			<>
				<Head>
					<title>Frankencoin - Amplifier</title>
				</Head>
				<AppTitle title="Uniswap Amplifiers">
					<div className="text-text-secondary">
						Amplifiers let you provide liquidity to a ZCHF Uniswap pool while only supplying the paired dollar token — the ZCHF
						side is borrowed from the Frankencoin protocol, cutting the capital costs of liquidity provisioning in half. Open an
						amplifier to see its positions and to create your own.
					</div>
				</AppTitle>
				<div className="mt-4">
					<AmplifierOverviewTable />
				</div>

				{/* Section DEX Liquidity */}
				<AppTitle title="DEX Liquidity" actions={priceBaseSelect}>
					<div className="text-text-secondary">
						The liquidity for trading ZCHF against dollar tokens on decentralized exchanges, by the price at which it is
						available. The area of each color is the capital the exchange holds for trades in that price range: dollars that buy
						ZCHF where ZCHF is cheaper than now, and ZCHF that is sold where it is more expensive. The vertical lines mark the
						price at which each pool trades now. The legend states the total capital in the pools.
					</div>
				</AppTitle>
				<div className="mt-4">
					<DexLiquidityChart inverted={priceBase === "USD"} usdPerChf={forex.usdPerChf} />
				</div>
			</>
		);
	}

	if (amplifier && stats.invalid) {
		return (
			<AppCard>
				<div className="text-lg font-bold text-center mt-4">Uniswap Amplifier</div>
				<div>
					The contract <AppLink className="" label={shortenAddress(amplifier)} href={amplifierUrl} external={true} /> does not
					seem to be a UniswapAmplifier on {chain.name}.
				</div>
			</AppCard>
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

			{isTestAmplifier(amplifier) && (
				<div className="mt-4 rounded-lg bg-card-content-primary p-4 text-text-secondary">
					This is the test amplifier. It does not actually mint {stats.zchfSymbol}, but still uses real ZCHF supplied by volunteer
					that must be returned by closing all positions before the amplifier expires.
				</div>
			)}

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
				<div className="mt-4 text-text-warning">
					This amplifier has expired. Anyone can now close remaining positions and collect their liquidity at the owners&apos;
					expense, so you should withdraw yours now.
				</div>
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
						if (storageKey) {
							sessionStorage.setItem(storageKey, JSON.stringify([...createdPositions, position]));
						}
						setCreatedPositions((current) => [...current, position]);
					}}
				/>
			)}
		</>
	);
}

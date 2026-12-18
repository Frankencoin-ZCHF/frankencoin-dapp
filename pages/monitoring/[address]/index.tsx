import Head from "next/head";
import { useRouter } from "next/router";
import AppCard from "@components/AppCard";
import AppLink from "@components/AppLink";
import AppTitle from "@components/AppTitle";
import MintingUpdatesTable from "@components/PageMonitoring/MintingUpdatesTable";
import PositionFamilyTable from "@components/PageMonitoring/PositionFamilyTable";
import AuctionCard from "@components/PageMonitoring/AuctionCard";
import ForceSellAuctionCard from "@components/PageMonitoring/ForceSellAuctionCard";
import StatRow from "@components/PageMonitoring/StatRow";
import { formatCurrency, formatDateTime, normalizeAddress, shortenAddress, DISCUSSIONS, isForceSellable } from "@utils";
import { Address, formatUnits, zeroAddress } from "viem";
import { useContractUrl, usePositionLive } from "@hooks";
import { challengeId, useMintingUpdates, usePositionIndex, usePrices } from "@data";
import { useChallengesByPosition } from "../../../data/auction";
import { WAGMI_CONFIG } from "../../../app.config";
import { useEffect, useState } from "react";
import { readContract } from "wagmi/actions";
import { ADDRESS, FrankencoinABI } from "@frankencoin/zchf";
import { mainnet } from "viem/chains";

export default function PositionDetail() {
	const [reserve, setReserve] = useState<bigint>(0n);

	const router = useRouter();
	const address = router.query.address as Address;
	const chainId = mainnet.id;

	const { byAddress } = usePositionIndex();
	const challengesPositions = useChallengesByPosition();
	const prices = usePrices();

	const indexedPosition = address ? byAddress[normalizeAddress(address)] : undefined;
	const { position } = usePositionLive(indexedPosition);
	const challengesActive = (challengesPositions[normalizeAddress(address)] || []).filter((c) => c.status === "Active");
	const isForceSellAuction = position ? isForceSellable(position) : false;
	const auctionsCount = challengesActive.length + (isForceSellAuction ? 1 : 0);

	const positionExplorerUrl = useContractUrl(String(address));
	const myPosLink = `/mypositions?address=${position?.owner || zeroAddress}`;

	const zchf = position ? ADDRESS[mainnet.id].frankencoin : undefined;
	const minted = position?.minted;
	const reserveContribution = position?.reserveContribution;
	const version = position?.version;
	const positionAddress = position?.position;

	// follows the live minted amount
	useEffect(() => {
		if (!zchf || minted === undefined || reserveContribution === undefined) return;

		const fetchAsync = async () => {
			const reserveData = await readContract(WAGMI_CONFIG, {
				address: zchf,
				chainId,
				abi: FrankencoinABI,
				functionName: "calculateAssignedReserve",
				args: [BigInt(minted), reserveContribution],
			});
			setReserve(reserveData);
		};

		fetchAsync();
	}, [zchf, minted, reserveContribution, chainId]);

	// history of the position
	const { updates: mintingUpdates } = useMintingUpdates(
		{ position: indexedPosition?.position, chainId: indexedPosition?.chainId },
		!!indexedPosition
	);

	if (!position) return null;

	const isSubjectToCooldown = () => {
		const now = BigInt(Math.floor(Date.now() / 1000));
		return now < position.cooldown && position.cooldown < 32508005122n;
	};

	const priceDigit = 36 - position.collateralDecimals;
	const marketPriceChf = prices[normalizeAddress(position.collateral)]?.price?.chf;

	// the contract getter ignores closed/denied, so zero it here; `denied` covers the indexer lagging before the live read
	const availableForMinting =
		position.closed || position.denied
			? 0n
			: BigInt(
					(position.version === 2 ? position.availableForMinting : position.availableForPosition) ?? position.availableForPosition
			  );

	const originalInfo =
		!position.isOriginal && position.original
			? { label: shortenAddress(position.original), href: `/monitoring/${position.original}` }
			: null;

	const statusBadge = () => {
		if (position.closed) return { label: "Closed", cls: "bg-red-500/20 text-red-400" };
		if (isSubjectToCooldown()) return { label: "Cooldown", cls: "bg-amber-500/20 text-amber-400" };
		return { label: "Active", cls: "bg-green-500/20 text-green-400" };
	};
	const status = statusBadge();

	return (
		<>
			<Head>
				<title>Frankencoin - Position Details</title>
			</Head>

			<div className="flex flex-col gap-4">
				{/* Header */}
				<AppTitle
					title={`${position.collateralName} (${position.collateralSymbol})`}
					subtitle={`Position details of ${position.position}.`}
					badges={[
						{ label: status.label, className: status.cls },
						{ label: `V${position.version}`, className: "bg-blue-500/20 text-blue-400" },
						...(position.isClone ? [{ label: "Clone", className: "bg-purple-500/20 text-purple-400" }] : []),
					]}
					actions={
						<div className="flex flex-wrap items-center gap-4 text-sm">
							<AppLink label={`Owner`} href={myPosLink} external={false} />
							{originalInfo && <AppLink label={`Original`} href={originalInfo.href} external={false} />}
							<AppLink
								label={`Discussion`}
								href={DISCUSSIONS[normalizeAddress(position.collateral)] ?? DISCUSSIONS["default"]}
								external={true}
							/>
							<AppLink label="Contract" href={positionExplorerUrl} external={true} />
						</div>
					}
				/>

				{/* Detail cards – 2-col desktop, 1-col mobile */}
				<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
					<AppCard>
						<div className="gap-2">
							<div className="text-base font-bold mb-1">Usage</div>
							<StatRow label="Minted">{formatCurrency(formatUnits(BigInt(position.minted), 18))} ZCHF</StatRow>
							<StatRow label="Retained Reserve">{formatCurrency(formatUnits(reserve, 18))} ZCHF</StatRow>
							<StatRow label="Available for Minting">{formatCurrency(formatUnits(availableForMinting, 18))} ZCHF</StatRow>
							<StatRow label="Limit">{formatCurrency(formatUnits(BigInt(position.limitForClones), 18))} ZCHF</StatRow>
						</div>
					</AppCard>

					<AppCard>
						<div className="gap-2">
							<div className="text-base font-bold mb-1">Collateral</div>
							<StatRow label="Balance">
								{formatCurrency(formatUnits(BigInt(position.collateralBalance), position.collateralDecimals))}{" "}
								{position.collateralSymbol}
							</StatRow>
							<StatRow label="Min. Collateral">
								{formatCurrency(formatUnits(BigInt(position.minimumCollateral), position.collateralDecimals))}{" "}
								{position.collateralSymbol}
							</StatRow>
							<StatRow label="Liquidation Price">
								{formatCurrency(formatUnits(BigInt(position.price), priceDigit))} ZCHF
							</StatRow>
							<StatRow label="Market Price">{marketPriceChf ? `${formatCurrency(marketPriceChf)} ZCHF` : "—"}</StatRow>
						</div>
					</AppCard>

					<AppCard>
						<div className="gap-2">
							<div className="text-base font-bold mb-1">Interest</div>
							<StatRow label="Base Interest">
								{formatCurrency((position.annualInterestPPM - (position.riskPremiumPPM ?? 0)) / 10000, 2, 2)}%
							</StatRow>
							<StatRow label="Reserve Requirement">{formatCurrency(position.reserveContribution / 10000, 2, 2)}%</StatRow>
							<StatRow label="Risk Premium">{formatCurrency((position.riskPremiumPPM ?? 0) / 10000, 2, 2)}%</StatRow>
							<StatRow label="Effective Interest">
								{formatCurrency((position.annualInterestPPM * 100) / (1000000 - position.reserveContribution), 2, 2)}%
							</StatRow>
						</div>
					</AppCard>

					<AppCard>
						<div className="gap-2">
							<div className="text-base font-bold mb-1">Lifecycle</div>
							<StatRow label="Start">{formatDateTime(position.isOriginal ? position.start : position.created)}</StatRow>
							<StatRow label="Maturity">
								<span className={position.closed ? "text-red-400" : ""}>
									{position.closed ? "Closed" : formatDateTime(position.expiration)}
								</span>
							</StatRow>
							{isSubjectToCooldown() && (
								<StatRow label="Cooldown Until">
									<span className="text-amber-400">{formatDateTime(position.cooldown)}</span>
								</StatRow>
							)}
							<StatRow label="Auction Duration">{position.challengePeriod / 3600} hours</StatRow>
						</div>
					</AppCard>

					{isSubjectToCooldown() && (
						<AppCard>
							<div className="gap-2">
								<div className="text-base font-bold text-amber-400 mb-1">Cooldown Active</div>
								<p className="text-text-secondary text-sm leading-relaxed">
									The owner recently raised the liquidation price. This position is in a cooldown period until{" "}
									<span className="text-text-primary font-medium">{formatDateTime(position.cooldown)}</span>. During this
									time the position can be challenged before additional ZCHF can be minted.
								</p>
							</div>
						</AppCard>
					)}

					<div className={isSubjectToCooldown() ? "" : "md:col-span-2"}>
						<AppCard>
							<AppTitle
								className="!pt-0"
								classNameTitle="text-base"
								title="Active Auctions"
								badges={[
									{
										label: String(auctionsCount),
										className:
											auctionsCount > 0
												? "bg-red-500/20 text-red-400"
												: "bg-card-content-primary text-text-secondary",
									},
								]}
							/>
							{auctionsCount === 0 ? (
								<p className="text-text-secondary text-sm">This position is currently not being challenged.</p>
							) : (
								<div className="grid grid-cols-1 md:grid-cols-2 gap-3">
									{isForceSellAuction && <ForceSellAuctionCard position={position} />}
									{challengesActive.map((c) => (
										<AuctionCard key={challengeId(c)} position={position} challenge={c} />
									))}
								</div>
							)}
						</AppCard>
					</div>
				</div>

				{/* Position History – full width */}
				<div>
					<AppTitle
						title="Position History"
						subtitle="A chronological record of all price, minting and collateral adjustments for this position."
						className="pb-4"
					/>
					<MintingUpdatesTable updates={mintingUpdates} position={position} />
				</div>

				{/* Position Family – full width */}
				<div>
					<AppTitle
						title="Position Family"
						subtitle={
							<>
								All positions that share the same original, including the original and this position itself. Clones inherit
								the terms of their original, but can differ in liquidation price and maturity. You can also{" "}
								<AppLink
									label="propose a new position"
									href={`/mint/create?source=${normalizeAddress(position.position)}&chain=ethereum`}
									external={false}
									className=""
								/>{" "}
								with new terms.
							</>
						}
						className="pb-4"
					/>
					<PositionFamilyTable position={position} />
				</div>
			</div>
		</>
	);
}

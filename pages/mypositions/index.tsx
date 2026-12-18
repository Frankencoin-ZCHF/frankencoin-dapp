import Head from "next/head";
import MypositionsTable from "@components/PageMypositions/MypositionsTable";
import MyPositionsAmplifiedTable from "@components/PageMypositions/MyPositionsAmplifiedTable";
import MyPositionsChallengesTable from "@components/PageMypositions/MyPositionsChallengesTable";
import MyPositionsBidsTable from "@components/PageMypositions/MyPositionsBidsTable";
import { useRouter } from "next/router";
import { Address, isAddress, zeroAddress } from "viem";
import { normalizeAddress, shortenAddress } from "@utils";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { ownerReportQuery, ownerValueLockedQuery, useMintingUpdates } from "@data";
import AppTitle from "@components/AppTitle";
import AppLink from "@components/AppLink";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleInfo } from "@fortawesome/free-solid-svg-icons";
import { useContractUrl } from "@hooks";
import { useConnection } from "wagmi";
import ReportsPositionsYearlyTable from "@components/PageReports/ReportsPositionsYearlyTable";
import { OwnerPositionDebt, OwnerPositionFees, OwnerPositionValueLocked } from "../report";
import PersonalizedNotifications from "@components/PageMypositions/PersonalizedNotifications";

export default function Positions() {
	const { address } = useConnection();
	const router = useRouter();
	const paramAddr = router.query.address as Address;
	const overwrite: Address | undefined = isAddress(paramAddr) ? paramAddr : undefined;
	const account = overwrite ?? address ?? zeroAddress;
	const accountUrl = useContractUrl(account);

	const owner: Address | undefined = overwrite ?? address;
	const ownerLower = owner ? normalizeAddress(owner) : undefined;

	const { updates } = useMintingUpdates({ owner: ownerLower, feePaid: true }, !!ownerLower);
	const { data: ownerReport } = useQuery(ownerReportQuery(ownerLower));
	const { data: ownerValueLocked } = useQuery(ownerValueLockedQuery(ownerLower));

	const ownerPositionFees: OwnerPositionFees[] = useMemo(
		() => (ownerLower ? updates.map((i) => ({ t: i.created, f: BigInt(i.feePaid) })) : []),
		[ownerLower, updates]
	);
	const ownerPositionDebt: OwnerPositionDebt[] = useMemo(
		() => (ownerLower ? (ownerReport?.debt ?? []).map((i) => ({ y: i.year, d: BigInt(i.debt) })) : []),
		[ownerLower, ownerReport]
	);
	const ownerPositionValueLocked: OwnerPositionValueLocked[] = useMemo(
		() => (ownerLower ? (ownerValueLocked ?? []).map((i) => ({ y: i.year, v: BigInt(i.value) })) : []),
		[ownerLower, ownerValueLocked]
	);

	return (
		<>
			<Head>
				<title>Frankencoin - My Positions</title>
			</Head>

			{overwrite && (
				<div className="mb-4 flex items-center gap-3 rounded-lg bg-card-content-primary p-4 text-text-secondary">
					<FontAwesomeIcon icon={faCircleInfo} className="h-5 w-5 flex-shrink-0 text-text-secondary" />
					<span>
						Showing the public view for positions owned by{" "}
						<AppLink className="" label={shortenAddress(overwrite)} href={accountUrl} external={true} /> and not the connected
						wallet.
					</span>
				</div>
			)}

			{/* Section Positions */}
			<AppTitle title="Owned Positions">
				<div className="text-text-secondary">
					Open positions belonging to <AppLink className="" label={shortenAddress(account)} href={accountUrl} external={true} />.
				</div>
			</AppTitle>

			<MypositionsTable />

			{/* Section Amplified Positions */}
			<AppTitle title="Amplified Positions">
				<div className="text-text-secondary">
					Your positions in the <AppLink className="" label="Uniswap Amplifiers" href="/amplifier" />. Open the amplifier to
					manage them.
				</div>
			</AppTitle>

			<MyPositionsAmplifiedTable />

			{/* Section Personalized Notifications */}
			<PersonalizedNotifications overwrite={account} />

			{/* Section Report */}
			<AppTitle title="Yearly Accounts">
				<div className="text-text-secondary">
					Open positions at the end of each year as well as interest paid. See also the
					<AppLink className="" label={" report page"} href={`/report?address=${overwrite ?? address ?? zeroAddress}`} />.
				</div>
			</AppTitle>

			<ReportsPositionsYearlyTable
				address={overwrite ?? address ?? zeroAddress}
				ownerPositionFees={ownerPositionFees}
				ownerPositionDebt={ownerPositionDebt}
				ownerPositionValueLocked={ownerPositionValueLocked}
			/>

			{/* Section Challenges */}
			<AppTitle title="Initiated Challenges">
				<div className="text-text-secondary">Challenges you have launched against positions.</div>
			</AppTitle>

			<MyPositionsChallengesTable />

			{/* Section Bids */}
			<AppTitle title="Your Bids">
				<div className="text-text-secondary">Bids you have placed on collateral auctions.</div>
			</AppTitle>

			<MyPositionsBidsTable />
		</>
	);
}

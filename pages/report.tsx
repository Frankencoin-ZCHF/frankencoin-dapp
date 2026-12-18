import Head from "next/head";
import { useConnection } from "wagmi";
import AppTitle from "@components/AppTitle";
import AddressInput from "@components/Input/AddressInput";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { EMPTY_ARRAY, addr, ownerReportQuery, ownerValueLockedQuery, savingsActivityQuery, useMintingUpdates } from "@data";
import AppCard from "@components/AppCard";
import { Address, isAddress, zeroAddress } from "viem";
import ReportsSavingsYearlyTable from "@components/PageReports/ReportsSavingsYearlyTable";
import { useFPSYearlyReport } from "@hooks";
import ReportsFPSYearlyTable from "@components/PageReports/ReportsFPSYearlyTable";
import ReportsPositionsYearlyTable from "@components/PageReports/ReportsPositionsYearlyTable";
import { useRef } from "react";
import generatePDF, { Margin } from "react-to-pdf";
import { useRouter } from "next/router";
import DateInput from "@components/Input/DateInput";

export type OwnerPositionFees = {
	t: number;
	f: bigint;
};

export type OwnerPositionDebt = {
	y: number;
	d: bigint;
};

export type OwnerPositionValueLocked = {
	y: number;
	v: bigint;
};

export default function ReportPage() {
	const targetRef = useRef<HTMLDivElement>(null); // for pdf print
	const { address } = useConnection();
	const [isExporting, setExporting] = useState<boolean>(false);
	const [reportingAddress, setReportingAddress] = useState<string>(address ?? "");

	const router = useRouter();
	const overwrite: Address = router.query.address as Address;

	const isValid = isAddress(reportingAddress);
	const owner = isValid ? addr(reportingAddress) : undefined;
	const resolvedAddress = owner ?? zeroAddress;
	const fpsYearlyReport = useFPSYearlyReport(resolvedAddress);

	useEffect(() => {
		if (overwrite == undefined || overwrite.length == 0) return;
		if (isAddress(overwrite)) {
			setReportingAddress(overwrite);
		}
	}, [overwrite]);

	const ownerReport = useQuery(ownerReportQuery(owner));
	const valueLocked = useQuery(ownerValueLockedQuery(owner));
	const feeUpdates = useMintingUpdates({ owner, feePaid: true }, !!owner);
	const savingsActivity = useQuery(savingsActivityQuery({ account: owner }, !!owner));

	const ownerPositionFees = useMemo<OwnerPositionFees[]>(
		() => (owner ? feeUpdates.updates.map((u) => ({ t: u.created, f: BigInt(u.feePaid) })) : []),
		[owner, feeUpdates.updates]
	);
	const ownerPositionDebt = useMemo<OwnerPositionDebt[]>(
		() => (owner ? ownerReport.data?.debt ?? [] : []).map((i) => ({ y: i.year, d: BigInt(i.debt) })),
		[owner, ownerReport.data]
	);
	const ownerPositionValueLocked = useMemo<OwnerPositionValueLocked[]>(
		() => (owner ? valueLocked.data ?? [] : []).map((i) => ({ y: i.year, v: BigInt(i.value) })),
		[owner, valueLocked.data]
	);
	const savings = owner ? savingsActivity.data ?? EMPTY_ARRAY : EMPTY_ARRAY;

	const hasFailed = ownerReport.isError || valueLocked.isError || savingsActivity.isError;
	const error = reportingAddress == "" ? "" : !isValid ? "Invalid Address" : hasFailed ? "Something did not work correctly" : "";

	useEffect(() => {
		if (!isExporting) return;

		generatePDF(targetRef, {
			filename: `FrankencoinReport-${reportingAddress}.pdf`,
			page: {
				margin: Margin.LARGE,
				format: "A4",
				orientation: "portrait",
			},
		});

		setExporting(false);
	}, [isExporting, reportingAddress]);

	const handlePDFCreation = () => {
		setExporting(true);
	};

	return (
		<div className={`grid gap-8 ${isExporting ? "w-[60rem]" : ""}`} ref={targetRef}>
			<Head>
				<title>Frankencoin - Report</title>
			</Head>

			<AppTitle title={`Frankencoin Wealth and Income Report`}>
				<div className="text-text-secondary">
					Track the yearly wealth, income, debt, and costs attributable to a given address. For the current year, the values
					reflect the accrued amounts up to the current date. All data is provided on a &apos;best effort&apos; basis without any
					guarantee of accuracy. The contents of this page are also available as{" "}
					<span className="text-card-input-min hover:text-card-input-hover cursor-pointer" onClick={handlePDFCreation}>
						pdf download
					</span>
					.
				</div>
			</AppTitle>

			<AppCard>
				<div className="grid md:gap-8 md:grid-cols-3 items-center -mb-4">
					<DateInput className="" label="Current Date" value={new Date()} disabled={true} />

					<AddressInput
						className="col-span-2"
						label="Address of Interest"
						value={reportingAddress}
						onChange={setReportingAddress}
						error={error}
					/>
				</div>
			</AppCard>

			<AppTitle title="Collateralized Debt Positions">
				<div className="text-text-secondary">Open positions at the end of each year as well as interest paid.</div>
			</AppTitle>
			<ReportsPositionsYearlyTable
				address={reportingAddress as Address}
				ownerPositionFees={ownerPositionFees}
				ownerPositionDebt={ownerPositionDebt}
				ownerPositionValueLocked={ownerPositionValueLocked}
			/>
			<div className="text-text-secondary text-sm -mt-7">
				Note: Interest payments are recorded in the year they are made, even if they cover interest accrued in a different period.
			</div>

			<AppTitle title="Savings">
				<div className="text-text-secondary">Interest collected for each period as well as the year end balances.</div>
			</AppTitle>
			<ReportsSavingsYearlyTable activity={savings} />

			<AppTitle title="Equity Participation">
				<div className="text-text-secondary">
					Attributable income for each year, as well as the balance and its value at the end of the year, combining direct FPS
					(Frankencoin Pool Share) holdings with FCS (Frankencoin Share) holdings, since FCS tracks FPS 1:1. Attributable income
					is the sum of all income and loss events, weighted by the held tokens relative to the total supply at each relevant
					point in time.
				</div>
			</AppTitle>
			<ReportsFPSYearlyTable address={reportingAddress as Address} rows={fpsYearlyReport} />
		</div>
	);
}

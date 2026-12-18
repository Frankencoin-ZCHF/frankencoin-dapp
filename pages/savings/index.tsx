import SavingsInteractionCard from "@components/PageSavings/SavingsInteractionCard";
import Head from "next/head";
import { useEffect, useState } from "react";
import { useConnection, useChainId } from "wagmi";
import AppTitle from "@components/AppTitle";
import SavingsOverviewCard from "@components/PageSavings/SavingsOverviewCard";
import SavingsPreconnectCard from "@components/PageSavings/SavingsPreconnectCard";
import AppLink from "@components/AppLink";
import AppHeroSteps from "@components/AppHeroSteps";
import SavingsRecentActivitiesTable from "@components/PageSavings/SavingsRecentActivitiesTable";
import { useRouter } from "next/router";
import { Address, isAddress, zeroAddress } from "viem";
import ReportsYearlyTable from "@components/PageReports/ReportsSavingsYearlyTable";
import { queryClient, useSavingsActivity, useSavingsInfo } from "@data";
import { formatUnits } from "viem";
import { formatCurrency, getChain, getChainByName, normalizeAddress } from "@utils";
import { useSavingsAccounts } from "@hooks";
import { useAppKitNetwork } from "@reown/appkit/react";
import { ADDRESS, ChainId } from "@frankencoin/zchf";
import { mainnet } from "viem/chains";
import { AppKitNetwork } from "@reown/appkit/networks";
import { WAGMI_CHAINS } from "../../app.config";

export default function SavingsPage() {
	const savingsInfo = useSavingsInfo();
	const { address } = useConnection();
	const router = useRouter();
	const AppKitNetwork = useAppKitNetwork();
	const chainId = useChainId() as ChainId;

	const queryAddress: Address = normalizeAddress(String(router.query.address));
	const account = isAddress(queryAddress) ? queryAddress : address ?? zeroAddress;
	const canAdjust = address != undefined && normalizeAddress(address) == normalizeAddress(account);
	const isViewingOther = isAddress(queryAddress) && !canAdjust;

	const { accounts, isLoading, updatedAt, refetch } = useSavingsAccounts(account);
	const selectedSavings = accounts.find((a) => a.chain.id == chainId) ?? accounts[0];

	const queryChain: string = String(router.query.chain).toLowerCase();
	const [targetChainName, setTargetChainName] = useState("");
	// the amount in the deposit input, shown as projected earnings while no wallet is connected
	const [previewAmount, setPreviewAmount] = useState(0n);

	const totalBalance = Number(formatUnits(BigInt(savingsInfo?.totalBalance ?? 0), 18));
	const activities = useSavingsActivity(account == zeroAddress ? undefined : account);
	const savingsAddress = normalizeAddress(ADDRESS[mainnet.id].savingsReferral);
	const saveRate =
		(savingsInfo?.modules.find((m) => m.chainId === mainnet.id && normalizeAddress(m.module) === savingsAddress)?.rate ?? 0) / 10000;

	useEffect(() => {
		if (targetChainName.length > 0) return;

		let targetChainToCheck = queryChain.toLowerCase();

		if (targetChainToCheck == "optimism") {
			targetChainToCheck = "OP Mainnet";
		} else if (targetChainToCheck == "arbitrum") {
			targetChainToCheck = "Arbitrum One";
		}

		const targetChain = getChainByName(targetChainToCheck);

		if (targetChain.id != chainId) {
			AppKitNetwork.switchNetwork(targetChain as AppKitNetwork);
		}

		setTargetChainName(targetChain.name);
	}, [chainId, queryChain, AppKitNetwork, targetChainName]);

	const onChangeChain = (name: string) => {
		const chain = WAGMI_CHAINS.find((c) => c.name == name) as AppKitNetwork;
		if (chain != undefined && chain.id != chainId) AppKitNetwork.switchNetwork(chain);
	};

	const onSuccess = () => {
		refetch();
		queryClient.invalidateQueries({ queryKey: ["api", "savings"] });
	};

	return (
		<>
			<Head>
				<title>Frankencoin - Earn</title>
			</Head>

			<AppTitle title={`Earn`}>
				<div className={`text-text-secondary`}>
					Earn interest on your Frankencoins - supported on all eight chains. Already more than{" "}
					{Math.floor(totalBalance / 1000000)} million ZCHF saved. Want a single tradable token instead? Check out the{" "}
					<AppLink className="" label="Savings Vault" href={`/savings/vault`} />.
				</div>
			</AppTitle>

			<AppHeroSteps
				steps={[
					{
						icon: 1,
						title: "Deposit Frankencoins",
						description: "Your Frankencoins stay in the savings module.",
					},
					{
						icon: 2,
						title: `${formatCurrency(saveRate)}% interest`,
						description: "Interest accrues as time passes.",
					},
					{
						icon: 3,
						title: "Withdraw anytime",
						description: "Withdraw your Frankencoins plus interest at any time.",
					},
				]}
			/>

			<section className="grid grid-cols-1 md:grid-cols-2 gap-4 mx-auto">
				{account == zeroAddress ? (
					<SavingsPreconnectCard rate={saveRate} amount={previewAmount} />
				) : (
					<SavingsOverviewCard
						account={account}
						accounts={accounts}
						isLoading={isLoading}
						updatedAt={updatedAt}
						readOnly={isViewingOther}
						selectedChainId={chainId}
						onSelectChain={(id) => onChangeChain(getChain(id).name)}
					/>
				)}
				<SavingsInteractionCard
					savings={selectedSavings}
					hasAccount={account != zeroAddress}
					readOnly={isViewingOther}
					isLoading={isLoading}
					onChangeChain={onChangeChain}
					onSuccess={onSuccess}
					onAmountChange={setPreviewAmount}
				/>
			</section>

			<AppTitle title="Yearly Accounts">
				<div className={`text-text-secondary`}>
					The yearly interest income of the current account. See also the
					<AppLink className="" label={" report page"} href={`/report`} />.
				</div>
			</AppTitle>
			<ReportsYearlyTable activity={account == undefined || account == zeroAddress ? [] : activities} />

			<AppTitle title={"Your latest Activities"} />

			<SavingsRecentActivitiesTable />
		</>
	);
}

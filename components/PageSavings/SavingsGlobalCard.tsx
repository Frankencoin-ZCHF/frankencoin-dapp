import AppBox from "@components/AppBox";
import AppCard from "@components/AppCard";
import DisplayAmount from "@components/DisplayAmount";
import DisplayLabel from "@components/DisplayLabel";
import AppLink from "@components/AppLink";
import { ADDRESS, ChainId, ChainIdMain, ChainIdSide } from "@frankencoin/zchf";
import DisplayOutputAlignedRight from "@components/DisplayOutputAlignedRight";
import { getChain, normalizeAddress } from "@utils";
import { useChainId } from "wagmi";
import { formatUnits } from "viem";
import { useSavingsInfo } from "@data";

export default function SavingsGlobalCard() {
	const info = useSavingsInfo();
	const totalBalance = Number(formatUnits(BigInt(info?.totalBalance ?? 0), 18));
	const totalInterest = Number(formatUnits(BigInt(info?.totalInterest ?? 0), 18));
	const chainId = useChainId() as ChainId;
	const chain = getChain(chainId);

	const frankencoinAddress =
		chainId == 1 ? ADDRESS[chainId as ChainIdMain].frankencoin : ADDRESS[chainId as ChainIdSide].ccipBridgedFrankencoin;
	const savings = normalizeAddress(
		chainId == 1 ? ADDRESS[chainId as ChainIdMain].savingsReferral : ADDRESS[chainId as ChainIdSide].ccipBridgedSavings
	);

	const state = info?.modules.find((m) => m.chainId === chainId && normalizeAddress(m.module) === savings);

	return (
		<AppCard>
			<div className="grid grid-cols-1 md:grid-cols-3 gap-2">
				<AppBox>
					<DisplayLabel label="Current Interest Rate" />
					<DisplayOutputAlignedRight className="" amount={(state?.rate ?? 0) / 10_000} unit="%" />
				</AppBox>
				<AppBox>
					<DisplayLabel label="Total Savings" />
					<DisplayAmount
						className="mt-1"
						amount={totalBalance}
						digits={0}
						currency="ZCHF"
						address={frankencoinAddress}
						chain={chain.name}
						hideChain={true}
					/>
				</AppBox>
				<AppBox>
					<DisplayLabel label="Total Interest Paid" />
					<DisplayAmount
						className="mt-1"
						amount={totalInterest}
						digits={0}
						currency="ZCHF"
						address={frankencoinAddress}
						chain={chain.name}
						hideChain={true}
					/>
				</AppBox>
				{/* <AppBox>
					<DisplayLabel label="Total Supply in Savings %" />
					<DisplayOutputAlignedRight className="" amount={ratioOfSupply * 100} unit="%" />
				</AppBox> */}
			</div>
		</AppCard>
	);
}

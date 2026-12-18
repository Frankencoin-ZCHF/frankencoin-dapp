import { formatUnits, zeroAddress } from "viem";
import TableRow from "../Table/TableRow";
import { ChallengeQuery } from "@frankencoin/api";
import { auctionState, usePosition, usePrices } from "@data";
import { auctionTimes, useNow, zchfOf } from "../../data/auction";
import TokenLogo from "@components/TokenLogo";
import { formatCurrency, normalizeAddress } from "../../utils/format";
import { useRouter as useNavigation } from "next/navigation";
import AppButton from "@components/AppButton";
import { useContractUrl } from "@hooks";
import AppBox from "@components/AppBox";

interface Props {
	headers: string[];
	tab: string;
	challenge: ChallengeQuery;
}

export default function ChallengesRow({ headers, tab, challenge }: Props) {
	const navigate = useNavigation();

	const now = useNow();
	const position = usePosition(challenge.position);
	const prices = usePrices();

	const url = useContractUrl(position?.collateral || zeroAddress);
	if (!position) return null;

	const collTokenPrice = prices[normalizeAddress(position.collateral)]?.price?.usd;
	const zchfPrice = prices[zchfOf(position.chainId)]?.price?.usd;
	if (!collTokenPrice || !zchfPrice) return null;

	const state = auctionState(challenge, position, Math.floor(now / 1000));
	const times = auctionTimes(challenge, position);
	const challengePriceSearch: bigint | undefined = state?.price;
	const challengePrice: string = formatUnits(challengePriceSearch ?? 0n, 36 - position.collateralDecimals);

	const declineStartTimestamp = (times?.declineStart ?? 0) * 1000;
	const zeroPriceTimestamp = (times?.end ?? 0) * 1000;

	const states: string[] = ["Fixed Price", "Declining Price", "Zero Price"];
	let stateIdx: number = 0;
	let stateTimeLeft: string = "";

	if (state?.phase === "expired") {
		stateIdx = 2;
		stateTimeLeft = "-";
	} else {
		const target = state?.phase === "auction" ? zeroPriceTimestamp : declineStartTimestamp;
		stateIdx = state?.phase === "auction" ? 1 : 0;
		const diff: number = Math.max(target - now, 0);
		const d: number = Math.floor(diff / 1000 / 60 / 60 / 24);
		const h: number = Math.floor((diff / 1000 / 60 / 60 / 24 - d) * 24);
		const m: number = Math.floor(diff / 1000 / 60 - d * 24 * 60 - h * 60);
		stateTimeLeft = `${d}d ${h}h ${m}m`;
	}

	const challengeRemainingSize: number =
		(parseInt(challenge.size.toString()) - parseInt(challenge.filledSize.toString())) / 10 ** position.collateralDecimals;

	const openExplorer = (e: any) => {
		e.preventDefault();
		window.open(url, "_blank");
	};

	return (
		<TableRow
			headers={headers}
			tab={tab}
			actionCol={
				<AppButton className="h-10" onClick={() => navigate.push(`/monitoring/${challenge.position}/auction/${challenge.number}`)}>
					Buy
				</AppButton>
			}
		>
			{/* Collateral */}
			<div className="flex flex-col max-md:mb-5">
				{/* desktop view */}
				<div className="max-md:hidden flex flex-row items-center -ml-12">
					<span className="mr-4 cursor-pointer" onClick={openExplorer}>
						<TokenLogo currency={position.collateralSymbol} />
					</span>
					<span className={`col-span-2 text-md text-text-primary`}>{`${formatCurrency(challengeRemainingSize)} ${
						position.collateralSymbol
					}`}</span>
				</div>

				{/* mobile view */}
				<AppBox className="md:hidden flex flex-row items-center">
					<div className="mr-4 cursor-pointer" onClick={openExplorer}>
						<TokenLogo currency={position.collateralSymbol} />
					</div>
					<div className={`col-span-2 text-md text-text-primary font-semibold`}>{`${formatCurrency(challengeRemainingSize)} ${
						position.collateralSymbol
					}`}</div>
				</AppBox>
			</div>

			{/* Current Price */}
			<div className="flex flex-col">
				<div className="text-md">
					{challengePriceSearch !== undefined ? formatCurrency(challengePrice, 2, 2) : "(pending)"} ZCHF
				</div>
			</div>

			{/* State */}
			<div className="flex flex-col">
				<div className="text-md">{states[stateIdx]}</div>
			</div>

			{/* Time Left */}
			<div className="flex flex-col">
				<div className={`text-md`}>{stateTimeLeft}</div>
			</div>
		</TableRow>
	);
}

import { Address, formatUnits, zeroAddress } from "viem";
import TableRow from "../Table/TableRow";
import { BidQuery } from "@frankencoin/api";
import { challengeId, useChallenges, usePositionIndex } from "@data";
import TokenLogo from "@components/TokenLogo";
import { formatCurrency, normalizeAddress } from "../../utils/format";
import { useContractUrl } from "@hooks";
import { useRouter as useNavigation } from "next/navigation";
import AppButton from "@components/AppButton";
import { useConnection } from "wagmi";
import AppBox from "@components/AppBox";
import { TxUrl } from "@utils";
import AppButtonSecondary from "@components/AppButtonSecondary";

interface Props {
	headers: string[];
	tab: string;
	bid: BidQuery;
}

export default function MyPositionsBidsRow({ headers, tab, bid }: Props) {
	const { byAddress: positions } = usePositionIndex();
	const challenges = useChallenges();

	const pid = normalizeAddress(bid.position);

	const position = positions[pid];
	const challenge = challenges.find((c) => challengeId(c) === challengeId(bid));
	const url = useContractUrl(position?.collateral || zeroAddress);
	const urlBid = TxUrl(bid.txHash);
	const account = useConnection();
	const navigate = useNavigation();
	if (!position || !challenge) return null;

	const openExplorer = (e: any) => {
		e.preventDefault();
		window.open(url, "_blank");
	};

	const openExplorerBid = (e: any) => {
		e.preventDefault();
		window.open(urlBid, "_blank");
	};

	const isDisabled: boolean = challenge.status !== "Active" || account.address !== bid.bidder;

	return (
		<TableRow
			headers={headers}
			paddingY={!isDisabled ? "md:py-1 max-md:py-4" : undefined}
			tab={tab}
			actionCol={
				isDisabled ? (
					<AppButtonSecondary className="h-10" onClick={openExplorerBid}>
						View
					</AppButtonSecondary>
				) : (
					<div className="">
						<AppButton
							className="h-10"
							disabled={isDisabled}
							onClick={() => navigate.push(`/monitoring/${normalizeAddress(challenge.position)}/auction/${challenge.number}`)}
						>
							Buy Again
						</AppButton>
					</div>
				)
			}
		>
			{/* Collateral */}
			<div className="flex flex-col max-md:mb-5">
				{/* desktop view */}
				<div className="max-md:hidden flex flex-row items-center -ml-12">
					<span className="mr-4 cursor-pointer" onClick={openExplorer}>
						<TokenLogo currency={position.collateralSymbol} />
					</span>
					<span className={`col-span-2 text-md`}>{`${formatCurrency(
						formatUnits(BigInt(bid.filledSize), position.collateralDecimals)
					)} ${position.collateralSymbol}`}</span>
				</div>

				{/* mobile view */}
				<AppBox className="md:hidden flex flex-row items-center">
					<div className="mr-4 cursor-pointer" onClick={openExplorer}>
						<TokenLogo currency={position.collateralSymbol} />
					</div>
					<div className={`col-span-2 text-md`}>{`${formatCurrency(
						formatUnits(BigInt(bid.filledSize), position.collateralDecimals)
					)} ${position.collateralSymbol}`}</div>
				</AppBox>
			</div>

			{/* Price */}
			<div className="flex flex-col">
				<div className="text-md">{formatCurrency(formatUnits(BigInt(bid.price), 36 - position.collateralDecimals), 2, 2)} ZCHF</div>
			</div>

			{/* Bid */}
			<div className="flex flex-col">
				<div className="text-md">{`${formatCurrency(formatUnits(BigInt(bid.bid), 18), 2, 2)} ZCHF`}</div>
			</div>

			{/* State */}
			<div className="flex flex-col">
				<div className="text-md">{bid.bidType}</div>
			</div>
		</TableRow>
	);
}

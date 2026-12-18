import TableRowSearchable from "../Table/TableRowSearchable";
import { useRouter as useNavigation } from "next/navigation";
import { formatCurrency, FormatType, normalizeAddress } from "../../utils/format";
import { PositionQuery } from "@frankencoin/api";
import { ADDRESS } from "@frankencoin/zchf";
import { mainnet } from "viem/chains";
import { usePrices } from "@data";
import DisplayCollateralBorrowTable from "./DisplayCollateralBorrowTable";
import AppBox from "@components/AppBox";
import { formatUnits } from "viem";
import { SwapVCHFStatsReturn } from "@hooks";
import AppButton from "@components/AppButton";

interface Props {
	headers: string[];
	tab: string;
	position: PositionQuery;
	bridgeStats?: SwapVCHFStatsReturn;
	hideMyWallet?: boolean;
	walletBalance?: Record<string, bigint>;
}

export default function BorrowRow({ headers, tab, position, bridgeStats, hideMyWallet, walletBalance }: Props) {
	const navigate = useNavigation();

	const prices = usePrices();
	const collTokenPrice = prices[normalizeAddress(position.collateral)]?.price?.usd || 0;
	const zchfPrice = prices[normalizeAddress(ADDRESS[mainnet.id].frankencoin)]?.price?.usd || 0;

	const isBridge = !!bridgeStats;
	if (!isBridge && (!collTokenPrice || !zchfPrice)) return null;

	const interest: number = position.annualInterestPPM / 10 ** 4;
	const reserve: number = position.reserveContribution / 10 ** 4;
	const price: number = parseInt(position.price) / 10 ** (36 - position.collateralDecimals);

	const expirationStr = new Date(position.expiration * 1000).toDateString().split(" ");
	const expirationString: string = `${expirationStr[2]} ${expirationStr[1]} ${expirationStr[3]}`;

	const nominalLTV: number = (price / collTokenPrice) * zchfPrice * 100;
	const effectiveInterest: number = interest / (1 - reserve / 100);

	const isPending = position.start * 1000 > Date.now();
	const isBridgeExpired = isBridge && position.expiration * 1000 < Date.now();

	const collateralBalance = parseFloat(
		formatUnits(walletBalance?.[normalizeAddress(position.collateral)] ?? 0n, position.collateralDecimals)
	);

	// only show the wallet line for collaterals the user actually holds, a zero balance carries no information
	const hideBalance = hideMyWallet || collateralBalance === 0;

	const mintable = isBridge
		? formatUnits(bridgeStats!.bridgeLimit - bridgeStats!.otherBridgeBal, position.collateralDecimals)
		: formatUnits(BigInt(position.availableForClones ?? 0), 18);

	return (
		<TableRowSearchable
			headers={headers}
			tab={tab}
			actionCol={
				<AppButton
					className="h-10"
					onClick={() => navigate.push(isBridge ? bridgeStats!.swapUrl : `/mint/${position.position}`)}
					disabled={isPending}
				>
					{isBridge ? (isBridgeExpired ? "Redeem" : "Swap") : "Borrow"}
				</AppButton>
			}
		>
			<div className="flex flex-col max-md:mb-5">
				<AppBox className="md:hidden">
					<DisplayCollateralBorrowTable
						symbol={position.collateralSymbol}
						name={position.collateralName}
						address={position.collateral}
						price={collTokenPrice}
						hideMyWallet={hideBalance}
						balance={collateralBalance}
					/>
				</AppBox>
				<div className="max-md:hidden">
					<DisplayCollateralBorrowTable
						symbol={position.collateralSymbol}
						name={position.collateralName}
						address={position.collateral}
						price={collTokenPrice}
						hideMyWallet={hideBalance}
						balance={collateralBalance}
					/>
				</div>
			</div>

			<div className="flex flex-col gap-2">
				<div className="col-span-2 text-md">
					{isBridge ? (isBridgeExpired ? "Redeem 1:1" : "Swap 1:1") : `${formatCurrency(nominalLTV, 2, 2)}%`}
				</div>
			</div>

			<div className="flex flex-col gap-2">
				<div className="col-span-2 text-md">{`${formatCurrency(effectiveInterest, 2, 2)}%`}</div>
			</div>

			<div className="flex flex-col gap-2">
				<div className={`col-span-2 text-md ${isPending ? "font-bold" : ""}`}>
					{isPending ? "Available Soon" : expirationString}
				</div>
			</div>
		</TableRowSearchable>
	);
}

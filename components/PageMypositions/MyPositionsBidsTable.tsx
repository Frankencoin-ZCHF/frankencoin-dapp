import { useConnection } from "wagmi";
import { Address, formatUnits, zeroAddress } from "viem";
import { useRouter } from "next/router";
import { useRouter as useNavigation } from "next/navigation";
import { BidQuery, PositionQuery } from "@frankencoin/api";
import { challengeId, useBids, useChallenges, usePositionIndex } from "@data";
import { formatCurrency, normalizeAddress } from "../../utils/format";
import { TxUrl } from "@utils";
import AppButton from "@components/AppButton";
import AppButtonSecondary from "@components/AppButtonSecondary";
import DataTable, { Column } from "@components/DataTable";
import TokenAmountCell from "@components/Table/TokenAmountCell";

type BidRow = { bid: BidQuery; position: PositionQuery; active: boolean };

const priceOf = (r: BidRow) => parseFloat(formatUnits(BigInt(r.bid.price), 36 - r.position.collateralDecimals));
const sizeOf = (r: BidRow) => parseFloat(formatUnits(BigInt(r.bid.filledSize), r.position.collateralDecimals));

const COLUMNS: Column<BidRow>[] = [
	{
		header: "Filled Size",
		cell: (r) => (
			<TokenAmountCell token={r.position.collateral} symbol={r.position.collateralSymbol}>
				{formatCurrency(formatUnits(BigInt(r.bid.filledSize), r.position.collateralDecimals))} {r.position.collateralSymbol}
			</TokenAmountCell>
		),
		sort: (a, b) => sizeOf(a) * priceOf(a) - sizeOf(b) * priceOf(b),
	},
	{
		header: "Price",
		cell: (r) => `${formatCurrency(formatUnits(BigInt(r.bid.price), 36 - r.position.collateralDecimals), 2, 2)} ZCHF`,
		sort: (a, b) => priceOf(a) - priceOf(b),
	},
	{
		header: "Bid Amount",
		cell: (r) => `${formatCurrency(formatUnits(BigInt(r.bid.bid), 18), 2, 2)} ZCHF`,
		sort: (a, b) => parseFloat(formatUnits(BigInt(a.bid.bid), 18)) - parseFloat(formatUnits(BigInt(b.bid.bid), 18)),
	},
	{ header: "State", cell: (r) => r.bid.bidType, sort: (a, b) => a.bid.bidType.localeCompare(b.bid.bidType) },
];

export default function MyPositionsBidsTable() {
	const navigate = useNavigation();
	const { byAddress: positions } = usePositionIndex();
	const challenges = useChallenges();

	const router = useRouter();
	const overwrite = router.query.address as Address;

	const { address } = useConnection();
	const account = overwrite || address || zeroAddress;

	const bids = useBids({ bidder: normalizeAddress(account) });

	// bids of unknown positions or challenges are not shown
	const rows: BidRow[] = [];
	for (const bid of bids) {
		if (normalizeAddress(bid.bidder) !== normalizeAddress(account)) continue;
		const position = positions[normalizeAddress(bid.position)];
		const challenge = challenges.find((c) => challengeId(c) === challengeId(bid));
		if (!position || !challenge) continue;
		rows.push({ bid, position, active: challenge.status === "Active" && address === bid.bidder });
	}

	return (
		<DataTable
			rows={rows}
			columns={COLUMNS}
			rowKey={(r) => `${r.bid.chainId}-${r.bid.txHash}-${r.bid.numberBid}`}
			defaultSort="Filled Size"
			rawFirstCell={false}
			empty="You do not have any bids yet."
			actions={(r) =>
				r.active ? (
					<AppButton
						className="h-10"
						onClick={() => navigate.push(`/monitoring/${normalizeAddress(r.bid.position)}/auction/${r.bid.number}`)}
					>
						Buy Again
					</AppButton>
				) : (
					<AppButtonSecondary className="h-10" onClick={() => window.open(TxUrl(r.bid.txHash), "_blank")}>
						View
					</AppButtonSecondary>
				)
			}
		/>
	);
}

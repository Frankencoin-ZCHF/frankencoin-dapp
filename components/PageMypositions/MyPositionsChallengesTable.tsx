import { useConnection } from "wagmi";
import { Address, formatUnits, zeroAddress } from "viem";
import { useRouter } from "next/router";
import { ChallengeQuery, PositionQuery } from "@frankencoin/api";
import { challengeId, useBids, useChallenges, usePositionIndex, usePrices } from "@data";
import { ADDRESS } from "@frankencoin/zchf";
import { mainnet } from "viem/chains";
import { formatCurrency, normalizeAddress } from "../../utils/format";
import { TxUrl } from "@utils";
import AppButtonSecondary from "@components/AppButtonSecondary";
import DataTable, { Column } from "@components/DataTable";
import TokenAmountCell from "@components/Table/TokenAmountCell";
import MyPositionsChallengesCancel from "./MyPositionsChallengesCancel";

type ChallengeRow = { challenge: ChallengeQuery; position: PositionQuery };

const size = (r: ChallengeRow) => parseFloat(formatUnits(BigInt(r.challenge.size), r.position.collateralDecimals));

/** Ratio of two amounts of the same token (BigInt, so large sizes keep their precision). */
const ratio = (part: bigint, whole: bigint) => Number(part) / Number(whole);

// the challenge is over once its price has declined to zero or the decline phase has started
function isOver(r: ChallengeRow) {
	const start = Number(r.challenge.start) * 1000;
	const duration = Number(r.challenge.duration) * 1000;
	const timeToExpiration = start >= r.position.expiration * 1000 ? 0 : r.position.expiration * 1000 - start;
	const declineStart = start + Math.min(timeToExpiration, duration);
	return declineStart <= Date.now();
}

/** Sum of the bids of a challenge, of one bid type. */
function BidsCell({ challenge, type, factor = 1 }: { challenge: ChallengeQuery; type: "Averted" | "Succeeded"; factor?: number }) {
	const bids = useBids({ position: challenge.position, number: challenge.number });
	const sum = bids.reduce((a, b) => (b.bidType == type ? a + parseFloat(formatUnits(BigInt(b.bid), 18)) * factor : a), 0);
	return <>{formatCurrency(sum, 2, 2)} ZCHF</>;
}

const COLUMNS: Column<ChallengeRow>[] = [
	{
		header: "Size",
		cell: (r) => (
			<TokenAmountCell token={r.position.collateral} symbol={r.position.collateralSymbol}>
				{formatCurrency(size(r), 2, 2)} {r.position.collateralSymbol}
			</TokenAmountCell>
		),
		sort: (a, b) => size(a) - size(b),
	},
	{
		header: "Averted",
		cell: (r) =>
			`${formatCurrency(
				ratio(BigInt(r.challenge.filledSize) - BigInt(r.challenge.acquiredCollateral), BigInt(r.challenge.size)) * 100,
				2,
				2
			)}%`,
	},
	{ header: "Proceeds", cell: (r) => <BidsCell challenge={r.challenge} type="Averted" /> },
	{
		header: "Succeeded",
		cell: (r) => `${formatCurrency(ratio(BigInt(r.challenge.acquiredCollateral), BigInt(r.challenge.size)) * 100, 2, 2)}%`,
	},
	{ header: "Rewards", cell: (r) => <BidsCell challenge={r.challenge} type="Succeeded" factor={0.02} /> },
];

export default function MyPositionsChallengesTable() {
	const challenges = useChallenges();
	const { byAddress: positions } = usePositionIndex();
	const prices = usePrices();

	const router = useRouter();
	const overwrite = router.query.address as Address;

	const { address } = useConnection();
	const account = overwrite || address || zeroAddress;

	// challenges of unknown positions or without prices are not shown (yet)
	const zchfPrice = prices[normalizeAddress(ADDRESS[mainnet.id].frankencoin)]?.price?.usd;
	const rows: ChallengeRow[] = [];
	for (const challenge of challenges) {
		if (normalizeAddress(challenge.challenger) !== normalizeAddress(account)) continue;
		const position = positions[normalizeAddress(challenge.position)];
		if (!position || !zchfPrice || !prices[normalizeAddress(position.collateral)]?.price?.usd) continue;
		rows.push({ challenge, position });
	}

	return (
		<DataTable
			rows={rows}
			columns={COLUMNS}
			rowKey={(r) => challengeId(r.challenge)}
			defaultSort="Size"
			rawFirstCell={false}
			empty="You do not have any challenges yet."
			actions={(r) =>
				isOver(r) ? (
					<AppButtonSecondary className="h-10" onClick={() => window.open(TxUrl(r.challenge.txHash), "_blank")}>
						View
					</AppButtonSecondary>
				) : (
					<MyPositionsChallengesCancel challenge={r.challenge} hidden={false} />
				)
			}
		/>
	);
}

import { ChallengeQuery, PositionQuery, PriceQuery } from "@frankencoin/api";
import { Address, formatUnits } from "viem";
import { useRouter as useNavigation } from "next/navigation";
import { auctionState, challengeId, useActiveChallenges, usePositionIndex, usePrices } from "@data";
import { auctionTimes, useNow, zchfOf } from "../../data/auction";
import { formatCurrency, normalizeAddress } from "../../utils/format";
import { getForceSellAuctionEnd, getForceSellPrice, isForceSellable } from "../../utils/forceSell";
import TokenAmountCell from "@components/Table/TokenAmountCell";
import AppButton from "@components/AppButton";
import DataTable, { Column } from "@components/DataTable";

type AuctionListItem =
	| { kind: "challenge"; id: string; challenge: ChallengeQuery; position: PositionQuery }
	| { kind: "forcesell"; id: string; position: PositionQuery };

type Prices = Record<Address, PriceQuery>;

const formatTimeLeft = (diff: number) => {
	const d: number = Math.floor(diff / 1000 / 60 / 60 / 24);
	const h: number = Math.floor((diff / 1000 / 60 / 60 / 24 - d) * 24);
	const m: number = Math.floor(diff / 1000 / 60 - d * 24 * 60 - h * 60);
	return `${d}d ${h}h ${m}m`;
};

/** Remaining collateral size of the auction. */
function getRemaining(item: AuctionListItem): number {
	const { position } = item;
	const raw =
		item.kind === "challenge" ? BigInt(item.challenge.size) - BigInt(item.challenge.filledSize) : BigInt(position.collateralBalance);
	return parseFloat(formatUnits(raw, position.collateralDecimals));
}

function getAvailableChf(item: AuctionListItem, prices: Prices): number {
	const size =
		item.kind === "challenge"
			? parseFloat(formatUnits(BigInt(item.challenge.size), item.position.collateralDecimals))
			: getRemaining(item);
	const price: number = prices[normalizeAddress(item.position.collateral)]?.price.chf || 1;
	return size * price;
}

function getPrice(item: AuctionListItem, now: number): bigint | undefined {
	if (item.kind === "challenge") return auctionState(item.challenge, item.position, Math.floor(now / 1000))?.price;
	return getForceSellPrice(item.position, now);
}

function getPriceChf(item: AuctionListItem, now: number): number {
	return parseFloat(formatUnits(getPrice(item, now) ?? 0n, 36 - item.position.collateralDecimals)) || 0;
}

/** Phase name and the time until it ends. */
function getPhase(item: AuctionListItem, now: number): { label: string; timeLeft: string } {
	if (item.kind === "forcesell") {
		const end = getForceSellAuctionEnd(item.position) * 1000;
		return now >= end ? { label: "Zero Price", timeLeft: "-" } : { label: "Declining Price", timeLeft: formatTimeLeft(end - now) };
	}

	const state = auctionState(item.challenge, item.position, Math.floor(now / 1000));
	const times = auctionTimes(item.challenge, item.position);
	if (state?.phase === "expired") return { label: "Zero Price", timeLeft: "-" };

	const auction = state?.phase === "auction";
	const target = (auction ? times?.end ?? 0 : times?.declineStart ?? 0) * 1000;
	return { label: auction ? "Declining Price" : "Fixed Price", timeLeft: formatTimeLeft(Math.max(target - now, 0)) };
}

export default function ChallengesTable() {
	const navigate = useNavigation();
	const now = useNow();
	const matchingChallenges = useActiveChallenges();
	const { byAddress: positions, open: openPositions } = usePositionIndex();
	const prices = usePrices();

	// Expired positions are auctioned off "silently" via forceSell (no challenge/event involved).
	const forceSellPositions = openPositions.filter((p) => isForceSellable(p));

	const rows: AuctionListItem[] = [];
	for (const c of matchingChallenges) {
		// rows without position or prices are not shown (yet)
		const position = positions[normalizeAddress(c.position)];
		if (!position) continue;
		if (!prices[normalizeAddress(position.collateral)]?.price?.usd || !prices[zchfOf(position.chainId)]?.price?.usd) continue;
		rows.push({ kind: "challenge", id: challengeId(c), challenge: c, position });
	}
	for (const p of forceSellPositions) rows.push({ kind: "forcesell", id: `${normalizeAddress(p.position)}-forcesell`, position: p });

	const columns: Column<AuctionListItem>[] = [
		{
			header: "Available",
			cell: (r) => (
				<TokenAmountCell token={r.position.collateral} symbol={r.position.collateralSymbol}>
					{formatCurrency(getRemaining(r))} {r.position.collateralSymbol}
				</TokenAmountCell>
			),
			sort: (a, b) => getAvailableChf(a, prices) - getAvailableChf(b, prices),
		},
		{
			header: "Price",
			cell: (r) => {
				const price = getPrice(r, now);
				if (r.kind === "forcesell")
					return `~${formatCurrency(formatUnits(price ?? 0n, 36 - r.position.collateralDecimals), 2, 2)} ZCHF`;
				return `${
					price !== undefined ? formatCurrency(formatUnits(price, 36 - r.position.collateralDecimals), 2, 2) : "(pending)"
				} ZCHF`;
			},
			sort: (a, b) => getPriceChf(a, now) - getPriceChf(b, now),
		},
		{ header: "Phase", cell: (r) => getPhase(r, now).label },
		{ header: "Ends in", cell: (r) => getPhase(r, now).timeLeft },
	];

	return (
		<DataTable
			rows={rows}
			columns={columns}
			rowKey={(r) => r.id}
			defaultSort="Available"
			rawFirstCell={false}
			empty="There are no active auctions."
			actions={(r) =>
				r.kind === "challenge" ? (
					<AppButton
						className="h-10"
						onClick={() => navigate.push(`/monitoring/${r.challenge.position}/auction/${r.challenge.number}`)}
					>
						Buy
					</AppButton>
				) : (
					<AppButton className="h-10" onClick={() => navigate.push(`/monitoring/${r.position.position}/forceSell`)}>
						Bid
					</AppButton>
				)
			}
		/>
	);
}

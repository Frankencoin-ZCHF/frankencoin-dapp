import TableHeadSearchable, { FilterOption } from "../Table/TableHeadSearchable";
import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableRowEmpty from "../Table/TableRowEmpty";
import { ChallengeQuery, PositionQuery, PriceQuery } from "@frankencoin/api";
import { useChallenges, usePositionIndex, usePrices } from "@data";
import { Address, formatUnits, zeroAddress } from "viem";
import { useConnection } from "wagmi";
import MypositionsRow from "./MypositionsRow";
import AppButtonSecondary from "@components/AppButtonSecondary";
import { useTableSort } from "@components/DataTable";
import { useMemo, useState } from "react";
import { useRouter } from "next/router";
import { generateExpirationCalendar, downloadCalendarFile, generateGoogleCalendarUrl } from "../../utils/calendarGenerator";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCalendarDays, faCalendarPlus } from "@fortawesome/free-solid-svg-icons";
import { ALL_CATEGORIES, CollateralCategory, collateralMatchesCategories, normalizeAddress } from "@utils";

const HEADERS: string[] = ["Collateral", "Liquidation Price", "Minted", "State"];
const SUB_HEADERS: string[] = ["Value", "Market Price", "Available", "Time Left"];

type SortColumn = { header: string; sort: (a: PositionQuery, b: PositionQuery) => number };

const FILTER_OPTIONS: FilterOption[] = ALL_CATEGORIES.map((c) => ({ label: c, value: c }));

export default function MypositionsTable() {
	const [searchQuery, setSearchQuery] = useState<string>("");
	const [activeCategories, setActiveCategories] = useState<string[]>([]);

	const { all: positions } = usePositionIndex();
	const challengeList = useChallenges();
	const challenges = useMemo(() => {
		const map: Record<Address, ChallengeQuery[]> = {};
		for (const c of challengeList) (map[normalizeAddress(c.position)] ??= []).push(c);
		return map;
	}, [challengeList]);
	const prices = usePrices();

	const router = useRouter();
	const overwrite = router.query.address as Address;

	const { address } = useConnection();
	const account = overwrite || address || zeroAddress;

	const sortedByCollateral: { [key: Address]: PositionQuery[] } = {};
	const closedPositions: { [key: Address]: PositionQuery[] } = {};
	for (const p of positions) {
		const k: Address = normalizeAddress(p.collateral);

		if (normalizeAddress(p.owner) !== normalizeAddress(account)) continue;

		if (p.closed || p.denied) {
			if (BigInt(p.collateralBalance) < BigInt(p.minimumCollateral)) continue;
			if (closedPositions[k] == undefined) closedPositions[k] = [];
			closedPositions[k].push(p);
			continue;
		}

		if (sortedByCollateral[k] == undefined) sortedByCollateral[k] = [];
		sortedByCollateral[k].push(p);
	}

	const flatingPositions: PositionQuery[] = Object.values(sortedByCollateral).flat(1);
	const matchingPositions: PositionQuery[] = flatingPositions.concat(Object.values(closedPositions).flat(1));

	const filtered = matchingPositions.filter((pos) => {
		if (searchQuery) {
			const q = searchQuery.toLowerCase();
			if (!pos.collateralName.toLowerCase().includes(q) && !pos.collateralSymbol.toLowerCase().includes(q)) return false;
		}
		if (
			activeCategories.length > 0 &&
			!collateralMatchesCategories(normalizeAddress(pos.collateral), activeCategories as CollateralCategory[])
		)
			return false;
		return true;
	});

	const columns: SortColumn[] = [
		{
			header: "Collateral",
			sort: (a, b) => collateralValue(a, prices) - collateralValue(b, prices),
		},
		{
			header: "Liquidation Price",
			sort: (a, b) => priceRatio(a, prices) - priceRatio(b, prices),
		},
		{ header: "Minted", sort: (a, b) => Number(BigInt(a.minted) - BigInt(b.minted)) },
		{
			header: "State",
			// same state: the later expiration first
			sort: (a, b) => positionState(a, challenges) - positionState(b, challenges) || a.expiration - b.expiration,
		},
	];
	const { sorted: list, tab, reverse, onSort } = useTableSort(filtered, columns, "Collateral");

	const handleDownloadCalendar = () => {
		if (list.length === 0) return;
		downloadCalendarFile(generateExpirationCalendar(list, account));
	};

	const handleGoogleCalendar = () => {
		const activePositions = list.filter((p) => !p.closed && !p.denied);
		if (activePositions.length === 0) return;
		// Pick the position with the soonest expiration
		const soonest = activePositions.slice().sort((a, b) => a.expiration - b.expiration)[0];
		window.open(generateGoogleCalendarUrl(soonest), "_blank");
	};

	return (
		<>
			<Table>
				<TableHeadSearchable
					headers={HEADERS}
					subHeaders={SUB_HEADERS}
					tab={tab}
					reverse={reverse}
					tabOnChange={onSort}
					actionCol
					searchPlaceholder="Search Positions"
					searchValue={searchQuery}
					onSearchChange={setSearchQuery}
					hideMyWallet
					inMyWallet={false}
					onInMyWalletChange={() => {}}
					filterOptions={FILTER_OPTIONS}
					activeFilters={activeCategories}
					onFiltersChange={setActiveCategories}
				/>
				<TableBody>
					{list.length == 0 ? (
						<TableRowEmpty>{"You do not have any positions yet."}</TableRowEmpty>
					) : (
						list.map((pos) => (
							<MypositionsRow headers={HEADERS} subHeaders={SUB_HEADERS} tab={tab} position={pos} key={pos.position} />
						))
					)}
				</TableBody>
			</Table>

			{list.length > 0 && (
				<div className="mb-4 flex justify-end gap-2">
					<AppButtonSecondary size="small" width="w-auto" className="inline-flex items-center" onClick={handleGoogleCalendar}>
						<FontAwesomeIcon icon={faCalendarPlus} className="mr-2" />
						Add next expiration to Google Calendar
					</AppButtonSecondary>
					<AppButtonSecondary size="small" width="w-auto" className="inline-flex items-center" onClick={handleDownloadCalendar}>
						<FontAwesomeIcon icon={faCalendarDays} className="mr-2" />
						Download Calendar
					</AppButtonSecondary>
				</div>
			)}
		</>
	);
}

enum PositionState {
	Closed,
	Open,
	Cooldown,
	New,
	Expiring,
	Challenged,
	Expired,
}

function collateralValue(p: PositionQuery, prices: Record<Address, PriceQuery>): number {
	const size: number = parseFloat(formatUnits(BigInt(p.collateralBalance), p.collateralDecimals));
	const price: number = prices[normalizeAddress(p.collateral)]?.price?.chf || 1;
	return size * price;
}

// market price relative to the liquidation price
function priceRatio(p: PositionQuery, prices: Record<Address, PriceQuery>): number {
	const liqPrice: number = parseFloat(formatUnits(BigInt(p.price), 36 - p.collateralDecimals));
	const price: number = prices[normalizeAddress(p.collateral)]?.price?.chf || 1;
	return price / liqPrice;
}

function positionState(p: PositionQuery, challenges: Record<Address, ChallengeQuery[]>): PositionState {
	const cPosActive = (challenges[normalizeAddress(p.position)] ?? []).filter((c) => c.status == "Active");
	const maturity: number = (p.expiration * 1000 - Date.now()) / 1000 / 60 / 60 / 24;

	if (p.closed || p.denied) return PositionState.Closed;
	if (cPosActive.length > 0) return PositionState.Challenged;
	if (p.start * 1000 > Date.now()) return PositionState.New;
	if (p.cooldown * 1000 > Date.now()) return PositionState.Cooldown;
	if (maturity < 7) return maturity > 0 ? PositionState.Expiring : PositionState.Expired;
	return PositionState.Open;
}

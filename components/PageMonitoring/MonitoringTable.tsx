import TableHeadSearchable, { FilterOption } from "../Table/TableHeadSearchable";
import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableRowEmpty from "../Table/TableRowEmpty";
import { ChallengeQuery, PositionQuery, PriceQuery } from "@frankencoin/api";
import { usePositionIndex, usePrices } from "@data";
import { useChallengesByPosition, zchfOf } from "../../data/auction";
import { Address, erc20Abi, formatUnits, zeroAddress } from "viem";
import MonitoringRow from "./MonitoringRow";
import { useTableSort } from "@components/DataTable";
import { useMemo, useState } from "react";
import { useConnection, useReadContracts } from "wagmi";
import { ALL_CATEGORIES, CollateralCategory, collateralMatchesCategories, normalizeAddress } from "@utils";

const FILTER_OPTIONS: FilterOption[] = ALL_CATEGORIES.map((c) => ({ label: c, value: c }));
const HEADERS: string[] = ["Collateral", "Price", "Health", "Challenged", "Expiration"];

type SortColumn = { header: string; sort: (a: PositionQuery, b: PositionQuery) => number };

const STATE_CATEGORIES = ["At Risk", "Challenged", "Healthy"];

export default function MonitoringTable() {
	const [searchQuery, setSearchQuery] = useState<string>("");
	const [activeCategories, setActiveCategories] = useState<string[]>([]);
	const [activeCustomCategories, setActiveCustomCategories] = useState<string[]>([]);
	const [inMyWallet, setInMyWallet] = useState<boolean>(false);

	const { address: walletAddress } = useConnection();

	const { open: openPositions } = usePositionIndex();
	const challenges = useChallengesByPosition();
	const coingecko = usePrices();

	const uniqueCollaterals = useMemo(
		() => [...new Set(openPositions.map((p) => normalizeAddress(p.collateral)))],
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[openPositions.map((p) => p.collateral).join(",")]
	);

	const { data: balanceResults } = useReadContracts({
		contracts: uniqueCollaterals.map((addr) => ({
			address: addr,
			abi: erc20Abi,
			functionName: "balanceOf" as const,
			args: [walletAddress ?? zeroAddress],
		})),
		query: { enabled: !!walletAddress && inMyWallet },
	});

	const walletBalanceMap = useMemo(() => {
		const map: Record<string, bigint> = {};
		uniqueCollaterals.forEach((addr, i) => {
			map[addr] = (balanceResults?.[i]?.result as bigint | undefined) ?? 0n;
		});
		return map;
	}, [uniqueCollaterals, balanceResults]);

	const filteredList = useMemo(() => {
		return openPositions.filter((pos) => {
			if (searchQuery) {
				const q = searchQuery.toLowerCase();
				if (!pos.collateralName.toLowerCase().includes(q) && !pos.collateralSymbol.toLowerCase().includes(q)) return false;
			}
			if (
				activeCategories.length > 0 &&
				!collateralMatchesCategories(normalizeAddress(pos.collateral), activeCategories as CollateralCategory[])
			)
				return false;
			if (inMyWallet && walletAddress && (walletBalanceMap[normalizeAddress(pos.collateral)] ?? 0n) === 0n) return false;
			if (activeCustomCategories.length > 0) {
				const collTokenPrice = coingecko[normalizeAddress(pos.collateral)]?.price?.usd ?? 0;
				const zchfPrice = coingecko[zchfOf(pos.chainId)]?.price?.usd || 1;
				const liquidationZCHF = parseInt(pos.price) / 10 ** (36 - pos.collateralDecimals);
				const liquidationPct = liquidationZCHF > 0 ? (collTokenPrice / zchfPrice / liquidationZCHF) * 100 : 0;
				const positionChallenges = challenges[normalizeAddress(pos.position)] ?? [];
				const hasActiveChallenges = positionChallenges.some((ch: ChallengeQuery) => ch.status === "Active");
				const isAtRisk = liquidationPct < 110;
				const isChallenged = hasActiveChallenges;
				const isHealthy = liquidationPct > 120 && !hasActiveChallenges;
				const matches = activeCustomCategories.some((s) => {
					if (s === "At Risk") return isAtRisk;
					if (s === "Challenged") return isChallenged;
					if (s === "Healthy") return isHealthy;
					return false;
				});
				if (!matches) return false;
			}
			return true;
		});
	}, [
		openPositions,
		searchQuery,
		activeCategories,
		activeCustomCategories,
		inMyWallet,
		walletAddress,
		walletBalanceMap,
		coingecko,
		challenges,
	]);

	const columns: SortColumn[] = [
		{ header: "Collateral", sort: (a, b) => collateralValue(a, coingecko) - collateralValue(b, coingecko) },
		{ header: "Price", sort: (a, b) => liquidationPrice(a) - liquidationPrice(b) },
		{ header: "Health", sort: (a, b) => health(a, coingecko) - health(b, coingecko) },
		{ header: "Challenged", sort: (a, b) => challengedRatio(a, challenges) - challengedRatio(b, challenges) },
		{ header: "Expiration", sort: (a, b) => a.expiration - b.expiration },
	];
	const { sorted: list, tab, reverse, onSort } = useTableSort(filteredList, columns, "Health", true);

	return (
		<Table>
			<TableHeadSearchable
				headers={HEADERS}
				tab={tab}
				reverse={reverse}
				tabOnChange={onSort}
				actionCol
				searchPlaceholder="Search Positions"
				searchValue={searchQuery}
				onSearchChange={setSearchQuery}
				hideMyWallet={!walletAddress}
				inMyWallet={inMyWallet}
				onInMyWalletChange={setInMyWallet}
				filterOptions={FILTER_OPTIONS}
				activeFilters={activeCategories}
				onFiltersChange={setActiveCategories}
				customCategories={STATE_CATEGORIES}
				activeCustomCategories={activeCustomCategories}
				onCustomCategoriesChange={setActiveCustomCategories}
			/>
			<TableBody>
				{list.length == 0 ? (
					<TableRowEmpty>{"There are no active positions."}</TableRowEmpty>
				) : (
					list.map((pos) => <MonitoringRow headers={HEADERS} tab={tab} position={pos} key={pos.position} />)
				)}
			</TableBody>
		</Table>
	);
}

function collateralValue(p: PositionQuery, prices: Record<Address, PriceQuery>): number {
	const size: number = parseFloat(formatUnits(BigInt(p.collateralBalance), p.collateralDecimals));
	const price: number = prices[normalizeAddress(p.collateral)]?.price?.chf ?? 0;
	return size * price;
}

function liquidationPrice(p: PositionQuery): number {
	return parseFloat(formatUnits(BigInt(p.price), 36 - p.collateralDecimals));
}

// market price relative to the liquidation price
function health(p: PositionQuery, prices: Record<Address, PriceQuery>): number {
	const liqPrice = liquidationPrice(p);
	const price: number = prices[normalizeAddress(p.collateral)]?.price?.chf ?? 0;
	return liqPrice > 0 ? price / liqPrice : 0;
}

// share of the collateral that is in active challenges
function challengedRatio(p: PositionQuery, challenges: Record<Address, ChallengeQuery[]>): number {
	const size: number = parseFloat(formatUnits(BigInt(p.collateralBalance), p.collateralDecimals));
	const active = (challenges[normalizeAddress(p.position)] || []).filter((c) => c.status === "Active");
	const challenged = active.reduce<number>((n, c) => {
		const _size: number = parseFloat(formatUnits(BigInt(c.size.toString()), p.collateralDecimals));
		const _filled: number = parseFloat(formatUnits(BigInt(c.filledSize.toString()), p.collateralDecimals));
		return n + _size - _filled;
	}, 0);
	return size > 0 ? challenged / size : 0;
}

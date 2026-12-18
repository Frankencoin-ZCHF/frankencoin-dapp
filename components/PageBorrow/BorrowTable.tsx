import BorrowRow from "./BorrowRow";
import TableHeadSearchable, { FilterOption } from "../Table/TableHeadSearchable";
import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableRowEmpty from "../Table/TableRowEmpty";
import { PositionQuery, PriceQuery } from "@frankencoin/api";
import { usePrices } from "@data";
import { Address, erc20Abi, formatUnits, zeroAddress } from "viem";
import { mainnet } from "viem/chains";
import { useMemo, useState } from "react";
import { useTableSort } from "@components/DataTable";
import { useConnection, useReadContracts } from "wagmi";
import { ALL_CATEGORIES, CollateralCategory, collateralMatchesCategories, normalizeAddress } from "@utils";
import { useBorrowPositions, useSwapCHFAUStats, SwapVCHFStatsReturn } from "@hooks";

const HEADERS: string[] = ["Collateral", "Loan-to-Value", "Interest", "Maturity"];

type SortColumn = { header: string; sort: (a: PositionQuery, b: PositionQuery) => number };

const FILTER_OPTIONS: FilterOption[] = ALL_CATEGORIES.map((c) => ({ label: c, value: c }));

export default function BorrowTable() {
	const [searchQuery, setSearchQuery] = useState<string>("");
	const [activeCategories, setActiveCategories] = useState<string[]>([]);
	const [inMyWallet, setInMyWallet] = useState<boolean>(false);

	const { address: walletAddress } = useConnection();
	const chfauBridge = useSwapCHFAUStats();
	const { uniqueByCollateral, sortedByCollateral } = useBorrowPositions();

	const coingecko = usePrices();

	const uniquePositions: PositionQuery[] = Object.values(uniqueByCollateral);

	const bridgeMap: Record<string, SwapVCHFStatsReturn> = {
		[normalizeAddress(chfauBridge.bridgeAddress)]: chfauBridge,
	};

	const totalDebtByCollateral = useMemo(() => {
		const map: Record<string, number> = {};
		for (const [coll, positions] of Object.entries(sortedByCollateral)) {
			map[normalizeAddress(coll as Address)] = positions.reduce(
				(sum, p) => sum + (Number(p.minted) * (1_000_000 - p.reserveContribution)) / 1_000_000,
				0
			);
		}
		return map;
	}, [sortedByCollateral]);

	const allPositions: PositionQuery[] = [...uniquePositions, chfauBridge.asBorrowPosition];

	// Wallet balances, shown per row and used by the "In my wallet" toggle
	const uniqueCollaterals = useMemo(
		() => [...new Set(allPositions.map((p) => normalizeAddress(p.collateral)))],
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[allPositions.map((p) => p.collateral).join(",")]
	);

	const { data: balanceResults } = useReadContracts({
		contracts: uniqueCollaterals.map((addr) => ({
			address: addr,
			chainId: mainnet.id,
			abi: erc20Abi,
			functionName: "balanceOf" as const,
			args: [walletAddress ?? zeroAddress],
		})),
		query: { enabled: !!walletAddress },
	});

	const walletBalanceMap = useMemo(() => {
		const map: Record<string, bigint> = {};
		uniqueCollaterals.forEach((addr, i) => {
			map[addr] = (balanceResults?.[i]?.result as bigint | undefined) ?? 0n;
		});
		return map;
	}, [uniqueCollaterals, balanceResults]);

	const filteredList = useMemo(() => {
		return allPositions.filter((pos) => {
			const addr = normalizeAddress(pos.collateral);
			if (searchQuery) {
				const q = searchQuery.toLowerCase();
				if (!pos.collateralName.toLowerCase().includes(q) && !pos.collateralSymbol.toLowerCase().includes(q)) return false;
			}
			if (activeCategories.length > 0 && !collateralMatchesCategories(addr, activeCategories as CollateralCategory[])) return false;
			if (inMyWallet && walletAddress && (walletBalanceMap[addr] ?? 0n) === 0n) return false;
			return true;
		});
	}, [allPositions, searchQuery, activeCategories, inMyWallet, walletAddress, walletBalanceMap]);

	const columns: SortColumn[] = [
		{
			// total debt across all positions per collateral
			header: "Collateral",
			sort: (a, b) =>
				(totalDebtByCollateral[normalizeAddress(a.collateral)] ?? 0) - (totalDebtByCollateral[normalizeAddress(b.collateral)] ?? 0),
		},
		{
			// nominal LTV = liquidation price / market price
			header: "Loan-to-Value",
			sort: (a, b) => nominalLtv(a, coingecko) - nominalLtv(b, coingecko),
		},
		{ header: "Interest", sort: (a, b) => effectiveInterest(a) - effectiveInterest(b) },
		{ header: "Maturity", sort: (a, b) => a.expiration - b.expiration },
	];
	const { sorted: list, tab, reverse, onSort } = useTableSort(filteredList, columns, "Collateral");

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
			/>
			<TableBody>
				{list.length == 0 ? (
					<TableRowEmpty>
						{!walletAddress ? "There are no other positions yet." : "You don't have any available collaterals in your wallet."}
					</TableRowEmpty>
				) : (
					list.map((pos, idx) => (
						<BorrowRow
							headers={HEADERS}
							tab={tab}
							position={pos}
							bridgeStats={bridgeMap[normalizeAddress(pos.position)]}
							hideMyWallet={!walletAddress}
							walletBalance={walletBalanceMap}
							key={`BorrowRow_${pos.position || idx}`}
						/>
					))
				)}
			</TableBody>
		</Table>
	);
}

function nominalLtv(p: PositionQuery, prices: Record<Address, PriceQuery>): number {
	const liqPrice: number = parseFloat(formatUnits(BigInt(p.price), 36 - p.collateralDecimals));
	const price: number = prices[normalizeAddress(p.collateral)]?.price?.chf || 1;
	return liqPrice / price;
}

// interest relative to the part of the loan that is paid out, interest / (1 - reserve)
function effectiveInterest(p: PositionQuery): number {
	const r: number = p.reserveContribution / 1000000;
	const i: number = p.annualInterestPPM / 1000000;
	return (i / (1 - r)) * 1000000;
}

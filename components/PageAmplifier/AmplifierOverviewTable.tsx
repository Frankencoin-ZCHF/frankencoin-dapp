import { useState } from "react";
import Table from "@components/Table";
import TableBody from "@components/Table/TableBody";
import TableHeadSearchable from "@components/Table/TableHeadSearchable";
import TableRowEmpty from "@components/Table/TableRowEmpty";
import { Column, useTableSort } from "@components/DataTable";
import AmplifierOverviewRow from "./AmplifierOverviewRow";
import { AmplifierOverview, useAmplifierOverviews } from "../../hooks/useAmplifier";
import {
	AMPLIFIER_CHAIN_OPTIONS,
	AMPLIFIER_STATES,
	KNOWN_AMPLIFIERS,
	KnownAmplifier,
	amplifierState,
	getAmplifierChain,
} from "../../utils/amplifierConstants";
import { isDateExpired } from "@utils";

type Entry = {
	amplifier: KnownAmplifier;
	overview: AmplifierOverview;
	pair: string;
	chain: string;
	state: string;
};

const descending = (a: bigint, b: bigint) => (b > a ? 1 : b < a ? -1 : 0);

// useTableSort compares (b, a) to sort descending first, so these mirror the old order: Pool and Chain a-z, Expiration soonest first, amounts largest first.
const COLUMNS: Pick<Column<Entry>, "header" | "sort">[] = [
	{ header: "Pool", sort: (a, b) => b.pair.localeCompare(a.pair) },
	{ header: "Chain", sort: (a, b) => b.chain.localeCompare(a.chain) },
	{ header: "Expiration", sort: (a, b) => descending(a.overview.expiration, b.overview.expiration) },
	{ header: "Borrowed", sort: (a, b) => descending(b.overview.totalBorrowed, a.overview.totalBorrowed) },
	{ header: "Limit", sort: (a, b) => descending(b.overview.limit, a.overview.limit) },
];
const HEADERS = COLUMNS.map((c) => c.header);

export default function AmplifierOverviewTable() {
	const [searchQuery, setSearchQuery] = useState<string>("");
	const [activeChains, setActiveChains] = useState<string[]>([]);
	const [activeStates, setActiveStates] = useState<string[]>([]);
	const overviews = useAmplifierOverviews(KNOWN_AMPLIFIERS);

	// expired amplifiers with nothing borrowed are history and not worth a row
	const rows = KNOWN_AMPLIFIERS.map((amplifier, i) => ({ amplifier, overview: overviews[i] })).filter(({ overview }) => {
		if (overview.isLoading || overview.invalid) return true;
		const expired = overview.expiration > 0n && isDateExpired(overview.expiration);
		return !(expired && overview.totalBorrowed === 0n);
	});

	const entries: Entry[] = rows.map((row) => ({
		...row,
		pair: `${row.overview.zchfSymbol} / ${row.overview.usdSymbol}`,
		chain: getAmplifierChain(row.amplifier.chainId).name,
		state: amplifierState(row.overview.expiration),
	}));

	const query = searchQuery.trim().toLowerCase();
	const list = entries.filter(({ amplifier, pair, chain, state }) => {
		if (activeChains.length > 0 && !activeChains.includes(chain)) return false;
		if (activeStates.length > 0 && !activeStates.includes(state)) return false;
		return !query || [pair, chain, amplifier.address].some((v) => v.toLowerCase().includes(query));
	});

	const { sorted, tab, reverse, onSort } = useTableSort(list, COLUMNS, "Borrowed");

	return (
		<Table>
			<TableHeadSearchable
				headers={HEADERS}
				tab={tab}
				reverse={reverse}
				tabOnChange={onSort}
				actionCol
				searchPlaceholder="Search by pair, chain or address"
				searchValue={searchQuery}
				onSearchChange={setSearchQuery}
				hideMyWallet
				inMyWallet={false}
				onInMyWalletChange={() => {}}
				filterOptionsTitle="Chain"
				filterOptions={AMPLIFIER_CHAIN_OPTIONS}
				activeFilters={activeChains}
				onFiltersChange={setActiveChains}
				customCategories={Object.values(AMPLIFIER_STATES)}
				customCategoriesTitle="State"
				activeCustomCategories={activeStates}
				onCustomCategoriesChange={setActiveStates}
			/>
			<TableBody>
				{sorted.length == 0 ? (
					<TableRowEmpty>
						{rows.length > 0 ? "No amplifiers match your search." : "There are no active amplifiers."}
					</TableRowEmpty>
				) : (
					sorted.map(({ amplifier, overview }) => (
						<AmplifierOverviewRow
							key={`${amplifier.chainId}-${amplifier.address}`}
							headers={HEADERS}
							tab={tab}
							amplifier={amplifier}
							overview={overview}
						/>
					))
				)}
			</TableBody>
		</Table>
	);
}

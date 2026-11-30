import { useState } from "react";
import Table from "@components/Table";
import TableBody from "@components/Table/TableBody";
import TableHeadSearchable from "@components/Table/TableHeadSearchable";
import TableRowEmpty from "@components/Table/TableRowEmpty";
import AmplifierOverviewRow from "./AmplifierOverviewRow";
import { useAmplifierOverviews } from "../../hooks/useAmplifier";
import {
	AMPLIFIER_CHAIN_OPTIONS,
	AMPLIFIER_STATES,
	KNOWN_AMPLIFIERS,
	amplifierState,
	getAmplifierChain,
} from "../../utils/amplifierConstants";
import { isDateExpired } from "@utils";

export default function AmplifierOverviewTable() {
	const headers = ["Pool", "Chain", "Expiration", "Borrowed", "Limit"];
	const [tab, setTab] = useState<string>(headers[3]);
	const [reverse, setReverse] = useState<boolean>(false);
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

	const entries = rows.map((row) => ({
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

	const descending = (a: bigint, b: bigint) => (b > a ? 1 : b < a ? -1 : 0);
	list.sort((a, b) => {
		if (tab === headers[0]) return a.pair.localeCompare(b.pair);
		if (tab === headers[1]) return a.chain.localeCompare(b.chain);
		if (tab === headers[2]) return descending(b.overview.expiration, a.overview.expiration); // soonest first
		if (tab === headers[3]) return descending(a.overview.totalBorrowed, b.overview.totalBorrowed);
		return descending(a.overview.limit, b.overview.limit);
	});
	if (reverse) list.reverse();

	const handleTabOnChange = (e: string) => {
		if (tab === e) {
			setReverse(!reverse);
		} else {
			setReverse(false);
			setTab(e);
		}
	};

	return (
		<Table>
			<TableHeadSearchable
				headers={headers}
				tab={tab}
				reverse={reverse}
				tabOnChange={handleTabOnChange}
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
				{list.length == 0 ? (
					<TableRowEmpty>
						{rows.length > 0 ? "No amplifiers match your search." : "There are no active amplifiers."}
					</TableRowEmpty>
				) : (
					list.map(({ amplifier, overview }) => (
						<AmplifierOverviewRow
							key={`${amplifier.chainId}-${amplifier.address}`}
							headers={headers}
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

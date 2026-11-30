import { useState } from "react";
import { useRouter } from "next/router";
import { useConnection } from "wagmi";
import { Address, isAddress } from "viem";
import Table from "@components/Table";
import TableBody from "@components/Table/TableBody";
import TableHeadSearchable from "@components/Table/TableHeadSearchable";
import TableRowEmpty from "@components/Table/TableRowEmpty";
import MyPositionsAmplifiedRow from "./MyPositionsAmplifiedRow";
import { useOwnedAmplifiedPositions } from "../../hooks/useAmplifiedPositions";
import { useAmplifierOverviews } from "../../hooks/useAmplifier";
import {
	AMPLIFIER_CHAIN_OPTIONS,
	AMPLIFIER_STATES,
	KNOWN_AMPLIFIERS,
	amplifierPageLink,
	amplifierState,
	getAmplifierChain,
} from "../../utils/amplifierConstants";

// unlike the states, this option does not narrow the list but reveals rows which are hidden by default
const SHOW_ZERO_BORROWED = "Show Zero Borrowed";
const FILTER_CATEGORIES = [...Object.values(AMPLIFIER_STATES), SHOW_ZERO_BORROWED];

export default function MyPositionsAmplifiedTable() {
	const headers = ["Position", "Chain", "Expiration", "Borrowed"];
	const [tab, setTab] = useState<string>(headers[2]);
	const [reverse, setReverse] = useState<boolean>(false);
	const [searchQuery, setSearchQuery] = useState<string>("");
	const [activeChains, setActiveChains] = useState<string[]>([]);
	const [activeStates, setActiveStates] = useState<string[]>([]);
	const router = useRouter();
	const paramAddr = router.query.address as string;
	const overwrite: Address | undefined = paramAddr && isAddress(paramAddr) ? paramAddr : undefined;
	const { address } = useConnection();
	const account = overwrite ?? address;

	const overviews = useAmplifierOverviews(KNOWN_AMPLIFIERS);
	const { positions, isLoading, error } = useOwnedAmplifiedPositions(KNOWN_AMPLIFIERS, account);

	const entries = positions.map((position) => {
		const amplifier = KNOWN_AMPLIFIERS[position.amplifierIndex];
		const overview = overviews[position.amplifierIndex];
		return {
			position,
			amplifier,
			overview,
			pair: `${overview.zchfSymbol} / ${overview.usdSymbol}`,
			chain: getAmplifierChain(amplifier.chainId).name,
			state: amplifierState(overview.expiration),
		};
	});

	const query = searchQuery.trim().toLowerCase();
	const showZeroBorrowed = activeStates.includes(SHOW_ZERO_BORROWED);
	const selectedStates = activeStates.filter((s) => s !== SHOW_ZERO_BORROWED);
	const matches = entries.filter(({ position, amplifier, pair, chain, state }) => {
		if (activeChains.length > 0 && !activeChains.includes(chain)) return false;
		if (selectedStates.length > 0 && !selectedStates.includes(state)) return false;
		return !query || [pair, chain, position.address, amplifier.address].some((v) => v.toLowerCase().includes(query));
	});

	const list = matches.filter(({ position }) => showZeroBorrowed || position.borrowed > 0n);

	list.sort((a, b) => {
		if (tab === headers[0]) return a.pair.localeCompare(b.pair);
		if (tab === headers[1]) return a.chain.localeCompare(b.chain);
		if (tab === headers[2]) return Number(a.overview.expiration - b.overview.expiration); // soonest first
		return b.position.borrowed > a.position.borrowed ? 1 : b.position.borrowed < a.position.borrowed ? -1 : 0;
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

	const emptyText = () => {
		if (matches.length > 0) return `Positions with zero borrowed are hidden. Select "${SHOW_ZERO_BORROWED}" in the filter to see them.`;
		if (positions.length > 0) return "No positions match your search.";
		if (account && isLoading) return "Loading amplified positions...";
		return (account && error) || "You do not have any amplified positions yet.";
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
				customCategories={FILTER_CATEGORIES}
				customCategoriesTitle="State"
				activeCustomCategories={activeStates}
				onCustomCategoriesChange={setActiveStates}
			/>
			<TableBody>
				{list.length == 0 ? (
					<TableRowEmpty>{emptyText()}</TableRowEmpty>
				) : (
					<>
						{list.map(({ position, amplifier, overview }) => (
							<MyPositionsAmplifiedRow
								key={`${amplifier.chainId}-${position.address}`}
								headers={headers}
								tab={tab}
								position={position}
								chainId={amplifier.chainId}
								overview={overview}
								// keep the public view when looking at someone else's positions
								link={`${amplifierPageLink(amplifier)}${overwrite ? `&address=${overwrite}` : ""}`}
							/>
						))}
					</>
				)}
				{error && positions.length > 0 ? <TableRowEmpty>{error}</TableRowEmpty> : <></>}
			</TableBody>
		</Table>
	);
}

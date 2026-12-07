import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import { useConnection } from "wagmi";
import { Address, formatUnits, isAddress } from "viem";
import Table from "@components/Table";
import TableBody from "@components/Table/TableBody";
import TableHeadSearchable from "@components/Table/TableHeadSearchable";
import TableRowEmpty from "@components/Table/TableRowEmpty";
import MyPositionsAmplifiedRow from "./MyPositionsAmplifiedRow";
import { useOwnedAmplifiedPositions } from "../../hooks/useAmplifiedPositions";
import { useAmplifierOverviews } from "../../hooks/useAmplifier";
import {
	AMPLIFIER_CHAIN_OPTIONS,
	AMPLIFIER_PRICE_BASE_KEY,
	AMPLIFIER_STATES,
	KNOWN_AMPLIFIERS,
	amplifierPageLink,
	amplifierState,
	getAmplifierChain,
} from "../../utils/amplifierConstants";
import { tickToUsdPerZchf } from "../../utils/dexLiquidity";
import { getAmountsForLiquidity, getSqrtRatioAtTick } from "../../utils/uniswapV3Math";

// unlike the states, this option does not narrow the list but reveals rows which are hidden by default
const SHOW_EMPTY = "Show Empty Positions";
const FILTER_CATEGORIES = [...Object.values(AMPLIFIER_STATES), SHOW_EMPTY];

export default function MyPositionsAmplifiedTable() {
	const headers = ["Assets", "Chain", "Price Range", "Borrowed"];
	const [tab, setTab] = useState<string>(headers[3]);
	const [reverse, setReverse] = useState<boolean>(false);
	const [searchQuery, setSearchQuery] = useState<string>("");
	const [activeChains, setActiveChains] = useState<string[]>([]);
	const [activeStates, setActiveStates] = useState<string[]>([]);
	const router = useRouter();
	const paramAddr = router.query.address as string;
	const overwrite: Address | undefined = paramAddr && isAddress(paramAddr) ? paramAddr : undefined;
	const { address } = useConnection();
	const account = overwrite ?? address;

	// prices are shown in the orientation chosen on the amplifier page
	const [inverted, setInverted] = useState(false);
	useEffect(() => {
		setInverted(localStorage.getItem(AMPLIFIER_PRICE_BASE_KEY) === "USD");
	}, []);

	const overviews = useAmplifierOverviews(KNOWN_AMPLIFIERS);
	const { positions, isLoading, error } = useOwnedAmplifiedPositions(KNOWN_AMPLIFIERS, account);

	const entries = positions.map((position) => {
		const amplifier = KNOWN_AMPLIFIERS[position.amplifierIndex];
		const overview = overviews[position.amplifierIndex];
		// unknown until the decimals of the dollar token are loaded
		const prices =
			overview.usdDecimals > 0
				? [position.tickLow, position.tickHigh].map((tick) => {
						const usdPerZchf = tickToUsdPerZchf(tick, overview.zchfIsToken0, overview.usdDecimals);
						return inverted ? usdPerZchf : 1 / usdPerZchf;
				  })
				: undefined;
		// what the position holds at the current price, and its total value in ZCHF for sorting
		let holdings: { usd: number; zchf: number; value: number } | undefined;
		if (overview.usdDecimals > 0 && overview.sqrtPriceX96 > 0n) {
			const amounts = getAmountsForLiquidity(
				overview.sqrtPriceX96,
				getSqrtRatioAtTick(position.tickLow),
				getSqrtRatioAtTick(position.tickHigh),
				position.liquidity,
				false
			);
			const usd = Number(formatUnits(overview.zchfIsToken0 ? amounts.amount1 : amounts.amount0, overview.usdDecimals));
			const zchf = Number(formatUnits(overview.zchfIsToken0 ? amounts.amount0 : amounts.amount1, 18));
			const currentTick = Math.log(Number(overview.sqrtPriceX96) / 2 ** 96) / Math.log(Math.sqrt(1.0001));
			const usdPerZchf = tickToUsdPerZchf(currentTick, overview.zchfIsToken0, overview.usdDecimals);
			holdings = { usd, zchf, value: zchf + usd / usdPerZchf };
		}
		return {
			position,
			holdings,
			range: prices && { low: Math.min(...prices), high: Math.max(...prices) },
			priceUnit: inverted ? `${overview.usdSymbol}/${overview.zchfSymbol}` : `${overview.zchfSymbol}/${overview.usdSymbol}`,
			amplifier,
			overview,
			pair: `${overview.zchfSymbol} / ${overview.usdSymbol}`,
			chain: getAmplifierChain(amplifier.chainId).name,
			state: amplifierState(overview.expiration),
		};
	});

	const query = searchQuery.trim().toLowerCase();
	const showEmpty = activeStates.includes(SHOW_EMPTY);
	const selectedStates = activeStates.filter((s) => s !== SHOW_EMPTY);
	const matches = entries.filter(({ position, amplifier, pair, chain, state }) => {
		if (activeChains.length > 0 && !activeChains.includes(chain)) return false;
		if (selectedStates.length > 0 && !selectedStates.includes(state)) return false;
		return !query || [pair, chain, position.address, amplifier.address].some((v) => v.toLowerCase().includes(query));
	});

	const list = matches.filter(({ position }) => showEmpty || position.borrowed > 0n || position.liquidity > 0n);

	list.sort((a, b) => {
		if (tab === headers[0]) return (b.holdings?.value ?? 0) - (a.holdings?.value ?? 0); // largest first
		if (tab === headers[1]) return a.chain.localeCompare(b.chain);
		if (tab === headers[2]) return (a.range?.low ?? 0) - (b.range?.low ?? 0); // lowest first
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
		if (matches.length > 0) return `Empty positions are hidden. Select "${SHOW_EMPTY}" in the filter to see them.`;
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
						{list.map(({ position, amplifier, overview, holdings, range, priceUnit }) => (
							<MyPositionsAmplifiedRow
								key={`${amplifier.chainId}-${position.address}`}
								headers={headers}
								tab={tab}
								position={position}
								chainId={amplifier.chainId}
								overview={overview}
								holdings={holdings}
								range={range}
								priceUnit={priceUnit}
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

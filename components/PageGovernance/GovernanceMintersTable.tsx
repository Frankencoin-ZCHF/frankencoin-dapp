import TableHeader from "../Table/TableHead";
import TableHeadSearchable, { FilterOption } from "../Table/TableHeadSearchable";
import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableRowEmpty from "../Table/TableRowEmpty";
import { useMinters } from "@data";
import { MinterQuery } from "@frankencoin/api";
import { useMemo, useState } from "react";
import { useTableSort } from "@components/DataTable";
import { ChainId, SupportedChainsMap } from "@frankencoin/zchf";
import GovernanceMintersRow from "./GovernanceMintersRow";

interface Props {
	length?: number | undefined;
	searchable?: boolean;
}

enum MinterState {
	Vetoed,
	Passed,
	Pending,
}

const STATE_LABEL: Record<MinterState, string> = {
	[MinterState.Vetoed]: "Vetoed",
	[MinterState.Passed]: "Passed",
	[MinterState.Pending]: "Pending",
};

const STATE_OPTIONS: FilterOption[] = [MinterState.Pending, MinterState.Passed, MinterState.Vetoed].map((state) => ({
	label: STATE_LABEL[state],
	value: String(state),
}));

function minterState(m: MinterQuery): MinterState {
	const vetoUntil = (m.applyDate + m.applicationPeriod) * 1000;
	if (m.vetor) return MinterState.Vetoed;
	return Date.now() > vetoUntil ? MinterState.Passed : MinterState.Pending;
}

const chainName = (chainId: number): string => SupportedChainsMap[chainId as ChainId]?.name ?? String(chainId);

export default function GovernanceMintersTable({ length, searchable }: Props) {
	const headers: string[] = ["Date", "Minter", "Chain", "Comment", "State"];

	const [searchQuery, setSearchQuery] = useState<string>("");
	const [activeStates, setActiveStates] = useState<string[]>([]);
	const [activeChains, setActiveChains] = useState<string[]>([]);

	const minters = useMinters();

	// chains that actually have modules, so every filter option returns something
	const chainOptions = useMemo(() => Array.from(new Set(minters.map((m) => chainName(m.chainId)))).sort(), [minters]);

	const filtered = searchable
		? minters.filter((m) => {
				if (activeStates.length > 0 && !activeStates.includes(String(minterState(m)))) return false;
				if (activeChains.length > 0 && !activeChains.includes(chainName(m.chainId))) return false;
				const q = searchQuery.trim().toLowerCase();
				if (!q) return true;
				return [m.minter, m.applyMessage, chainName(m.chainId), STATE_LABEL[minterState(m)]].some((v) =>
					(v ?? "").toLowerCase().includes(q)
				);
		  })
		: minters;

	// compare(a, b) is "ascending", the table starts with the descending order
	const columns = [
		{ header: headers[0], sort: (a: MinterQuery, b: MinterQuery) => a.applyDate - b.applyDate },
		{ header: headers[1], sort: (a: MinterQuery, b: MinterQuery) => b.minter.localeCompare(a.minter) },
		{ header: headers[2], sort: (a: MinterQuery, b: MinterQuery) => a.chainId - b.chainId },
		{ header: headers[3], sort: (a: MinterQuery, b: MinterQuery) => b.applyMessage.localeCompare(a.applyMessage) },
		{ header: headers[4], sort: (a: MinterQuery, b: MinterQuery) => minterState(a) - minterState(b) || a.applyDate - b.applyDate },
	];
	const { sorted: list, tab, reverse, onSort: handleTabOnChange } = useTableSort(filtered.slice(0, length), columns, headers[4]);

	return (
		<Table>
			{searchable ? (
				<TableHeadSearchable
					headers={headers}
					tab={tab}
					reverse={reverse}
					tabOnChange={handleTabOnChange}
					actionCol
					searchPlaceholder="Search by address, comment, chain or state"
					searchValue={searchQuery}
					onSearchChange={setSearchQuery}
					hideMyWallet
					inMyWallet={false}
					onInMyWalletChange={() => {}}
					filterOptionsTitle="State"
					filterOptions={STATE_OPTIONS}
					activeFilters={activeStates}
					onFiltersChange={setActiveStates}
					customCategories={chainOptions}
					customCategoriesTitle="Chain"
					activeCustomCategories={activeChains}
					onCustomCategoriesChange={setActiveChains}
				/>
			) : (
				<TableHeader headers={headers} tab={tab} reverse={reverse} tabOnChange={handleTabOnChange} actionCol />
			)}
			<TableBody>
				{list.length == 0 ? (
					<TableRowEmpty>
						{searchable && minters.length > 0 ? "No modules match your search." : "There are no proposals yet."}
					</TableRowEmpty>
				) : (
					list.map((m, idx) => (
						<GovernanceMintersRow
							key={`${m.chainId}:${m.minter}` || `GovernanceMintersRow_${idx}`}
							headers={headers}
							tab={tab}
							minter={m}
						/>
					))
				)}
			</TableBody>
		</Table>
	);
}

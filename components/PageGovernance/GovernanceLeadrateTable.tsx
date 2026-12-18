import TableHeader from "../Table/TableHead";
import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableRowEmpty from "../Table/TableRowEmpty";
import { useTableSort } from "@components/DataTable";
import { useLeadrateModules } from "@data";
import GovernanceLeadrateRow, { LeadrateProposedOpen, toOpenProposal } from "./GovernanceLeadrateRow";
import { mainnet } from "viem/chains";

const HEADERS: string[] = ["Date", "Proposer", "Module", "Proposed Rate", "State"];

// Ready proposals (veto period over) rank above those with time left
const isReady = (l: LeadrateProposedOpen): number => (l.nextChange * 1000 - Date.now() > 0 ? 0 : 1);

// compare(a, b) is "ascending", the table starts with the descending order
const COLUMNS = [
	{ header: HEADERS[0], sort: (a: LeadrateProposedOpen, b: LeadrateProposedOpen) => a.details.created - b.details.created },
	{
		header: HEADERS[1],
		sort: (a: LeadrateProposedOpen, b: LeadrateProposedOpen) => b.details.proposer.localeCompare(a.details.proposer),
	},
	{ header: HEADERS[2] },
	{ header: HEADERS[3], sort: (a: LeadrateProposedOpen, b: LeadrateProposedOpen) => a.nextRate - b.nextRate },
	{ header: HEADERS[4], sort: (a: LeadrateProposedOpen, b: LeadrateProposedOpen) => isReady(a) - isReady(b) },
];

export default function GovernanceLeadrateTable() {
	const modules = useLeadrateModules();
	const open = modules.filter((m) => m.chainId === mainnet.id && m.open && m.proposal).map(toOpenProposal);
	const { sorted, tab, reverse, onSort } = useTableSort(open, COLUMNS);

	return (
		<Table>
			<TableHeader headers={HEADERS} tab={tab} reverse={reverse} tabOnChange={onSort} actionCol />
			<TableBody>
				{sorted.length == 0 ? (
					<TableRowEmpty>{"There are no open proposals."}</TableRowEmpty>
				) : (
					sorted.map((p) => (
						<GovernanceLeadrateRow
							headers={HEADERS}
							tab={tab}
							key={[p.details.chainId, p.details.module, p.details.created].join("-")}
							proposal={p}
						/>
					))
				)}
			</TableBody>
		</Table>
	);
}

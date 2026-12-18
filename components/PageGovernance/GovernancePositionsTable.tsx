import TableHeader from "../Table/TableHead";
import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableRowEmpty from "../Table/TableRowEmpty";
import { useTableSort } from "@components/DataTable";
import { usePositions, usePrices } from "@data";
import { PositionQuery } from "@frankencoin/api";
import GovernancePositionsRow from "./GovernancePositionsRow";

const HEADERS: string[] = ["Collateral", "Position", "Limit", "Interest", "Time Left"];
const SUB_HEADERS: string[] = ["", "Owner", "Reserve", "Maturity", "Auction duration"];

// compare(a, b) is "ascending", the table starts with the descending order
const COLUMNS = [
	{ header: HEADERS[0], sort: (a: PositionQuery, b: PositionQuery) => b.collateralName.localeCompare(a.collateralName) },
	{ header: HEADERS[1], sort: (a: PositionQuery, b: PositionQuery) => b.position.localeCompare(a.position) },
	{ header: HEADERS[2], sort: (a: PositionQuery, b: PositionQuery) => Number(BigInt(a.limitForClones) - BigInt(b.limitForClones)) },
	{ header: HEADERS[3], sort: (a: PositionQuery, b: PositionQuery) => a.annualInterestPPM - b.annualInterestPPM },
	{ header: HEADERS[4], sort: (a: PositionQuery, b: PositionQuery) => a.start - b.start },
];

export default function GovernancePositionsTable() {
	const positions = usePositions();
	const prices = usePrices();

	const matching = positions.filter((p) => !p.closed && !p.denied && p.start * 1000 > Date.now());
	const { sorted, tab, reverse, onSort } = useTableSort(matching, COLUMNS, HEADERS[4], true);

	return (
		<Table>
			<TableHeader headers={HEADERS} subHeaders={SUB_HEADERS} tab={tab} reverse={reverse} tabOnChange={onSort} actionCol />
			<TableBody>
				{sorted.length == 0 ? (
					<TableRowEmpty>
						If there are new positions with new parameters or a new type of collateral, they are shown here until they have
						passed the governance process.
					</TableRowEmpty>
				) : (
					sorted.map((pos) => (
						<GovernancePositionsRow
							key={pos.position}
							headers={HEADERS}
							subHeaders={SUB_HEADERS}
							tab={tab}
							position={pos}
							prices={prices}
						/>
					))
				)}
			</TableBody>
		</Table>
	);
}

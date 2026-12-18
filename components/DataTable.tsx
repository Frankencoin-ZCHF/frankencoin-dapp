import { ReactNode, useState } from "react";
import Table from "./Table";
import TableHeader from "./Table/TableHead";
import TableBody from "./Table/TableBody";
import TableRow from "./Table/TableRow";
import TableRowEmpty from "./Table/TableRowEmpty";

export type Column<T> = {
	/** Column title. Also the sort key and the label in the mobile layout, so it must be unique per table. */
	header: string;
	/** Content of the cell. */
	cell: (row: T) => ReactNode;
	/** Ascending comparator. Without it the column is not sortable. Tables sort descending first, like the old tables did. */
	sort?: (a: T, b: T) => number;
};

type Props<T> = {
	rows: T[];
	columns: Column<T>[];
	rowKey: (row: T) => string;
	/** Header of the column the table is sorted by first. Default: the first sortable column. */
	defaultSort?: string;
	/** Start in the reverse direction. */
	defaultReverse?: boolean;
	/** Show only the first n rows after sorting. */
	limit?: number;
	/** Shown when there are no rows. */
	empty?: string;
	/** Action area of a row (buttons), shown right of the cells on desktop and below them on mobile. */
	actions?: (row: T) => ReactNode;
	/** Full-width content below a row, e.g. a hint. */
	footer?: (row: T) => ReactNode;
	/** First cell is a plain cell on mobile as well (instead of the row title). */
	rawFirstCell?: boolean;
};

/**
 * Sortable list with a desktop table and a mobile card layout. Declare columns, the table does header,
 * sorting, empty state and mobile layout. Use this for every plain list; tables with filters can build on
 * `useTableSort` together with the `Table*` parts.
 */
export default function DataTable<T>({
	rows,
	columns,
	rowKey,
	defaultSort,
	defaultReverse = false,
	limit,
	empty = "There is nothing to show yet.",
	actions,
	footer,
	rawFirstCell = true,
}: Props<T>) {
	const headers = columns.map((c) => c.header);
	const { sorted, tab, reverse, onSort } = useTableSort(rows, columns, defaultSort, defaultReverse);
	const visible = limit ? sorted.slice(0, limit) : sorted;

	return (
		<Table>
			<TableHeader headers={headers} tab={tab} reverse={reverse} tabOnChange={onSort} actionCol={!!actions} />
			<TableBody>
				{visible.length === 0 ? (
					<TableRowEmpty>{empty}</TableRowEmpty>
				) : (
					visible.map((row) => (
						<TableRow
							key={rowKey(row)}
							headers={headers}
							tab={tab}
							rawHeader={rawFirstCell}
							actionCol={actions ? <>{actions(row)}</> : undefined}
							footer={footer?.(row)}
						>
							{columns.map((c) => (
								<div key={c.header} className="flex flex-col md:text-left max-md:text-right">
									{c.cell(row)}
								</div>
							))}
						</TableRow>
					))
				)}
			</TableBody>
		</Table>
	);
}

/**
 * Sort state of a table: click on a header sorts by it, a second click reverses. Returns the sorted rows
 * (a new array, memoized) and the props for `TableHeader`.
 */
export function useTableSort<T>(rows: T[], columns: Pick<Column<T>, "header" | "sort">[], defaultSort?: string, defaultReverse = false) {
	const [tab, setTab] = useState<string>(defaultSort ?? columns.find((c) => c.sort)?.header ?? columns[0]?.header ?? "");
	const [reverse, setReverse] = useState<boolean>(defaultReverse);

	// no memo: sort functions may read data outside of `rows` (prices, challenges), and a few hundred rows are cheap
	const column = columns.find((c) => c.header === tab);
	let sorted = rows;
	if (column?.sort) {
		const compare = column.sort;
		// descending first, as the tables always did; `reverse` flips to ascending
		sorted = [...rows].sort((a, b) => compare(b, a));
		if (reverse) sorted.reverse();
	}

	const onSort = (header: string) => {
		if (!columns.find((c) => c.header === header)?.sort) return;
		if (header === tab) setReverse(!reverse);
		else {
			setReverse(false);
			setTab(header);
		}
	};

	return { sorted, tab, reverse, onSort };
}

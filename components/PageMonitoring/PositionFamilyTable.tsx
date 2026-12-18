import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { formatUnits } from "viem";
import { PositionQuery } from "@frankencoin/api";
import Table from "@components/Table";
import TableHead from "@components/Table/TableHead";
import TableBody from "@components/Table/TableBody";
import TableRow from "@components/Table/TableRow";
import TableRowEmpty from "@components/Table/TableRowEmpty";
import AppLink from "@components/AppLink";
import { useTableSort } from "@components/DataTable";
import { usePositionIndex } from "@data";
import { formatCurrency, formatDate, normalizeAddress, shortenAddress } from "@utils";

const coll = (p: PositionQuery) => parseFloat(formatUnits(BigInt(p.collateralBalance), p.collateralDecimals));
const liq = (p: PositionQuery) => parseFloat(formatUnits(BigInt(p.price), 36 - p.collateralDecimals));

const COLUMNS: { header: string; sort: (a: PositionQuery, b: PositionQuery) => number }[] = [
	// the original leads, clones follow by age (this column sorts that way first)
	{
		header: "Position",
		sort: (a, b) => {
			if (a.isOriginal !== b.isOriginal) return a.isOriginal ? 1 : -1;
			return b.created - a.created;
		},
	},
	{ header: "Owner", sort: (a, b) => b.owner.localeCompare(a.owner) },
	{ header: "Minted", sort: (a, b) => Number(BigInt(a.minted) - BigInt(b.minted)) },
	{ header: "Collateral", sort: (a, b) => coll(a) - coll(b) },
	{ header: "Liq. Price", sort: (a, b) => liq(a) - liq(b) },
	{ header: "Expiration", sort: (a, b) => a.expiration - b.expiration },
];
const HEADERS = COLUMNS.map((c) => c.header);

interface Props {
	position: PositionQuery; // the position currently being viewed
}

export default function PositionFamilyTable({ position }: Props) {
	const router = useRouter();
	const { open: all } = usePositionIndex();

	// every position sharing this original, the original and the current position included
	const family = useMemo(() => {
		const original = normalizeAddress(position.original);
		return all.filter((p) => normalizeAddress(p.original) === original);
	}, [all, position.original]);

	const { sorted, tab, reverse, onSort } = useTableSort(family, COLUMNS, "Position");

	const current = normalizeAddress(position.position);

	return (
		<Table>
			<TableHead headers={HEADERS} tab={tab} reverse={reverse} tabOnChange={onSort} />
			<TableBody>
				{sorted.length === 0 ? (
					<TableRowEmpty>No related positions found.</TableRowEmpty>
				) : (
					sorted.map((p) => {
						const isCurrent = normalizeAddress(p.position) === current;

						return (
							<div key={p.position} onClick={isCurrent ? undefined : () => router.push(`/monitoring/${p.position}`)}>
								<TableRow headers={HEADERS} tab={tab} rawHeader={true} className={isCurrent ? "" : "cursor-pointer"}>
									{/* Position */}
									<div className="text-left font-bold text-md">
										{isCurrent ? (
											"Current position"
										) : (
											<div onClick={(e) => e.stopPropagation()}>
												<AppLink
													className="justify-start"
													label={shortenAddress(p.position)}
													href={`/monitoring/${p.position}`}
													external={false}
												/>
											</div>
										)}
									</div>

									{/* Owner */}
									<div className="text-right" onClick={(e) => e.stopPropagation()}>
										<AppLink
											label={shortenAddress(p.owner)}
											href={`/mypositions?address=${p.owner}`}
											external={false}
										/>
									</div>

									{/* Minted */}
									<div className="text-right">{formatCurrency(formatUnits(BigInt(p.minted), 18))} ZCHF</div>

									{/* Collateral */}
									<div className="text-right">
										{formatCurrency(formatUnits(BigInt(p.collateralBalance), p.collateralDecimals))}{" "}
										{p.collateralSymbol}
									</div>

									{/* Liq. Price */}
									<div className="text-right">
										{formatCurrency(formatUnits(BigInt(p.price), 36 - p.collateralDecimals))} ZCHF
									</div>

									{/* Expiration */}
									<div className={`text-right ${p.closed ? "text-text-subheader" : ""}`}>
										{p.closed ? "—" : formatDate(p.expiration)}
									</div>
								</TableRow>
							</div>
						);
					})
				)}
			</TableBody>
		</Table>
	);
}

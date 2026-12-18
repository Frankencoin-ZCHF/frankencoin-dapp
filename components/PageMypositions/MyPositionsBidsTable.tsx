import Table from "@components/Table";
import TableHeader from "@components/Table/TableHead";
import TableBody from "@components/Table/TableBody";
import TableRowEmpty from "@components/Table/TableRowEmpty";
import { useConnection } from "wagmi";
import { Address, formatUnits, zeroAddress } from "viem";
import { normalizeAddress } from "../../utils/format";
import { BidQuery, PositionQuery } from "@frankencoin/api";
import { useBids, usePositionIndex } from "@data";
import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import MyPositionsBidsRow from "./MyPositionsBidsRow";

export default function MyPositionsBidsTable() {
	const headers: string[] = ["Filled Size", "Price", "Bid Amount", "State"];
	const [tab, setTab] = useState<string>(headers[0]);
	const [reverse, setReverse] = useState<boolean>(false);
	const [list, setList] = useState<BidQuery[]>([]);

	const { byAddress: positions } = usePositionIndex();

	const router = useRouter();
	const overwrite = router.query.address as Address;

	const { address } = useConnection();
	const account = overwrite || address || zeroAddress;

	const bids = useBids({ bidder: normalizeAddress(account) });
	const matchingBids = bids.filter((b) => normalizeAddress(b.bidder) === normalizeAddress(account));

	const sorted: BidQuery[] = sortBids({
		bids: matchingBids,
		positions,
		headers,
		tab,
		reverse,
	});

	useEffect(() => {
		const idList = list.map((l) => l.position).join("_");
		const idSorted = sorted.map((l) => l.position).join("_");
		if (idList != idSorted) setList(sorted);
	}, [list, sorted]);

	const handleTabOnChange = function (e: string) {
		if (tab === e) {
			setReverse(!reverse);
		} else {
			setReverse(false);
			setTab(e);
		}
	};

	return (
		<Table>
			<TableHeader headers={headers} tab={tab} reverse={reverse} tabOnChange={handleTabOnChange} actionCol />
			<TableBody>
				{list.length == 0 ? (
					<TableRowEmpty>{"You do not have any bids yet."}</TableRowEmpty>
				) : (
					list.map((b) => (
						<MyPositionsBidsRow key={`${b.chainId}-${b.txHash}-${b.numberBid}`} headers={headers} tab={tab} bid={b} />
					))
				)}
			</TableBody>
		</Table>
	);
}

type SortBids = {
	bids: BidQuery[];
	positions: Record<Address, PositionQuery>;
	headers: string[];
	tab: string;
	reverse: boolean;
};

function sortBids(params: SortBids): BidQuery[] {
	const { bids, positions, headers, tab, reverse } = params;

	if (tab === headers[0]) {
		// Filled Size
		bids.sort((a, b) => {
			const calc = function (b: BidQuery) {
				const pos: PositionQuery = positions[normalizeAddress(b.position)];
				const size: number = parseFloat(formatUnits(BigInt(b.filledSize), pos.collateralDecimals));
				const price: number = parseFloat(formatUnits(BigInt(b.price), 36 - pos.collateralDecimals));
				return size * price;
			};
			return calc(b) - calc(a);
		});
	} else if (tab === headers[1]) {
		// Price
		bids.sort((a, b) => {
			const calc = function (b: BidQuery) {
				const pos: PositionQuery = positions[normalizeAddress(b.position)];
				return parseFloat(formatUnits(BigInt(b.price), 36 - pos.collateralDecimals));
			};
			return calc(b) - calc(a);
		});
	} else if (tab === headers[2]) {
		// Bid Amount
		bids.sort((a, b) => {
			const calc = function (b: BidQuery) {
				return parseFloat(formatUnits(BigInt(b.bid), 18));
			};
			return calc(b) - calc(a);
		});
	} else if (tab === headers[3]) {
		// Type
		bids.sort((a, b) => a.bidType.localeCompare(b.bidType));
	}

	return reverse ? bids.reverse() : bids;
}

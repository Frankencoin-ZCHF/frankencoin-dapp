import Table from "@components/Table";
import TableHeader from "@components/Table/TableHead";
import TableBody from "@components/Table/TableBody";
import TableRowEmpty from "@components/Table/TableRowEmpty";
import MyPositionsChallengesRow from "./MyPositionsChallengesRow";
import { useConnection } from "wagmi";
import { Address, formatUnits, zeroAddress } from "viem";
import { normalizeAddress } from "../../utils/format";
import { ChallengeQuery, PositionQuery } from "@frankencoin/api";
import { challengeId, useChallenges, usePositionIndex } from "@data";
import { useEffect, useState } from "react";
import { useRouter } from "next/router";

export default function MyPositionsChallengesTable() {
	const headers: string[] = ["Size", "Averted", "Proceeds", "Succeeded", "Rewards"];
	const [tab, setTab] = useState<string>(headers[0]);
	const [reverse, setReverse] = useState<boolean>(false);
	const [list, setList] = useState<ChallengeQuery[]>([]);

	const challenges = useChallenges();
	const { byAddress: positions } = usePositionIndex();

	const router = useRouter();
	const overwrite = router.query.address as Address;

	const { address } = useConnection();
	const account = overwrite || address || zeroAddress;

	const matchingChallenges = challenges.filter((c) => normalizeAddress(c.challenger) === normalizeAddress(account));

	const sorted: ChallengeQuery[] = sortChallenges({
		challenges: [...matchingChallenges],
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
					<TableRowEmpty>{"You do not have any challenges yet."}</TableRowEmpty>
				) : (
					list.map((c) => <MyPositionsChallengesRow headers={headers} tab={tab} key={challengeId(c)} challenge={c} />)
				)}
			</TableBody>
		</Table>
	);
}

type SortChallenges = {
	challenges: ChallengeQuery[];
	positions: Record<Address, PositionQuery>;
	headers: string[];
	tab: string;
	reverse: boolean;
};

function sortChallenges(params: SortChallenges): ChallengeQuery[] {
	const { challenges, positions, headers, tab, reverse } = params;

	if (tab === headers[0]) {
		// challenge size
		challenges.sort((a, b) => {
			const calc = function (c: ChallengeQuery) {
				const pos: PositionQuery = positions[normalizeAddress(c.position)];
				const size: number = parseFloat(formatUnits(BigInt(c.size), pos.collateralDecimals));
				return size;
			};
			return calc(b) - calc(a);
		});
	} else if (tab === headers[1]) {
		// FIXME: unchanged sorting, add feature if needed
	} else if (tab === headers[2]) {
		// FIXME: unchanged sorting, add feature if needed
	} else if (tab === headers[3]) {
		// FIXME: unchanged sorting, add feature if needed
	} else if (tab === headers[4]) {
		// FIXME: unchanged sorting, add feature if needed
	}

	return reverse ? challenges.reverse() : challenges;
}

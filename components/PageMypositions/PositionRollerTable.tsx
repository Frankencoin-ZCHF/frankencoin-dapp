import TableHeader from "../Table/TableHead";
import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableRowEmpty from "../Table/TableRowEmpty";
import { PositionQuery } from "@frankencoin/api";
import { useActiveChallenges, usePositionIndex } from "@data";
import { Address, formatUnits } from "viem";
import { normalizeAddress } from "../../utils/format";
import { useEffect, useState } from "react";
import PositionRollerRow from "./PositionRollerRow";
import { useTableSort } from "@components/DataTable";
import GuardSupportedChain from "@components/Guards/GuardSupportedChain";
import { mainnet } from "viem/chains";
import AppButton from "@components/AppButton";
import { useRouter as useNavigation } from "next/navigation";
import { readContract, readContracts } from "wagmi/actions";
import { WAGMI_CONFIG } from "../../app.config";
import { ADDRESS, FrankencoinABI, PositionRollerV2ABI } from "@frankencoin/zchf";

const liquidationPrice = (p: PositionQuery) => parseFloat(formatUnits(BigInt(p.price), 36 - p.collateralDecimals));

const COLUMNS: { header: string; sort: (a: PositionQuery, b: PositionQuery) => number }[] = [
	{ header: "Position", sort: (a, b) => b.position.localeCompare(a.position) },
	{ header: "Liquidation Price", sort: (a, b) => liquidationPrice(a) - liquidationPrice(b) },
	{ header: "Annual Interest", sort: (a, b) => a.annualInterestPPM - b.annualInterestPPM },
	{ header: "Maturity", sort: (a, b) => a.expiration - b.expiration },
];
const HEADERS = COLUMNS.map((c) => c.header);

type PositionRollerTableParams = {
	position: PositionQuery;
	challengeSize: bigint;
};

export default function PositionRollerTable({ position, challengeSize }: PositionRollerTableParams) {
	const navigate = useNavigation();

	const [isRepayable, setRepayable] = useState<boolean>(true);
	const [prepareAmount, setPrepareAmount] = useState<bigint>(0n);

	// The roller repays what its own search returns. For some minted amounts, no repayment frees exactly that amount.
	// The search then settles for one that frees slightly more, which the position rejects with RepaidTooMuch.
	// Repaying a tiny amount beforehand moves the minted amount to the next lower value that can be repaid exactly.
	useEffect(() => {
		let stale = false;

		const fetcher = async function () {
			const minted = BigInt(position.minted);
			const repayment = await readContract(WAGMI_CONFIG, {
				address: ADDRESS[mainnet.id].rollerV2,
				chainId: mainnet.id,
				abi: PositionRollerV2ABI,
				functionName: "findRepaymentAmount",
				args: [position.position],
			});
			if (stale) return;
			if (repayment == 0n) {
				setRepayable(true);
				setPrepareAmount(0n);
				return;
			}

			const freedAmount = (amount: bigint) =>
				({
					address: ADDRESS[mainnet.id].frankencoin,
					chainId: mainnet.id,
					abi: FrankencoinABI,
					functionName: "calculateFreedAmount",
					args: [amount, position.reserveContribution],
				} as const);
			// what the roller would free, the highest amount below that, and what the smallest possible repayment frees
			const [freed, freedBelow, freedByOne] = await readContracts(WAGMI_CONFIG, {
				allowFailure: false,
				contracts: [freedAmount(repayment), freedAmount(repayment - 1n), freedAmount(1n)],
			});
			if (stale) return;

			const repayable = freed <= minted;
			setRepayable(repayable);
			// only offer the preparation if it provably leads to a repayable amount, which is the case for reserves below 50%
			setPrepareAmount(!repayable && minted - freedByOne == freedBelow ? 1n : 0n);
		};

		fetcher();
		return () => {
			stale = true;
		};
	}, [position.position, position.minted, position.reserveContribution]);

	const { all: positions } = usePositionIndex();
	const activeChallenges = useActiveChallenges();

	const matchingPositions = positions.filter((p) => {
		const pid: Address = normalizeAddress(p.position);
		const isChallenged: boolean = activeChallenges.some((c) => normalizeAddress(c.position) === pid);
		return (
			p.version == 2 &&
			normalizeAddress(p.collateral) === normalizeAddress(position.collateral) &&
			p.expiration > position.expiration && // also excludes same position
			p.expiration * 1000 > Date.now() && // an expired source would otherwise be offered expired targets
			!p.closed &&
			!p.denied &&
			BigInt(p.availableForClones) > BigInt(position.minted) &&
			!isChallenged
		);
	});

	const { sorted: list, tab, reverse, onSort } = useTableSort(uniqueTargets(matchingPositions, position), COLUMNS, "Maturity");

	const handleClick = function (position: PositionQuery) {
		const slug = `?source=${normalizeAddress(position.position)}&chain=ethereum`;
		navigate.push("/mint/create" + slug);
	};

	return (
		<Table>
			<TableHeader headers={HEADERS} tab={tab} reverse={reverse} tabOnChange={onSort} actionCol />
			<TableBody>
				{list.length == 0 ? (
					<TableRowEmpty>
						{
							<div className={`flex flex-col`}>
								<div className="">No open positions available for rolling.</div>
								<div className="mt-4">
									<AppButton className="h-10" onClick={() => handleClick(position)}>
										Create Proposal to Renew this Collateral
									</AppButton>
								</div>
							</div>
						}
					</TableRowEmpty>
				) : (
					list.map((pos) => (
						<PositionRollerRow
							headers={HEADERS}
							tab={tab}
							source={position}
							target={pos}
							challengeSize={challengeSize}
							isRepayable={isRepayable}
							prepareAmount={prepareAmount}
							key={pos.position}
						/>
					))
				)}
			</TableBody>
		</Table>
	);
}

// Targets with the same original, liquidation price and maturity offer the same terms, so one of them suffices for
// rolling and one for merging. Of those, the one that is out of its cooldown first is kept, then the oldest.
function uniqueTargets(targets: PositionQuery[], source: PositionQuery): PositionQuery[] {
	const now = Date.now() / 1000;
	const unique = new Map<string, PositionQuery>();

	for (const target of targets) {
		const isMerge = normalizeAddress(target.owner) === normalizeAddress(source.owner);
		const key = [normalizeAddress(target.original), target.price, target.expiration, isMerge].join("_");
		const kept = unique.get(key);
		if (!kept) {
			unique.set(key, target);
			continue;
		}

		// a cooldown that has passed is as good as none
		const readyDiff = Math.max(target.cooldown, now) - Math.max(kept.cooldown, now);
		const createdDiff = target.created - kept.created;
		const isPreferred =
			readyDiff != 0 ? readyDiff < 0 : createdDiff != 0 ? createdDiff < 0 : target.position.localeCompare(kept.position) < 0;
		if (isPreferred) unique.set(key, target);
	}

	return Array.from(unique.values());
}

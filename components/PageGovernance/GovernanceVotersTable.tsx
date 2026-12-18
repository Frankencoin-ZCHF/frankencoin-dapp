import TableHeader from "../Table/TableHead";
import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableRowEmpty from "../Table/TableRowEmpty";
import { useState } from "react";
import { useVotingPowers, VoteDataQuote } from "@hooks";
import { VotingSystem, QUORUM_RATIO } from "@data";
import GovernanceVotersRow from "./GovernanceVotersRow";
import GovernanceVotersExecuteBar from "./GovernanceVotersExecuteBar";
import { useConnection, useReadContract } from "wagmi";
import { normalizeAddress } from "../../utils/format";
import { ADDRESS, FCSABI } from "@frankencoin/zchf";
import { Address } from "viem";
import { mainnet } from "viem/chains";
import AppToggle from "@components/AppToggle";

// Always shown on the FPS tab regardless of QUORUM_RATIO — it's FCS's aggregate pooled voting
// power (see GovernanceVotersRow's GOVERNANCE_LABELS, labeled "InterestGovernance"), not an
// individual holder, so it stays relevant context even while FCS adoption is still small.
const ALWAYS_SHOWN: Partial<Record<VotingSystem, string>> = {
	fps: normalizeAddress(ADDRESS[mainnet.id].interestGovernance),
};

interface Props {
	system?: VotingSystem;
}

export default function GovernanceVotersTable({ system = "fps" }: Props) {
	const headers: string[] = ["Address", "Voting Power"];
	const [tab, setTab] = useState<string>(headers[1]);
	const [reverse, setReverse] = useState<boolean>(false);
	const [selected, setSelected] = useState<Set<Address>>(new Set());
	// pure votes: only addresses holding votes themselves, ranked and measured without delegated support
	const [pureOnly, setPureOnly] = useState<boolean>(false);

	const { address } = useConnection();
	const { votesData, accountVoteData, totalVotes } = useVotingPowers(system);

	// FCS.shoot() only becomes available once FCS is binding — determines whether the FPS tab's row
	// action is "Shoot" (FCS contract, target-only) or "Attack" (Equity, self-sacrifice budget).
	const { data: fcsIsBindingData } = useReadContract({
		address: ADDRESS[mainnet.id].fcs,
		chainId: mainnet.id,
		abi: FCSABI,
		functionName: "isBinding",
		query: { enabled: system === "fps" },
	});
	const fcsIsBinding = fcsIsBindingData ?? false;
	// kamikaze()/attack() targets are picked per-row and executed together below the table — shoot()
	// fires immediately per-row instead (single target, no caller budget), so it has no selection.
	const isShoot = system === "fps" && fcsIsBinding;

	// Caller's own raw votes on this system's token — spent as the sacrifice budget for kamikaze/attack.
	const myVotes = accountVoteData?.votingPower ?? 0n;

	const toggleSelect = (holder: Address) => {
		setSelected((prev) => {
			const next = new Set(prev);
			const normalized = normalizeAddress(holder);
			if (next.has(normalized)) {
				next.delete(normalized);
			} else {
				next.add(normalized);
			}
			return next;
		});
	};

	// Equity.kamikaze()/FCS.attack() spend the budget against targets in array order and stop once
	// it runs out — when the budget can't cover every selected target, whoever is earlier in the
	// array wins. Sort by voting power descending so the budget always goes to the biggest targets
	// first, regardless of the order they were clicked in.
	const selectedVoters = votesData
		.filter((v) => selected.has(normalizeAddress(v.holder)))
		.sort((a, b) => (b.votingPower > a.votingPower ? 1 : -1));
	const accumulatedVotes = selectedVoters.reduce((sum, v) => sum + v.votingPower, 0n);
	// Same idea as a single-target cap, applied across the whole bundled selection instead: never
	// offer to spend more of our own budget than we actually hold.
	const votesToDestroy = accumulatedVotes < myVotes ? accumulatedVotes : myVotes;

	const otherVotes = votesData.filter(
		(v) => (!address || normalizeAddress(v.holder) !== normalizeAddress(address)) && (!pureOnly || v.votingPower > 0n)
	);

	const alwaysShown = ALWAYS_SHOWN[system];
	const passesQuorum = (i: VoteDataQuote) =>
		i.votingPowerRatio + (pureOnly ? 0 : i.supportedVotingPowerRatio) > QUORUM_RATIO[system] ||
		(alwaysShown && normalizeAddress(i.holder) === alwaysShown);

	// Small systems can have few (or zero) voters above quorum — show at least MIN_SHOWN rows when
	// available so the table isn't sparse. Rows already sorted (default: by voting power desc) fill
	// the minimum, so quorum-passing voters take priority for free; past MIN_SHOWN only quorum still applies.
	const MIN_SHOWN = 30;
	const sortedAll = sortVotes({ votes: otherVotes, headers, tab, reverse, pureOnly });
	const sorted = sortedAll.length <= MIN_SHOWN ? sortedAll : sortedAll.filter((i, idx) => idx < MIN_SHOWN || passesQuorum(i));

	const handleTabOnChange = (e: string) => {
		if (tab === e) {
			setReverse(!reverse);
		} else {
			setReverse(false);
			setTab(e);
		}
	};

	return (
		<>
			<div className="flex justify-end">
				<AppToggle label="Pure votes only (exclude delegated support)" enabled={pureOnly} onChange={setPureOnly} />
			</div>

			<Table>
				<TableHeader headers={headers} tab={tab} reverse={reverse} tabOnChange={handleTabOnChange} actionCol />
				<TableBody>
					<>
						{accountVoteData && (
							<GovernanceVotersRow
								headers={headers}
								tab={tab}
								voter={accountVoteData}
								votesTotal={totalVotes}
								system={system}
								pureOnly={pureOnly}
								myVotes={myVotes}
								fcsIsBinding={fcsIsBinding}
								connectedWallet
							/>
						)}
						{sorted.length === 0 ? (
							<TableRowEmpty>{"There are no voters yet"}</TableRowEmpty>
						) : (
							sorted.map((vote) => (
								<GovernanceVotersRow
									key={vote.holder}
									headers={headers}
									tab={tab}
									voter={vote}
									votesTotal={totalVotes}
									system={system}
									pureOnly={pureOnly}
									myVotes={myVotes}
									fcsIsBinding={fcsIsBinding}
									selected={selected.has(normalizeAddress(vote.holder))}
									onToggleSelect={toggleSelect}
								/>
							))
						)}
					</>
				</TableBody>
			</Table>

			{!isShoot && selected.size > 0 && (
				<GovernanceVotersExecuteBar
					system={system}
					targets={selectedVoters.map((v) => v.holder)}
					myVotes={myVotes}
					accumulatedVotes={accumulatedVotes}
					votesToDestroy={votesToDestroy}
					selectedCount={selected.size}
					onCleared={() => setSelected(new Set())}
					onExecuted={() => setSelected(new Set())}
				/>
			)}
		</>
	);
}

type SortVotes = {
	votes: VoteDataQuote[];
	headers: string[];
	tab: string;
	reverse: boolean;
	pureOnly: boolean;
};

function sortVotes({ votes, headers, tab, reverse, pureOnly }: SortVotes): VoteDataQuote[] {
	const sorted = [...votes];

	if (tab === headers[0]) {
		sorted.sort((a, b) => a.holder.localeCompare(b.holder));
	} else if (tab === headers[1]) {
		const power = (v: VoteDataQuote) => v.votingPower + (pureOnly ? 0n : v.supportedVotingPower);
		sorted.sort((a, b) => (power(b) > power(a) ? 1 : -1));
	}

	return reverse ? sorted.reverse() : sorted;
}

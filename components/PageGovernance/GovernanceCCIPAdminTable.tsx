import Table from "../Table";
import TableBody from "../Table/TableBody";
import TableHeader from "../Table/TableHead";
import TableRow from "../Table/TableRow";
import TableRowEmpty from "../Table/TableRowEmpty";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ccipProposalsQuery, CcipProposal, EMPTY_ARRAY } from "@data";
import AppLink from "@components/AppLink";
import { Column, useTableSort } from "@components/DataTable";
import { ChainId, SupportedChain, SupportedChainsMap } from "@frankencoin/zchf";
import { ContractUrl, getChainByChainSelector, shortenAddress, TxUrl } from "@utils";
import { Address, Hash } from "viem";
import GovernanceCCIPAdminDenyAction from "./GovernanceCCIPAdminDenyAction";
import GovernanceCCIPAdminEnactAction from "./GovernanceCCIPAdminEnactAction";

const STATUS_OPTIONS = ["All", "Pending", "Enacted", "Denied"];

const TYPE_LABEL: Record<string, string> = {
	AddChain: "Add Chain",
	RemoveChain: "Remove Chain",
	RemotePoolUpdate: "Pool Update",
	AdminTransfer: "Admin Transfer",
};

function StatusCell({ proposal }: { proposal: CcipProposal }) {
	const chain = SupportedChainsMap[proposal.chainId as ChainId] as SupportedChain;
	if (proposal.status === "Denied" || proposal.status === "Enacted") {
		return (
			<AppLink
				className=""
				label={proposal.status}
				href={TxUrl((proposal.deniedTxHash ?? proposal.enactedTxHash ?? "") as Hash, chain)}
				external={true}
			/>
		);
	}

	const msLeft = proposal.deadline * 1000 - Date.now();
	const hoursLeft = msLeft / 1000 / 60 / 60;
	const countdown = msLeft <= 0 ? "Ready" : hoursLeft < 24 ? `${Math.round(hoursLeft)}h left` : `${Math.round(hoursLeft / 24)}d left`;
	return <span>{countdown}</span>;
}

function TypeCell({ proposal }: { proposal: CcipProposal }) {
	let detail: string | null = null;
	if (proposal.details) {
		try {
			const d = JSON.parse(proposal.details);
			if (proposal.type === "AddChain" || proposal.type === "RemoveChain") {
				const selector = d.remoteChainSelector ?? d.chain;
				detail = getChainByChainSelector(String(selector))?.name ?? `#${selector}`;
			} else if (proposal.type === "RemotePoolUpdate") {
				const chainName = getChainByChainSelector(String(d.chain))?.name ?? `#${d.chain}`;
				detail = `${d.add ? "+" : "−"} ${chainName}`;
			} else if (proposal.type === "AdminTransfer" && d.newAdmin) {
				detail = shortenAddress(d.newAdmin as Address);
			}
		} catch {}
	}
	return (
		<div className="flex flex-col">
			<span>{TYPE_LABEL[proposal.type ?? ""] ?? proposal.type ?? "—"}</span>
			{detail && <span className="text-text-secondary text-sm">{detail}</span>}
		</div>
	);
}

const formatDate = (timestamp: number) => {
	const [, month, day, year] = new Date(timestamp * 1000).toDateString().split(" ");
	return `${day} ${month} ${year}`;
};

const chainOf = (p: CcipProposal) => SupportedChainsMap[p.chainId as ChainId] as SupportedChain;

// compare(a, b) is "descending", the table starts with the ascending order
const COLUMNS: Column<CcipProposal>[] = [
	{
		header: "Date",
		cell: (p) => <AppLink label={formatDate(p.created)} href={TxUrl(p.txHash as Hash, chainOf(p))} external={true} />,
		sort: (a, b) => b.created - a.created,
	},
	{
		header: "Proposer",
		cell: (p) =>
			p.proposer ? (
				<AppLink label={shortenAddress(p.proposer as Address)} href={ContractUrl(p.proposer, chainOf(p))} external={true} />
			) : (
				<span className="text-text-secondary">—</span>
			),
	},
	{ header: "Chain", cell: (p) => chainOf(p)?.name ?? p.chainId, sort: (a, b) => b.chainId - a.chainId },
	{ header: "Type", cell: (p) => <TypeCell proposal={p} />, sort: (a, b) => (b.type ?? "").localeCompare(a.type ?? "") },
	{ header: "Status", cell: (p) => <StatusCell proposal={p} />, sort: (a, b) => b.status.localeCompare(a.status) },
];

const HEADERS = COLUMNS.map((c) => c.header);

function Actions({ proposal }: { proposal: CcipProposal }) {
	if (proposal.status !== "Pending") return <span />;
	return proposal.deadline * 1000 < Date.now() ? (
		<GovernanceCCIPAdminEnactAction proposal={proposal} />
	) : (
		<GovernanceCCIPAdminDenyAction proposal={proposal} />
	);
}

export default function GovernanceCCIPAdminTable() {
	const { data, isFetched: loaded } = useQuery(ccipProposalsQuery);
	const proposals = data ?? EMPTY_ARRAY;

	const [statusFilter, setStatusFilter] = useState("Pending");

	const filtered = statusFilter === "All" ? proposals : proposals.filter((p) => p.status === statusFilter);
	const { sorted, tab, reverse, onSort } = useTableSort(filtered, COLUMNS);

	return (
		<Table>
			<div className="rounded-t-lg bg-table-header-primary">
				<div className="flex flex-wrap items-center gap-2 px-8 xl:px-12 py-3 border-b border-table-header-secondary">
					<div className="flex items-center gap-2 ml-auto">
						<span className="text-sm font-semibold text-text-secondary">Status</span>
						<div className="flex gap-1">
							{STATUS_OPTIONS.map((s) => (
								<button
									key={s}
									onClick={() => setStatusFilter(s)}
									className={`px-3 py-1 rounded text-xs font-semibold transition-colors ${
										statusFilter === s
											? "bg-button-default text-white"
											: "bg-white text-text-secondary border border-gray-200 hover:border-gray-400"
									}`}
								>
									{s}
								</button>
							))}
						</div>
					</div>
				</div>
				<TableHeader headers={HEADERS} tab={tab} reverse={reverse} tabOnChange={onSort} actionCol />
			</div>
			<TableBody>
				{sorted.length === 0 ? (
					<TableRowEmpty>{loaded ? "No proposals found." : "Loading..."}</TableRowEmpty>
				) : (
					sorted.map((p) => (
						<TableRow
							key={`${p.chainId}-${p.hash}`}
							headers={HEADERS}
							tab={tab}
							rawHeader={true}
							actionCol={<Actions proposal={p} />}
						>
							{COLUMNS.map((c) => (
								<div key={c.header} className="flex flex-col md:text-left max-md:text-right">
									{c.cell(p)}
								</div>
							))}
						</TableRow>
					))
				)}
			</TableBody>
		</Table>
	);
}

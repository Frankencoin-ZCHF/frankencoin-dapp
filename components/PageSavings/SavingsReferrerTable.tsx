import { useMemo, useState } from "react";
import { Address, formatUnits } from "viem";
import { ChainId } from "@frankencoin/zchf";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown, faChevronUp } from "@fortawesome/free-solid-svg-icons";
import { useSavingsReferrerMappings, SavingsReferrerMapping } from "@data";
import AppBox from "@components/AppBox";
import AppLink from "@components/AppLink";
import ChainLogo from "@components/ChainLogo";
import DataTable, { Column } from "@components/DataTable";
import { ContractUrl, formatCurrency, getChain, shortenAddress } from "@utils";

export interface SavingsReferrerChainBreakdown {
	chainId: ChainId;
	savers: number;
	balance: bigint;
}

export interface AggregatedSavingsReferrer {
	referrer: Address;
	balance: bigint;
	accounts: Address[];
	chainBreakdown: SavingsReferrerChainBreakdown[];
}

export default function SavingsReferrerTable() {
	const [expanded, setExpanded] = useState<Set<Address>>(new Set());
	const { loading, mappings } = useSavingsReferrerMappings();
	const aggregated = useMemo(() => aggregateByReferrer(mappings), [mappings]);

	const toggle = (referrer: Address) => {
		const next = new Set(expanded);
		if (!next.delete(referrer)) next.add(referrer);
		setExpanded(next);
	};

	const columns: Column<AggregatedSavingsReferrer>[] = [
		{
			header: "Referrer",
			cell: (r) => <AppLink label={shortenAddress(r.referrer)} href={ContractUrl(r.referrer)} external={true} />,
			sort: (a, b) => a.referrer.localeCompare(b.referrer),
		},
		{ header: "Savers", cell: (r) => r.accounts.length, sort: (a, b) => a.accounts.length - b.accounts.length },
		{
			header: "Chains",
			cell: (r) => {
				const hasBreakdown = r.chainBreakdown.length > 0;
				return (
					<button
						type="button"
						className={`flex items-center justify-end gap-2 ${hasBreakdown ? "cursor-pointer" : "cursor-default"}`}
						onClick={() => hasBreakdown && toggle(r.referrer)}
					>
						<span>{r.chainBreakdown.length}</span>
						{hasBreakdown && <FontAwesomeIcon icon={expanded.has(r.referrer) ? faChevronUp : faChevronDown} className="w-3" />}
					</button>
				);
			},
			sort: (a, b) => a.chainBreakdown.length - b.chainBreakdown.length,
		},
		{
			header: "Balance",
			cell: (r) => `${formatCurrency(formatUnits(r.balance, 18))} ZCHF`,
			sort: (a, b) => (a.balance > b.balance ? 1 : a.balance < b.balance ? -1 : 0),
		},
	];

	return (
		<DataTable
			rows={aggregated}
			columns={columns}
			rowKey={(r) => r.referrer}
			defaultSort="Balance"
			empty={loading ? "Loading..." : "There are no referrals yet."}
			footer={(r) => (expanded.has(r.referrer) && r.chainBreakdown.length > 0 ? <ChainBreakdown item={r} /> : null)}
		/>
	);
}

function ChainBreakdown({ item }: { item: AggregatedSavingsReferrer }) {
	return (
		<AppBox tight className="text-sm">
			<div className="grid grid-cols-3 items-center text-text-header font-bold pb-2">
				<div>Chain</div>
				<div className="text-right">Savers</div>
				<div className="text-right">Balance</div>
			</div>
			{item.chainBreakdown.map((c) => {
				const chain = getChain(c.chainId);
				return (
					<div key={c.chainId} className="grid grid-cols-3 items-center py-1">
						<div className="flex items-center gap-2">
							<ChainLogo chain={chain.name} size={5} />
							<span>{chain.name}</span>
						</div>
						<div className="text-right">{c.savers}</div>
						<div className="text-right">{formatCurrency(formatUnits(c.balance, 18))} ZCHF</div>
					</div>
				);
			})}
		</AppBox>
	);
}

function aggregateByReferrer(mappings: SavingsReferrerMapping[]): AggregatedSavingsReferrer[] {
	type Building = {
		referrer: Address;
		balance: bigint;
		accounts: Address[];
		chainBreakdown: Map<ChainId, { accounts: Set<Address>; balance: bigint }>;
	};
	const byReferrer = new Map<Address, Building>();

	for (const m of mappings) {
		const balance = BigInt(m.balance);
		const existing = byReferrer.get(m.referrer);
		const building: Building = existing ?? { referrer: m.referrer, balance: 0n, accounts: [], chainBreakdown: new Map() };
		if (!existing) byReferrer.set(m.referrer, building);

		building.balance += balance;
		building.accounts.push(m.account);

		const chain = building.chainBreakdown.get(m.chainId as ChainId) ?? { accounts: new Set<Address>(), balance: 0n };
		chain.accounts.add(m.account);
		chain.balance += balance;
		building.chainBreakdown.set(m.chainId as ChainId, chain);
	}

	return Array.from(byReferrer.values()).map((b) => ({
		referrer: b.referrer,
		balance: b.balance,
		accounts: b.accounts,
		chainBreakdown: Array.from(b.chainBreakdown.entries()).map(([chainId, c]) => ({
			chainId,
			savers: c.accounts.size,
			balance: c.balance,
		})),
	}));
}

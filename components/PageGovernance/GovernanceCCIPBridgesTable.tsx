import TableBody from "../Table/TableBody";
import Table from "../Table";
import TableHeader from "../Table/TableHead";
import TableRowEmpty from "../Table/TableRowEmpty";
import { useEffect, useMemo, useState } from "react";
import { useTableSort } from "@components/DataTable";
import { readContract } from "wagmi/actions";
import { WAGMI_CONFIG } from "../../app.config";
import { ADDRESS, ChainId, SupportedChainIds, SupportedChainsMap } from "@frankencoin/zchf";
import GovernanceCCIPBridgesRow from "./GovernanceCCIPBridgesRow";
import { mainnet } from "viem/chains";
import { getChainByChainSelector } from "@utils";
import ChainBySelect from "@components/Input/ChainBySelect";

type RateLimiterState = {
	tokens: bigint;
	lastUpdated: number;
	isEnabled: boolean;
	capacity: bigint;
	rate: bigint;
};

const tokenPoolReadABI = [
	{
		name: "getSupportedChains",
		type: "function",
		stateMutability: "view",
		inputs: [],
		outputs: [{ name: "", type: "uint64[]" }],
	},
	{
		name: "getCurrentInboundRateLimiterState",
		type: "function",
		stateMutability: "view",
		inputs: [{ name: "chain", type: "uint64" }],
		outputs: [
			{
				type: "tuple",
				name: "",
				components: [
					{ name: "tokens", type: "uint128" },
					{ name: "lastUpdated", type: "uint32" },
					{ name: "isEnabled", type: "bool" },
					{ name: "capacity", type: "uint128" },
					{ name: "rate", type: "uint128" },
				],
			},
		],
	},
	{
		name: "getCurrentOutboundRateLimiterState",
		type: "function",
		stateMutability: "view",
		inputs: [{ name: "chain", type: "uint64" }],
		outputs: [
			{
				type: "tuple",
				name: "",
				components: [
					{ name: "tokens", type: "uint128" },
					{ name: "lastUpdated", type: "uint32" },
					{ name: "isEnabled", type: "bool" },
					{ name: "capacity", type: "uint128" },
					{ name: "rate", type: "uint128" },
				],
			},
		],
	},
] as const;

type BridgePair = {
	sourceChainId: ChainId;
	destinationSelector: bigint;
	inbound: RateLimiterState | null;
	outbound: RateLimiterState | null;
};

const DEFAULT_SOURCE = SupportedChainsMap[mainnet.id].name;

const headers: string[] = ["Configured Chain", "Other Chain", "Outgoing Limit", "Incoming Limit"];

const chainName = (p: BridgePair) => SupportedChainsMap[p.sourceChainId]?.name ?? "";
const destinationName = (p: BridgePair) => getChainByChainSelector(p.destinationSelector.toString())?.name ?? "";
// no limit < enabled limit by capacity < disabled limiter (unlimited)
const capacity = (l: RateLimiterState | null) => (l?.isEnabled ? l.capacity : l ? BigInt(Number.MAX_SAFE_INTEGER) : -1n);
const byCapacity = (a: bigint, b: bigint) => (a < b ? -1 : a > b ? 1 : 0);

const COLUMNS = [
	{ header: headers[0], sort: (a: BridgePair, b: BridgePair) => chainName(b).localeCompare(chainName(a)) },
	{ header: headers[1], sort: (a: BridgePair, b: BridgePair) => destinationName(b).localeCompare(destinationName(a)) },
	{ header: headers[2], sort: (a: BridgePair, b: BridgePair) => byCapacity(capacity(b.outbound), capacity(a.outbound)) },
	{ header: headers[3], sort: (a: BridgePair, b: BridgePair) => byCapacity(capacity(b.inbound), capacity(a.inbound)) },
];

export default function GovernanceCCIPBridgesTable() {
	const [pairs, setPairs] = useState<BridgePair[]>([]);
	const [loaded, setLoaded] = useState<boolean>(false);

	const [sourceFilter, setSourceFilter] = useState<string | null>(DEFAULT_SOURCE);
	const [destinationFilter, setDestinationFilter] = useState<string | null>(null);

	useEffect(() => {
		const fetcher = async () => {
			const results = await Promise.allSettled(
				SupportedChainIds.map(async (chainId) => {
					const pool = ADDRESS[chainId].ccipTokenPool;
					const selectors = await readContract(WAGMI_CONFIG, {
						address: pool,
						chainId,
						abi: tokenPoolReadABI,
						functionName: "getSupportedChains",
					});
					return { chainId, selectors };
				})
			);

			const pairs: BridgePair[] = [];
			for (const r of results) {
				if (r.status !== "fulfilled") continue;
				for (const selector of r.value.selectors) {
					pairs.push({ sourceChainId: r.value.chainId, destinationSelector: selector, inbound: null, outbound: null });
				}
			}

			// Fetch inbound and outbound rate limiter states for all pairs in parallel
			await Promise.allSettled(
				pairs.map(async (p, i) => {
					try {
						const pool = ADDRESS[p.sourceChainId].ccipTokenPool;
						const [inState, outState] = await Promise.all([
							readContract(WAGMI_CONFIG, {
								address: pool,
								chainId: p.sourceChainId,
								abi: tokenPoolReadABI,
								functionName: "getCurrentInboundRateLimiterState",
								args: [p.destinationSelector],
							}),
							readContract(WAGMI_CONFIG, {
								address: pool,
								chainId: p.sourceChainId,
								abi: tokenPoolReadABI,
								functionName: "getCurrentOutboundRateLimiterState",
								args: [p.destinationSelector],
							}),
						]);
						pairs[i] = { ...p, inbound: inState as RateLimiterState, outbound: outState as RateLimiterState };
					} catch {
						// leave inbound/outbound: null
					}
				})
			);

			setPairs(pairs);
			setLoaded(true);
		};
		fetcher();
	}, []);

	const sourceChainNames = useMemo(() => SupportedChainIds.map((id) => SupportedChainsMap[id].name), []);
	const destinationChainNames = useMemo(() => {
		const names = new Set<string>();
		for (const p of pairs) {
			const name = getChainByChainSelector(p.destinationSelector.toString())?.name;
			if (name) names.add(name);
		}
		return Array.from(names);
	}, [pairs]);

	const filteredPairs = pairs.filter((p) => {
		if (sourceFilter && SupportedChainsMap[p.sourceChainId]?.name !== sourceFilter) return false;
		if (destinationFilter) {
			const destName = getChainByChainSelector(p.destinationSelector.toString())?.name;
			if (destName !== destinationFilter) return false;
		}
		return true;
	});

	const { sorted, tab, reverse, onSort: handleTabOnChange } = useTableSort(filteredPairs, COLUMNS, headers[0]);

	return (
		<Table>
			<div className="rounded-t-lg bg-table-header-primary">
				<div className="flex flex-wrap items-center gap-2 px-8 xl:px-12 py-3 border-b border-table-header-secondary">
					<div className="flex flex-col md:flex-row md:items-center md:justify-end w-full max-md:gap-2 md:gap-10">
						<div className="flex items-center justify-between md:justify-start gap-2">
							<span className="text-sm font-semibold text-text-secondary">From</span>
							<ChainBySelect
								chains={sourceChainNames}
								chain={sourceFilter ?? ""}
								chainOnChange={setSourceFilter}
								isClearable
							/>
						</div>

						{/* Divider between search and controls — mobile only */}
						<div className="md:hidden border-t border-gray-100 -mx-7" />

						<div className="flex items-center justify-between md:justify-start gap-2">
							<span className="text-sm font-semibold text-text-secondary">To</span>
							<ChainBySelect
								chains={destinationChainNames}
								chain={destinationFilter ?? ""}
								chainOnChange={setDestinationFilter}
								isClearable
							/>
						</div>
					</div>
				</div>
				<TableHeader headers={headers} tab={tab} reverse={reverse} tabOnChange={handleTabOnChange} actionCol />
			</div>
			<TableBody>
				{sorted.length === 0 ? (
					<TableRowEmpty>{loaded ? "No bridges match the selected filters." : "Loading bridges..."}</TableRowEmpty>
				) : (
					sorted.map((p) => (
						<GovernanceCCIPBridgesRow
							key={`${p.sourceChainId}-${p.destinationSelector.toString()}`}
							headers={headers}
							tab={tab}
							sourceChainId={p.sourceChainId}
							destinationSelector={p.destinationSelector}
							inbound={p.inbound}
							outbound={p.outbound}
						/>
					))
				)}
			</TableBody>
		</Table>
	);
}

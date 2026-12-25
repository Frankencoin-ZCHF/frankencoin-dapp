import Link from "next/link";
import { ReactNode, useState } from "react";
import { useConnection } from "wagmi";
import { formatUnits, zeroAddress } from "viem";
import { mainnet } from "viem/chains";
import { ADDRESS } from "@frankencoin/zchf";
import AppCard from "@components/AppCard";
import AppLink from "@components/AppLink";
import BuyZchf from "@components/BuyZchf";
import { formatCurrency } from "@utils";
import {
	addr,
	useCollateralStats,
	useFpsInfo,
	useFrankencoinInfo,
	useLeadrateModule,
	usePositionIndex,
	usePrices,
	useSavingsInfo,
} from "@data";
import { track, useBackingHistory, useCalcData, useFCSStats, useOwnedPositions, useSavingsAccounts, useZchfWalletBalance } from "@hooks";
import AppTitle from "@components/AppTitle";
import { CHART_BLUE, CHART_GREEN, CollateralBars, Legend, TimeChart, YearBars, shortAmount as short } from "./OverviewChart";

const num = (wei: bigint) => Number(formatUnits(wei, 18));
const amount = (wei: bigint, digits = 2) => formatCurrency(formatUnits(wei, 18), digits, digits) ?? "0";
const whole = (v: number) => formatCurrency(Math.round(v), 0, 0) ?? "0";
const pct = (f: number, digits = 2) => `${(f * 100).toFixed(digits).replace(/\.?0+$/, "")}%`;
const MONTH_S = 30 * 86400;

interface Stat {
	// null while the figure is loading or cannot be read
	value: string | null;
	label: string;
}

interface PositionProps {
	label: string;
	value: string;
	unit: string;
	/** the product's one headline figure, e.g. the savings rate. null while loading, omitted for no badge */
	badge?: string | null;
	detail: ReactNode;
	/** a figure about this wallet, shown highlighted */
	own?: ReactNode;
	children: ReactNode;
}

/** One of the four tiles: what this wallet has in a product, and the way to more of it. */
function Position({ label, value, unit, badge, detail, own, children }: PositionProps) {
	return (
		<AppCard className="p-5 md:p-6 flex flex-col gap-5">
			<div className="flex items-center justify-between gap-3">
				<span className="text-xs tracking-wider font-bold text-text-secondary">{label.toUpperCase()}</span>
				{badge !== undefined && (
					<span className="rounded-full bg-card-content-primary px-2.5 py-1 text-xs font-semibold text-text-active whitespace-nowrap">
						{badge ?? "…"}
					</span>
				)}
			</div>
			<div>
				<div className="flex items-baseline gap-2 flex-wrap">
					<span
						className={`text-3xl md:text-4xl font-extrabold tabular-nums ${
							value == "—" ? "text-card-input-empty" : "text-text-primary"
						}`}
					>
						{value}
					</span>
					<span className="text-base font-bold text-text-secondary">{unit}</span>
				</div>
				<div className="mt-1 text-sm text-text-secondary">{detail}</div>
				{own ? <div className="mt-1 text-sm font-semibold text-text-success">{own}</div> : null}
			</div>
			<div className="mt-auto pt-4 border-t border-card-input-border flex flex-wrap items-center gap-x-4 gap-y-2">{children}</div>
		</AppCard>
	);
}

function Action({ href, label, event }: { href: string; label: string; event: string }) {
	return (
		<Link
			href={href}
			onClick={() => track(event)}
			className="rounded-lg bg-button-default px-4 py-2 text-sm font-semibold text-white hover:bg-button-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-card-input-focus"
		>
			{label}
		</Link>
	);
}

interface PanelProps {
	label: string;
	value: string | null;
	caption: string;
	legend?: { name: string; color: string; dashed?: boolean }[];
	/** shown instead of a legend, e.g. a switch between two views */
	aside?: ReactNode;
	stats?: Stat[];
	note?: string;
	/** the page with the details, linked at the bottom right */
	link: { label: string; href: string };
	children: ReactNode;
}

/** One protocol chart: the current figure as the headline, its history below, a few figures underneath. */
function Panel({ label, value, caption, legend, aside, stats, note, link, children }: PanelProps) {
	return (
		<AppCard className="p-5 md:p-6 flex flex-col gap-5 min-w-0">
			<div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
				<div>
					<div className="text-xs tracking-wider font-bold text-text-secondary">{label.toUpperCase()}</div>
					<div className="mt-1 flex items-baseline gap-2 flex-wrap">
						<span className="text-2xl font-extrabold text-text-primary tabular-nums">{value ?? "…"}</span>
						<span className="text-sm text-text-secondary">{caption}</span>
					</div>
				</div>
				{aside ?? (legend ? <Legend series={legend} /> : null)}
			</div>
			<div className="flex-1 min-w-0">{children}</div>
			{stats?.length ? (
				<div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 pt-4 border-t border-card-input-border">
					{stats.map((s) => (
						<div key={s.label}>
							<div className="font-bold text-text-primary tabular-nums">{s.value ?? "…"}</div>
							<div className="text-xs text-text-secondary">{s.label}</div>
						</div>
					))}
				</div>
			) : null}
			<div className="flex items-end justify-between gap-4 text-xs">
				<div className="text-text-secondary">{note}</div>
				<AppLink label={link.label} href={link.href} icon className="shrink-0" />
			</div>
		</AppCard>
	);
}

/**
 * The overview: four tiles with this wallet's numbers (ZCHF held, savings, borrowing, FCS) and the action
 * that leads further, then one chart per product showing how the protocol itself is doing. Every figure is
 * read from the chain or the Frankencoin API; one that cannot be loaded shows "…" instead of an estimate.
 */
export default function OverviewDashboard() {
	const { address, isConnected } = useConnection();
	const account = address ?? zeroAddress;
	const dash = isConnected ? undefined : "—";

	// protocol
	const savingsInfo = useSavingsInfo();
	const saveRatePPM =
		savingsInfo?.modules.find((m) => m.chainId === mainnet.id && m.module === addr(ADDRESS[mainnet.id].savingsReferral))?.rate ?? 0;
	const saveRate = saveRatePPM / 1_000_000;
	const paidOut = savingsInfo ? num(BigInt(savingsInfo.totalInterest)) : 0;
	const totalSaved = savingsInfo ? num(BigInt(savingsInfo.totalBalance)) : 0;
	const supply = useFrankencoinInfo()?.token.supply ?? 0;
	const collateralStats = useCollateralStats();
	const collateralChf = collateralStats?.totalValueLocked?.chf ?? 0;
	const fpsInfo = useFpsInfo();
	const { data: calc } = useCalcData();
	const roeAll = calc?.current.roeAll ?? null;
	const roe12m = calc?.current.roe12m ?? null;
	const fcsPrice = fpsInfo?.token?.price || calc?.current.fpsPrice || 0;

	// ZCHF in the wallet, all chains
	const zchf = useZchfWalletBalance();

	// savings on all chains
	const { accounts } = useSavingsAccounts(account);
	const saved = accounts.reduce((s, a) => s + a.saved, 0n);
	const accrued = accounts.reduce((s, a) => s + a.netInterest, 0n);
	const yearly = accounts.reduce((s, a) => s + a.yearlyInterest, 0n);

	// borrowing: open positions with debt, across the protocol and for this owner
	const { all: positions, openByCollateral, byAddress } = usePositionIndex();
	const owned = useOwnedPositions();
	const prices = usePrices();
	const weighted = (list: typeof positions) => {
		const minted = list.reduce((s, p) => s + BigInt(p.minted), 0n);
		const rate =
			minted > 0n ? Number(list.reduce((s, p) => s + BigInt(p.minted) * BigInt(p.annualInterestPPM), 0n) / minted) / 1_000_000 : null;
		return { minted, rate };
	};
	const open = positions.filter((p) => !p.closed && !p.denied && BigInt(p.minted) > 0n);
	const all = weighted(open);
	const mine = owned.filter((p) => !p.closed && !p.denied && BigInt(p.minted) > 0n);
	const my = weighted(mine);
	const myCollateral = mine.reduce((s, p) => {
		const price = prices[addr(p.collateral)]?.price?.chf;
		return price ? s + Number(formatUnits(BigInt(p.collateralBalance), p.collateralDecimals)) * price : s;
	}, 0);
	// lowest interest among positions that can be borrowed from right now
	const nowS = Date.now() / 1000;
	const offered = positions.filter(
		(p) =>
			!p.closed &&
			!p.denied &&
			p.start < nowS &&
			p.cooldown < nowS &&
			p.expiration > nowS + MONTH_S &&
			BigInt(p.availableForClones) > 0n
	);
	const lowest = offered.length ? Math.min(...offered.map((p) => p.annualInterestPPM)) / 1_000_000 : null;

	// the governance rate every loan starts from, and what a cbBTC loan costs relative to the amount paid out,
	// i.e. without the reserve: the figure the Borrow table shows
	const baseRatePPM = useLeadrateModule(mainnet.id, ADDRESS[mainnet.id].savingsV2)?.rate.approvedRate;
	const cbBtc = offered.filter((p) => p.collateralSymbol == "cbBTC");
	const cbBtcRate = cbBtc.length ? Math.min(...cbBtc.map((p) => p.annualInterestPPM / (1_000_000 - p.reserveContribution))) : null;

	// FCS
	const fcs = useFCSStats();
	const fcsValue = (fcs.fcsAsk * fcs.fcsBalance) / 10n ** 18n;

	// charts
	const backing = useBackingHistory();
	const lastBacking = backing[backing.length - 1];
	// the savings chart starts with the first recorded savings rate; before that there is no rate to show
	const savingsFrom = (calc?.rates[0]?.[0] ?? 0) * 1000;
	const savingsHistory = (calc?.savings ?? []).map(([t, v]) => [t * 1000, v] as [number, number]).filter(([t]) => t >= savingsFrom);
	// the rate in force at each savings data point: the chart's shared tooltip needs both series on the same dates
	const rateHistory = savingsHistory.map(([t]) => {
		const rate = calc?.rates.filter(([from]) => from * 1000 <= t).at(-1)?.[1] ?? 0;
		return [t, rate * 100] as [number, number];
	});
	const priceHistory = (calc?.fps ?? []).map(([t, v]) => [t * 1000, v] as [number, number]);
	const roeYears = calc?.roeYears ?? [];
	const [fcsView, setFcsView] = useState<"price" | "roe">("price");
	// what the wallet's idle ZCHF would earn in a year if it were saved, null when there is none
	const missedYearly = zchf.total > 0n && saveRate ? num(zchf.total) * saveRate : null;
	const backingRatio = lastBacking ? lastBacking.freeFloatRatio : null;
	// Clones share the limit of their original, so the limit of a collateral is the sum over the originals behind its
	// open positions. It can be borrowed as long as one of these has not expired, even if the original itself is closed
	// (the API's `totalLimit` leaves closed originals out). Beyond that, only the outstanding debt counts.
	const collaterals = openByCollateral
		.map((group) => {
			const usable = group.filter((p) => p.start < nowS && p.expiration > nowS);
			const originals = [...new Set(usable.map((p) => addr(p.original)))];
			const minted = group.reduce((s, p) => s + num(BigInt(p.minted)), 0);
			const limit = originals.reduce((s, o) => s + num(BigInt(byAddress[o]?.limitForClones ?? 0)), 0);
			return { symbol: group[0].collateralSymbol, minted, limit: Math.max(limit, minted) };
		})
		.filter((c) => c.minted > 0)
		.sort((a, b) => b.limit - a.limit || b.minted - a.minted)
		.slice(0, 6);

	return (
		<div className="flex flex-col gap-4">
			<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
				<Position
					label="You hold"
					value={dash ?? amount(zchf.total)}
					unit="ZCHF"
					badge={missedYearly === null ? undefined : `Missing out on ${formatCurrency(missedYearly, 2, 2)} ZCHF a year`}
					detail={isConnected ? "in your wallet, on all chains" : "Connect your wallet to see your balance"}
					own={missedYearly === null ? undefined : `Save it at today's ${pct(saveRate)} instead`}
				>
					<BuyZchf variant="inline" title={zchf.total > 0n ? "Buy more:" : "Buy ZCHF:"} source="overview" />
				</Position>

				<Position
					label="You are saving"
					value={dash ?? amount(saved + accrued)}
					unit="ZCHF"
					badge={saveRate ? `${pct(saveRate)} a year` : null}
					detail={
						!isConnected
							? "Interest accrues every block, withdraw any time"
							: accrued > 0n
							? `incl. ${amount(accrued)} ZCHF accrued interest`
							: saved > 0n
							? "No accrued interest yet"
							: "Nothing in savings yet"
					}
					own={yearly > 0n ? `+${amount(yearly)} ZCHF a year at today's rate` : undefined}
				>
					<Action href="/savings" label={saved > 0n ? "Deposit more" : "Start saving"} event="overview_save" />
				</Position>

				<Position
					label="You borrowed"
					value={dash ?? amount(my.minted)}
					unit="ZCHF"
					badge={
						my.rate !== null ? `${pct(my.rate)} a year, your average` : lowest === null ? null : `from ${pct(lowest)} a year`
					}
					detail={
						!isConnected
							? "Against crypto, gold or tokenized shares"
							: mine.length > 0
							? `${mine.length} open position${mine.length == 1 ? "" : "s"}` +
							  (myCollateral > 0 ? `, collateral worth ${whole(myCollateral)} ZCHF` : "")
							: owned.length > 0
							? `${owned.length} position${owned.length == 1 ? "" : "s"} without debt`
							: "No open positions"
					}
				>
					{/* an existing borrower goes on in My Positions, which is not in the main navigation */}
					{isConnected && owned.length > 0 ? (
						<Action href="/mypositions" label="Manage positions" event="overview_positions" />
					) : (
						<Action href="/mint" label="Borrow ZCHF" event="overview_borrow" />
					)}
				</Position>

				<Position
					label="Your FCS"
					value={dash ?? amount(fcs.fcsBalance)}
					unit="FCS"
					badge={roe12m === null ? null : `${pct(roe12m, 1)} return on equity, last 12 months`}
					detail={
						!isConnected
							? "Frankencoin Shares, the protocol's equity"
							: fcs.fcsBalance > 0n
							? "Frankencoin Shares in your wallet"
							: "No Frankencoin Shares yet"
					}
					own={fcs.fcsBalance > 0n ? `worth ${amount(fcsValue)} ZCHF at the current price` : undefined}
				>
					<Action href="/equity" label={fcs.fcsBalance > 0n ? "Invest more" : "Get FCS"} event="overview_invest" />
				</Position>
			</div>

			<AppTitle title="How Frankencoin performs">
				<div className="text-text-secondary">The whole protocol, read from the chain and the Frankencoin API.</div>
			</AppTitle>

			<div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
				<Panel
					label="Backing"
					link={{ label: "System health", href: "/monitoring?tab=health" }}
					value={backingRatio === null ? null : pct(backingRatio, 0)}
					caption="free float collateralization"
					legend={[
						{ name: "Collateral value", color: CHART_GREEN },
						{ name: "Total supply", color: CHART_BLUE },
					]}
					stats={[
						{ value: supply ? `${short(supply)} ZCHF` : null, label: "in circulation on eight chains" },
						{ value: collateralChf ? `${short(collateralChf)} ZCHF` : null, label: "collateral in open positions" },
					]}
				>
					<TimeChart
						series={[
							{
								name: "Collateral value",
								color: CHART_GREEN,
								data: backing.map((p) => [p.t, Math.round(p.collateral)]),
								format: (v) => short(v),
							},
							{
								name: "Total supply",
								color: CHART_BLUE,
								data: backing.map((p) => [p.t, Math.round(p.supply)]),
								format: (v) => short(v),
							},
						]}
					/>
				</Panel>

				<Panel
					label="Savings"
					link={{ label: "Savings", href: "/savings" }}
					value={totalSaved ? `${short(totalSaved)} ZCHF` : null}
					caption="in savings module"
					legend={[
						{ name: "ZCHF in savings", color: CHART_BLUE },
						{ name: "Savings rate", color: CHART_GREEN, dashed: true },
					]}
					stats={[
						{ value: saveRate ? pct(saveRate) : null, label: "a year, set by governance" },
						{ value: paidOut ? `${short(paidOut)} ZCHF` : null, label: "interest paid to savers so far" },
					]}
				>
					<TimeChart
						series={[
							{ name: "ZCHF in savings", color: CHART_BLUE, data: savingsHistory, format: (v) => short(v) },
							{
								name: "Savings rate",
								color: CHART_GREEN,
								data: rateHistory,
								secondary: true,
								format: (v) => `${v.toFixed(1)}%`,
							},
						]}
					/>
				</Panel>

				<Panel
					label="Borrowing"
					link={{ label: "Borrow", href: "/mint" }}
					value={all.minted > 0n ? `${short(num(all.minted))} ZCHF` : null}
					caption={open.length ? `borrowed across ${open.length} open positions` : "borrowed against collateral"}
					legend={[
						{ name: "ZCHF borrowed", color: CHART_BLUE },
						{ name: "Borrowing limit", color: `${CHART_BLUE}40` },
					]}
					stats={[
						{ value: baseRatePPM === undefined ? null : pct(baseRatePPM / 1_000_000), label: "base rate" },
						{ value: cbBtcRate === null ? null : pct(cbBtcRate), label: "effective rate on cbBTC" },
					]}
				>
					<CollateralBars rows={collaterals} />
				</Panel>

				<Panel
					label="Frankencoin Shares"
					link={{ label: "Equity", href: "/equity" }}
					value={fcsView == "price" ? (fcsPrice ? `${whole(fcsPrice)} ZCHF` : null) : roeAll === null ? null : pct(roeAll, 1)}
					caption={fcsView == "price" ? "price of one FCS" : "return on equity a year, since launch"}
					aside={
						<div className="flex rounded-lg bg-card-content-primary p-0.5 text-xs font-semibold">
							{(["price", "roe"] as const).map((v) => (
								<button
									key={v}
									type="button"
									aria-pressed={fcsView == v}
									onClick={() => {
										setFcsView(v);
										track("overview_fcs_view", { view: v });
									}}
									className={`rounded-lg px-3 py-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-card-input-focus ${
										fcsView == v
											? "bg-card-body-primary text-text-active shadow-sm"
											: "text-text-secondary hover:text-text-primary"
									}`}
								>
									{v == "price" ? "Price" : "Return on equity"}
								</button>
							))}
						</div>
					}
					note={
						fcsView == "price"
							? "Price of one FCS in ZCHF."
							: "The protocol's net income in each year, divided by its equity (the reserve FCS holders own), as a yearly rate."
					}
				>
					{fcsView == "price" ? (
						<TimeChart
							series={[
								{ name: "FCS price", color: CHART_BLUE, data: priceHistory, fromZero: false, format: (v) => whole(v) },
							]}
						/>
					) : (
						<YearBars
							color={CHART_BLUE}
							format={(v) => `${v.toFixed(1)}%`}
							bars={roeYears.map((y) => ({
								label: y.complete ? String(y.year) : `${y.year} so far`,
								value: y.roe * 100,
								open: !y.complete,
							}))}
						/>
					)}
				</Panel>
			</div>
		</div>
	);
}

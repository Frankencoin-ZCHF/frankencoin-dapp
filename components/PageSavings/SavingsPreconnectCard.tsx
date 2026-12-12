import { formatUnits } from "viem";
import AppCard from "@components/AppCard";
import BuyZchf from "@components/BuyZchf";
import { formatCurrency } from "@utils";

interface Props {
	/** yearly rate in percent, e.g. 3.5 */
	rate: number;
	/** the amount typed into the deposit input next to this card, 18 decimals */
	amount: bigint;
}

/**
 * Shown on /savings before a wallet is connected. Instead of an empty "connect to adjust" box it answers
 * the question people actually have: what does X ZCHF earn here? The amount comes from the deposit input of the
 * interaction card, so there is only one input. The connect button is the one on the interaction card.
 */
export default function SavingsPreconnectCard({ rate, amount }: Props) {
	const yearly = (Number(formatUnits(amount, 18)) * rate) / 100;

	return (
		<AppCard>
			<div className="text-lg font-bold text-center">Start saving</div>
			{/* the card is as tall as the interaction card next to it, so the content is centered between title and footer */}
			<div className="flex-1 flex flex-col justify-center gap-4">
				<div className="text-center text-text-secondary">
					If you deposit{" "}
					<span className="font-bold text-text-primary">{formatCurrency(formatUnits(amount, 18), 0, 2) ?? "0"} ZCHF</span>, you
					earn
				</div>
				<div className="grid grid-cols-3 gap-2 text-center">
					{[
						{ label: "per year", v: yearly },
						{ label: "per month", v: yearly / 12 },
						{ label: "per day", v: yearly / 365 },
					].map((x) => (
						<div key={x.label} className="rounded-lg bg-card-content-primary p-3">
							<div className="text-xl font-black text-text-primary">+{formatCurrency(x.v, 0, 2)}</div>
							<div className="text-xs text-text-secondary">ZCHF {x.label}</div>
						</div>
					))}
				</div>
				<div className="text-xs text-text-secondary text-center">
					At the current rate of {rate.toFixed(2).replace(/\.?0+$/, "")}% a year, set by governance. A new deposit starts earning
					after a 3-day delay, then interest accrues every block. Withdraw any time.
				</div>
			</div>
			<BuyZchf variant="inline" source="savings_preconnect" footer />
		</AppCard>
	);
}

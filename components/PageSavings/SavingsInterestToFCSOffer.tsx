import { ReactNode, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck } from "@fortawesome/free-solid-svg-icons";
import AppBox from "@components/AppBox";
import AppHeroSteps, { HeroStepState } from "@components/AppHeroSteps";
import AppLink from "@components/AppLink";
import { SavingsChainAccount } from "@hooks";
import SavingsActionInterestToFCS, { InterestFlowStep } from "./SavingsActionInterestToFCS";

interface Props {
	/** the mainnet account, that is where FCS lives */
	savings: SavingsChainAccount;
	/** false when there is no own, connected account to act for */
	enabled: boolean;
	title: string;
	/** the offer text, replaced by the steps as soon as the flow starts */
	intro: ReactNode;
	isLoading: boolean;
	onRefresh: () => void;
}

interface Flow {
	/** steps finished so far, 0 to 3 */
	done: number;
	/** the step waiting for a wallet confirmation or a block; "all" for a batch, where the three go in one */
	current: 1 | 2 | 3 | "all" | null;
	outcome: "running" | "done" | "failed" | null;
}

const IDLE: Flow = { done: 0, current: null, outcome: null };

/**
 * The highlighted box on the Earn card that offers to put the accrued interest into FCS. Once the button is
 * clicked the text gives way to the three steps it takes, turning amber while a step runs and green once it
 * is done. The box stays until the flow is closed: its first step pays the interest out, and with it the
 * reason for the offer is gone.
 */
export default function SavingsInterestToFCSOffer({ savings, enabled, title, intro, isLoading, onRefresh }: Props) {
	const { module, saved, netInterest } = savings;
	const [flow, setFlow] = useState<Flow>(IDLE);

	const onStep = (step: InterestFlowStep) => {
		setFlow((f) => {
			if (step == "batch") return { done: 0, current: "all", outcome: "running" };
			if (step == "withdraw") return { done: 0, current: 1, outcome: "running" };
			if (step == "approve") return { done: 1, current: 2, outcome: "running" };
			if (step == "buy") return { done: 2, current: 3, outcome: "running" };
			if (step == "done") return { done: 3, current: null, outcome: "done" };
			return { ...f, outcome: "failed" };
		});
	};

	const inFlow = flow.outcome != null;
	if (!inFlow && !(enabled && netInterest > 0n)) return null;

	const stateOf = (i: 1 | 2 | 3): HeroStepState | undefined => {
		if (flow.outcome == "done" || i <= flow.done) return "done";
		if (flow.outcome == "running" && (flow.current == "all" || flow.current == i)) return "current";
		return undefined;
	};
	const icon = (i: 1 | 2 | 3) => (stateOf(i) == "done" ? <FontAwesomeIcon icon={faCheck} className="w-3 h-3" /> : i);
	const finished = flow.outcome == "done" || flow.outcome == "failed";

	return (
		<AppBox className="flex flex-col gap-3">
			<div>
				<div className="font-bold text-text-primary">{title}</div>
				{inFlow ? null : <div className="text-sm text-text-secondary">{intro}</div>}
			</div>

			{inFlow ? (
				<AppHeroSteps
					variant="list"
					steps={[
						{
							icon: icon(1),
							state: stateOf(1),
							title: "Pay out interest",
							description: "From the savings module to your wallet",
						},
						{
							icon: icon(2),
							state: stateOf(2),
							title: "Approve ZCHF",
							description: "Only that amount, skipped if already allowed",
						},
						{
							icon: icon(3),
							state: stateOf(3),
							title: "Buy FCS",
							description: "The interest is invested, shares arrive in your wallet",
						},
					]}
				/>
			) : null}

			{finished ? (
				<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
					<span className={flow.outcome == "done" ? "text-text-success" : "text-text-warning"}>
						{flow.outcome == "done"
							? "Your interest is invested in FCS."
							: flow.done > 0
							? "The interest is in your wallet. You can buy FCS with it on the Invest page."
							: "Nothing was changed."}
					</span>
					{flow.outcome == "failed" && flow.done > 0 ? <AppLink className="" label="Go to Invest" href="/equity" /> : null}
					<button
						type="button"
						onClick={() => setFlow(IDLE)}
						className="font-semibold text-text-secondary hover:text-text-primary"
					>
						Close
					</button>
				</div>
			) : null}

			{/* kept while the flow runs, it holds the transactions; the failed flow can be retried while interest is left */}
			{flow.outcome == "running" || (flow.outcome != "done" && netInterest > 0n) ? (
				<SavingsActionInterestToFCS
					savingsModule={module}
					saved={saved}
					interest={netInterest}
					disabled={isLoading}
					onStep={onStep}
					onBusy={(busy) => {
						if (!busy) onRefresh(); // after any outcome, the first step may have paid the interest out
					}}
				/>
			) : null}
		</AppBox>
	);
}

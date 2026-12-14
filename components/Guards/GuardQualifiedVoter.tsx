import React, { useState } from "react";
import { useConnection } from "wagmi";
import { useAppKit } from "@reown/appkit/react";
import { mainnet } from "viem/chains";
import AppButton from "@components/AppButton";
import GovernanceSyncAction from "@components/PageGovernance/GovernanceSyncAction";
import { useQualifiedVotingSystem, useVotesToSync } from "@hooks";
import { WAGMI_CHAINS } from "../../app.config";

interface Props {
	children?: React.ReactNode;
	disabled?: boolean;
	// Chain the guarded action runs on. Veto power only counts on a side chain once the votes have been synced
	// there from mainnet, so until then the guard offers that sync next to a disabled stand-in for the action.
	chainId?: number;
	label?: string; // caption of the stand-in, i.e. of the guarded action
}

// FPS is the default/primary qualification check; FCS is only consulted as a fallback when FPS alone
// doesn't qualify. Each system is checked against its own real on-chain quorum (2% FPS, 1% FCS) — see
// useQualifiedVotingSystem, the single source of truth also used by the actions this guard wraps to pick
// which contract path (and whose helpers) to actually write to.
export default function GuardQualifiedVoter({ children, disabled, chainId = mainnet.id, label }: Props) {
	const { address, isDisconnected } = useConnection();
	const AppKit = useAppKit();

	const { system, helpers, isQualified, isLoading } = useQualifiedVotingSystem(address);
	const sync = useVotesToSync(chainId, isQualified ? address : undefined, helpers, system);

	// which sync has been sent from here and is now on its way to the side chain
	const syncKey = `${chainId}-${address}-${sync.votesToSync?.system}`;
	const [sentSync, setSentSync] = useState<string>();
	const isSyncSent = sentSync === syncKey;

	if (isDisconnected)
		return (
			<AppButton disabled={disabled} onClick={() => AppKit.open()}>
				Connect Wallet
			</AppButton>
		);

	if (isLoading || sync.isLoading)
		return (
			<AppButton disabled isLoading>
				Loading...
			</AppButton>
		);

	if (!isQualified) return <AppButton disabled>Insufficient Votes</AppButton>;

	if (sync.votesToSync) {
		const chainName = WAGMI_CHAINS.find((c) => c.id === chainId)?.name ?? "this chain";
		return (
			<div>
				{/* h-auto: GovernanceSyncAction has a fixed height, the buttons it can end up next to do not */}
				<div className="grid grid-cols-2 gap-2 [&_.btn]:h-auto">
					{isSyncSent ? (
						<AppButton disabled isLoading>
							Syncing
						</AppButton>
					) : (
						<GovernanceSyncAction
							targetChainId={chainId}
							voters={sync.votesToSync.voters}
							system={sync.votesToSync.system}
							label="Sync Votes"
							disabled={disabled}
							onSuccess={() => setSentSync(syncKey)}
						/>
					)}
					<AppButton disabled>{label ?? "Votes Not Synced"}</AppButton>
				</div>
				<div className="mt-2 text-sm text-text-secondary">
					{isSyncSent
						? `Sync sent. It usually takes about 20 minutes to arrive on ${chainName}, this unlocks by itself once it has.`
						: `Your veto power has not been synced from Ethereum to ${chainName} yet. A sync usually takes about 20 minutes to arrive.`}
				</div>
			</div>
		);
	}

	return <>{children}</>;
}

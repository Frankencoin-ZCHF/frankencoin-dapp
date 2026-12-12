import { Address } from "viem";
import Table from "@components/Table";
import TableBody from "@components/Table/TableBody";
import TableHeader from "@components/Table/TableHead";
import TableRowEmpty from "@components/Table/TableRowEmpty";
import { useConnection } from "wagmi";
import { AmplifierPriceView, AmplifierStats } from "../../hooks/useAmplifier";
import { AmplifiedPositionInfo } from "../../hooks/useAmplifiedPositions";
import AmplifierPositionRow, { AmplifierPositionAction } from "./AmplifierPositionRow";

interface Props {
	stats: AmplifierStats;
	priceView: AmplifierPriceView;
	positions: AmplifiedPositionInfo[];
	isLoading: boolean;
	apiError: string;
	overwrite?: Address;
	created?: Address[]; // positions created in this session, listed even while empty and out of range
	onAction: (action: AmplifierPositionAction, position: AmplifiedPositionInfo) => void;
}

export default function AmplifierPositionsTable({
	stats,
	priceView,
	positions,
	isLoading,
	apiError,
	overwrite,
	created = [],
	onAction,
}: Props) {
	const { address: connected } = useConnection();
	const account = overwrite ?? connected;
	const headers = ["Position", "Price Range", `${stats.usdSymbol || "USD"} Part`, `${stats.zchfSymbol} Part`, "Borrowed"];

	// empty positions outside the current price are dead weight: they hold nothing and earn
	// nothing, so they are not listed, not even the account's own. Only a position created in
	// this session stays, otherwise it could not be found to add its first liquidity.
	const visible = positions.filter((position) => {
		const fresh = created.some((address) => address.toLowerCase() === position.address.toLowerCase());
		const empty = position.liquidity === 0n && position.borrowed === 0n;
		const inRange = stats.currentTick >= position.tickLow && stats.currentTick < position.tickHigh;
		return fresh || !empty || inRange;
	});

	return (
		<Table>
			<TableHeader headers={headers} actionCol />
			<TableBody>
				{visible.length == 0 ? (
					<TableRowEmpty>
						{apiError
							? apiError
							: isLoading
							? "Loading amplified positions..."
							: positions.length > 0
							? "This amplifier has no active positions."
							: "This amplifier has no positions yet."}
					</TableRowEmpty>
				) : (
					visible.map((position) => (
						<AmplifierPositionRow
							key={position.address}
							headers={headers}
							stats={stats}
							priceView={priceView}
							position={position}
							account={account}
							onAction={onAction}
						/>
					))
				)}
			</TableBody>
		</Table>
	);
}

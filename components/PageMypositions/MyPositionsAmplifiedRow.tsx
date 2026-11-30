import AppButton from "@components/AppButton";
import AppLink from "@components/AppLink";
import ChainLogo from "@components/ChainLogo";
import DisplayAmount from "@components/DisplayAmount";
import TableRow from "@components/Table/TableRow";
import { useContractUrl } from "@hooks";
import { AmplifierOverview } from "../../hooks/useAmplifier";
import { OwnedAmplifiedPosition } from "../../hooks/useAmplifiedPositions";
import { formatDateTime, isDateExpired, shortenAddress } from "@utils";
import { getAmplifierChain } from "../../utils/amplifierConstants";

interface Props {
	headers: string[];
	tab: string;
	position: OwnedAmplifiedPosition;
	chainId: number;
	overview: AmplifierOverview;
	link: string;
}

export default function MyPositionsAmplifiedRow({ headers, tab, position, chainId, overview, link }: Props) {
	const chain = getAmplifierChain(chainId);
	const url = useContractUrl(position.address, chain);
	const expired = overview.expiration > 0n && isDateExpired(overview.expiration);

	return (
		<TableRow
			headers={headers}
			tab={tab}
			actionCol={
				<AppButton className="h-10" to={link}>
					Manage
				</AppButton>
			}
		>
			<div className="flex flex-col text-left">
				<div className="font-semibold">
					{overview.isLoading ? "Loading..." : `${overview.zchfSymbol} / ${overview.usdSymbol || "?"}`}
				</div>
				<AppLink className="justify-start" label={shortenAddress(position.address)} href={url} external={true} />
			</div>
			<div className="flex items-center justify-end gap-2">
				<ChainLogo chain={chain.name} size={6} />
				<span>{chain.name}</span>
			</div>
			<div className={`flex flex-col ${expired ? "text-text-warning" : ""}`}>
				<span>{overview.expiration > 0n ? formatDateTime(overview.expiration) : "-"}</span>
				{expired && <span className="text-sm">expired</span>}
			</div>
			<div className="flex flex-col">
				<DisplayAmount className="" amount={position.borrowed} digits={18} unit={overview.zchfSymbol} />
			</div>
		</TableRow>
	);
}

import AppButton from "@components/AppButton";
import AppBox from "@components/AppBox";
import ChainLogo from "@components/ChainLogo";
import DisplayAmount from "@components/DisplayAmount";
import DisplayTokenValue from "@components/DisplayTokenValue";
import TableRow from "@components/Table/TableRow";
import { useContractUrl } from "@hooks";
import { AmplifierOverview } from "../../hooks/useAmplifier";
import { OwnedAmplifiedPosition } from "../../hooks/useAmplifiedPositions";
import { FormatType, formatCurrency, isDateExpired } from "@utils";
import { getAmplifierChain } from "../../utils/amplifierConstants";

interface Props {
	headers: string[];
	tab: string;
	position: OwnedAmplifiedPosition;
	chainId: number;
	overview: AmplifierOverview;
	holdings?: { usd: number; zchf: number }; // what the position holds at the current price
	range?: { low: number; high: number };
	priceUnit: string;
	link: string;
}

export default function MyPositionsAmplifiedRow({ headers, tab, position, chainId, overview, holdings, range, priceUnit, link }: Props) {
	const chain = getAmplifierChain(chainId);
	const url = useContractUrl(position.address, chain);
	const expired = overview.expiration > 0n && isDateExpired(overview.expiration);

	const display = (className?: string) => (
		<DisplayTokenValue
			className={className}
			symbol={overview.usdSymbol}
			url={url}
			amount={holdings ? `${formatCurrency(holdings.usd, 2, 2)} ${overview.usdSymbol}` : overview.isLoading ? "Loading..." : "—"}
			value={
				<>
					{holdings ? `${formatCurrency(holdings.zchf, 2, 2)} ${overview.zchfSymbol}` : "—"}
					{expired && <span className="block text-sm text-text-warning">expired</span>}
				</>
			}
			valueClassName=""
		/>
	);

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
			<div className="flex flex-col max-md:mb-5">
				{/* desktop view */}
				<div className="max-md:hidden">{display()}</div>
				{/* mobile view */}
				<AppBox className="md:hidden">{display("justify-items-center items-center")}</AppBox>
			</div>
			<div className="flex items-center justify-end gap-2">
				<ChainLogo chain={chain.name} size={6} />
				<span>{chain.name}</span>
			</div>
			<div className="flex flex-col">
				<span>
					{range ? `${formatCurrency(range.low, 2, 4, FormatType.us)} - ${formatCurrency(range.high, 2, 4, FormatType.us)}` : "-"}
				</span>
				{range && <span className="text-sm text-text-secondary">{priceUnit}</span>}
			</div>
			<div className="flex flex-col">
				<DisplayAmount className="" amount={position.borrowed} digits={18} unit={overview.zchfSymbol} />
			</div>
		</TableRow>
	);
}

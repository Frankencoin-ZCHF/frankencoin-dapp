import { formatCurrency } from "@utils";
import { useContractUrl } from "../../hooks/useContractUrl";
import { formatUnits, zeroAddress } from "viem";
import { PositionQuery } from "@frankencoin/api";
import DisplayTokenValue from "@components/DisplayTokenValue";

interface Props {
	position: PositionQuery;
	collateralPrice: number;
	zchfPrice: number;
	className?: string;
}

export default function MyPositionsDisplayCollateral({ position, collateralPrice, zchfPrice, className }: Props) {
	const url = useContractUrl(position.position || zeroAddress);

	const collateralSize: number = parseFloat(formatUnits(BigInt(position.collateralBalance), position.collateralDecimals));
	const collateralValue: number = (collateralSize * collateralPrice) / zchfPrice;

	return (
		<DisplayTokenValue
			className={className}
			symbol={position.collateralSymbol}
			url={url}
			amount={
				<>
					{formatCurrency(collateralSize, 2, 2) + " " + position.collateralSymbol}
					<span className="text-sm">{position.version == 2 ? " v2" : " v1"}</span>
				</>
			}
			value={collateralPrice > 0 ? `${formatCurrency(collateralValue, 2, 2)} ZCHF` : "—"}
		/>
	);
}

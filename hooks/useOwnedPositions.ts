import { useConnection } from "wagmi";
import { PositionQuery } from "@frankencoin/api";
import { EMPTY_ARRAY, useOwnedPositions as useOwnerPositions } from "@data";

/**
 * What the My Positions page lists for the connected wallet: every open position, with or without debt,
 * plus closed or denied ones that still hold collateral. Empty without a wallet.
 */
export const useOwnedPositions = (): PositionQuery[] => {
	const { address } = useConnection();
	const owned = useOwnerPositions(address);
	if (!address) return EMPTY_ARRAY;

	return owned.filter((p) => !(p.closed || p.denied) || BigInt(p.collateralBalance) >= BigInt(p.minimumCollateral));
};

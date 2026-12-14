import { useSelector } from "react-redux";
import { useConnection } from "wagmi";
import { PositionQuery } from "@frankencoin/api";
import { normalizeAddress } from "../utils/format";
import { RootState } from "../redux/redux.store";

/**
 * What the My Positions page lists for the connected wallet: every open position, with or without debt,
 * plus closed or denied ones that still hold collateral. Empty without a wallet.
 */
export const useOwnedPositions = (): PositionQuery[] => {
	const { address } = useConnection();
	const list = useSelector((state: RootState) => state.positions.list.list);
	if (!address) return [];

	const owner = normalizeAddress(address);
	return list.filter(
		(p) => normalizeAddress(p.owner) == owner && (!(p.closed || p.denied) || BigInt(p.collateralBalance) >= BigInt(p.minimumCollateral))
	);
};

import { PositionQuery, ApiPositionsListing, ApiPositionsOwners, ApiPositionsMapping } from "@frankencoin/api";
import { createSlice, Dispatch } from "@reduxjs/toolkit";
import { uniqueValues, showErrorToast } from "@utils";
import { CONFIG, FRANKENCOIN_API_CLIENT } from "../../app.config";
import {
	PositionsState,
	DispatchBoolean,
	DispatchPositionQueryArray,
	DispatchPositionQueryArray2,
	DispatchApiPositionsListing,
	DispatchApiPositionsOwners,
	DispatchApiPositionsMapping,
} from "./positions.types";

// --------------------------------------------------------------------------------

export const initialState: PositionsState = {
	error: null,
	loaded: false,

	list: { num: 0, list: [] },
	mapping: { num: 0, addresses: [], map: {} },
	owners: { num: 0, owners: [], map: {} },

	openPositions: [],
	closedPositions: [],
	openPositionsByCollateral: [],
};

// --------------------------------------------------------------------------------

export const slice = createSlice({
	name: "positions",
	initialState,
	reducers: {
		// HAS ERROR
		hasError(state, action: { payload: string }) {
			state.error = action.payload;
		},

		// SET LOADED
		setLoaded: (state, action: { payload: boolean }) => {
			state.loaded = action.payload;
		},

		// -------------------------------------
		// SET LIST
		setList: (state, action: { payload: ApiPositionsListing }) => {
			state.list = action.payload;
		},

		// -------------------------------------
		// SET LIST Mapping
		setListMapping: (state, action: { payload: ApiPositionsMapping }) => {
			state.mapping = action.payload;
		},

		// SET OWNERS POSITIOS
		setOwnersPositions: (state, action: { payload: ApiPositionsOwners }) => {
			state.owners = action.payload;
		},

		// -------------------------------------
		// SET OPEN POSITIONS
		setOpenPositions: (state, action: { payload: PositionQuery[] }) => {
			state.openPositions = action.payload;
		},

		// SET CLOSED POSITIONS
		setClosedPositions: (state, action: { payload: PositionQuery[] }) => {
			state.closedPositions = action.payload;
		},

		// SET OPEN POSITIONS BY COLLATERAL
		setOpenPositionsByCollateral: (state, action: { payload: PositionQuery[][] }) => {
			state.openPositionsByCollateral = action.payload;
		},
	},
});

export const reducer = slice.reducer;
export const actions = slice.actions;

// --------------------------------------------------------------------------------
export const fetchPositionsList =
	() =>
	async (
		dispatch: Dispatch<
			| DispatchBoolean
			| DispatchApiPositionsListing
			| DispatchApiPositionsMapping
			| DispatchApiPositionsOwners
			| DispatchPositionQueryArray
			| DispatchPositionQueryArray2
		>
	) => {
		// ---------------------------------------------------------------
		CONFIG.verbose && console.log("Loading [REDUX]: PositionsList");

		try {
			// ---------------------------------------------------------------
			// Query raw data from backend api;
			const response1 = await FRANKENCOIN_API_CLIENT.get("/positions/list");
			dispatch(slice.actions.setList(response1.data as ApiPositionsListing));

			const responseMapping = await FRANKENCOIN_API_CLIENT.get("/positions/mapping");
			dispatch(slice.actions.setListMapping(responseMapping.data as ApiPositionsMapping));

			const response2 = await FRANKENCOIN_API_CLIENT.get("/positions/owners");
			dispatch(slice.actions.setOwnersPositions(response2.data as ApiPositionsOwners));

			// ---------------------------------------------------------------
			// filter positions and dispatch
			const listArray = response1.data.list as PositionQuery[];
			const openPositions = listArray.filter(
				(position) => !position.denied && !position.closed && BigInt(position.collateralBalance) > 0n
			);
			const collateralAddresses = openPositions.map((position) => position.collateral).filter(uniqueValues);

			const closedPositions = listArray.filter((position) => position.closed);
			const openPositionsByCollateral = collateralAddresses.map((con) =>
				openPositions.filter((position) => position.collateral == con)
			);

			dispatch(slice.actions.setOpenPositions(openPositions));
			dispatch(slice.actions.setClosedPositions(closedPositions));
			dispatch(slice.actions.setOpenPositionsByCollateral(openPositionsByCollateral));
		} catch (error) {
			// ---------------------------------------------------------------
			// Error, show toast message
			showErrorToast({ message: "Fetching PositionsList", error });
		} finally {
			// ---------------------------------------------------------------
			// @dev: the boot gate in BlockUpdater waits on this flag. It has to be set even when a
			// request failed, otherwise a single dead endpoint stalls the whole app until the breaker.
			dispatch(slice.actions.setLoaded(true));
		}
	};

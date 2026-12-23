import { createSlice, Dispatch } from "@reduxjs/toolkit";
import { CONFIG, FRANKENCOIN_API_CLIENT } from "../../app.config";
import { showErrorToast } from "@utils";
import {
	DispatchApiLeadrateInfo,
	DispatchApiLeadrateRate,
	DispatchApiSavingsActivity,
	DispatchApiSavingsInfo,
	DispatchBoolean,
	SavingsState,
} from "./savings.types";
import { ApiLeadrateInfo, ApiLeadrateRate, ApiSavingsInfo, ApiSavingsActivity } from "@frankencoin/api";
import { Address, zeroAddress } from "viem";

// --------------------------------------------------------------------------------

export const initialState: SavingsState = {
	error: null,

	leadrateLoaded: false,
	leadrateInfo: {
		rate: {} as ApiLeadrateInfo["rate"],
		proposed: {} as ApiLeadrateInfo["proposed"],
		open: {} as ApiLeadrateInfo["open"],
	},
	leadrateRate: {
		rate: {} as ApiLeadrateRate["rate"],
		list: {} as ApiLeadrateRate["list"],
	},

	savingsLoaded: false,
	savingsInfo: {
		status: {} as ApiSavingsInfo["status"],
		totalInterest: {} as ApiSavingsInfo["totalInterest"],
		totalBalance: {} as ApiSavingsInfo["totalBalance"],
		ratioOfSupply: 0,
	},
	savingsActivity: [],
};

// --------------------------------------------------------------------------------

export const slice = createSlice({
	name: "savings",
	initialState,
	reducers: {
		// HAS ERROR
		hasError(state, action: { payload: string }) {
			state.error = action.payload;
		},

		// SET LOADED
		setLeadrateLoaded: (state, action: { payload: boolean }) => {
			state.leadrateLoaded = action.payload;
		},
		setLeadrateInfo: (state, action: { payload: ApiLeadrateInfo }) => {
			state.leadrateInfo = action.payload;
		},
		setLeadrateRate: (state, action: { payload: ApiLeadrateRate }) => {
			state.leadrateRate = action.payload;
		},

		setSavingsLoaded: (state, action: { payload: boolean }) => {
			state.savingsLoaded = action.payload;
		},
		setSavingsInfo: (state, action: { payload: ApiSavingsInfo }) => {
			state.savingsInfo = action.payload;
		},
		setSavingsActivity: (state, action: { payload: ApiSavingsActivity }) => {
			state.savingsActivity = action.payload;
		},
	},
});

export const reducer = slice.reducer;
export const actions = slice.actions;

// --------------------------------------------------------------------------------
export const fetchLeadrate = () => async (dispatch: Dispatch<DispatchBoolean | DispatchApiLeadrateInfo | DispatchApiLeadrateRate>) => {
	// ---------------------------------------------------------------
	CONFIG.verbose && console.log("Loading [REDUX]: Leadrate");

	try {
		// ---------------------------------------------------------------
		// Query raw data from backend api
		const response1 = await FRANKENCOIN_API_CLIENT.get<ApiLeadrateInfo>("/savings/leadrate/info");
		dispatch(slice.actions.setLeadrateInfo(response1.data));

		const response2 = await FRANKENCOIN_API_CLIENT.get<ApiLeadrateRate>("/savings/leadrate/rates");
		dispatch(slice.actions.setLeadrateRate(response2.data));
	} catch (error) {
		// ---------------------------------------------------------------
		// Error, show toast message
		showErrorToast({ message: "Fetching Leadrate", error });
	} finally {
		// ---------------------------------------------------------------
		// @dev: the boot gate in BlockUpdater waits on this flag. It has to be set even when a
		// request failed, otherwise a single dead endpoint stalls the whole app until the breaker.
		dispatch(slice.actions.setLeadrateLoaded(true));
	}
};

// --------------------------------------------------------------------------------
export const fetchSavings =
	(account: Address = zeroAddress) =>
	async (dispatch: Dispatch<DispatchBoolean | DispatchApiSavingsInfo | DispatchApiSavingsActivity>) => {
		// ---------------------------------------------------------------
		CONFIG.verbose && console.log("Loading [REDUX]: Savings");

		try {
			// ---------------------------------------------------------------
			// Query raw data from backend api
			const response = await FRANKENCOIN_API_CLIENT.get<ApiSavingsInfo>("/savings/core/info");
			dispatch(slice.actions.setSavingsInfo(response.data));
		} catch (error) {
			// ---------------------------------------------------------------
			// Error, show toast message
			showErrorToast({ message: "Fetching Savings", error });
		} finally {
			// ---------------------------------------------------------------
			// @dev: the boot gate in BlockUpdater waits on this flag, so it only covers the shared info above.
			// It has to be set even when the request failed, otherwise a dead endpoint stalls the app until the breaker.
			dispatch(slice.actions.setSavingsLoaded(true));
		}

		// ---------------------------------------------------------------
		// @dev: the activity history comes from the indexer and only matters for a real account.
		// It is optional: a failure must not raise a toast on every page load while the indexer is down.
		if (account == zeroAddress) {
			dispatch(slice.actions.setSavingsActivity([]));
			return;
		}

		try {
			const response = await FRANKENCOIN_API_CLIENT.get<ApiSavingsActivity>(`/savings/core/activity/${account}`);
			dispatch(slice.actions.setSavingsActivity(response.data));
		} catch (error) {
			console.error(`Fetching Savings activity for ${account}`, error);
		}
	};

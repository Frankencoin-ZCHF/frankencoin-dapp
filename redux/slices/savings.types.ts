import { ApiLeadrateInfo, ApiLeadrateRate, ApiSavingsActivity, ApiSavingsInfo } from "@frankencoin/api";

// --------------------------------------------------------------------------------
export type SavingsState = {
	error: string | null;

	leadrateLoaded: boolean;
	leadrateInfo: ApiLeadrateInfo;
	leadrateRate: ApiLeadrateRate;

	savingsLoaded: boolean;
	savingsInfo: ApiSavingsInfo;
	savingsActivity: ApiSavingsActivity;
};

// --------------------------------------------------------------------------------
export type DispatchBoolean = {
	type: string;
	payload: Boolean;
};

export type DispatchApiLeadrateInfo = {
	type: string;
	payload: ApiLeadrateInfo;
};

export type DispatchApiLeadrateRate = {
	type: string;
	payload: ApiLeadrateRate;
};

export type DispatchApiSavingsInfo = {
	type: string;
	payload: ApiSavingsInfo;
};

export type DispatchApiSavingsActivity = {
	type: string;
	payload: ApiSavingsActivity;
};

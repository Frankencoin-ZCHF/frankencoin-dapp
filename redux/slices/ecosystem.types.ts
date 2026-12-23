import {
	ApiEcosystemCollateralStats,
	ApiEcosystemFpsInfo,
	ApiEcosystemFrankencoinInfo,
	ApiEcosystemFrankencoinSupply,
	ApiMinterListing,
} from "@frankencoin/api";

// --------------------------------------------------------------------------------
export type EcosystemState = {
	error: string | null;
	loaded: boolean;

	collateralStats: ApiEcosystemCollateralStats;
	fpsInfo: ApiEcosystemFpsInfo;
	frankencoinInfo: ApiEcosystemFrankencoinInfo;
	frankencoinMinters: ApiMinterListing;
	frankencoinSupply: ApiEcosystemFrankencoinSupply;
};

// --------------------------------------------------------------------------------
export type DispatchBoolean = {
	type: string;
	payload: Boolean;
};

export type DispatchApiEcosystemCollateralStats = {
	type: string;
	payload: ApiEcosystemCollateralStats;
};

export type DispatchApiEcosystemFpsInfo = {
	type: string;
	payload: ApiEcosystemFpsInfo;
};

export type DispatchApiEcosystemFrankencoinInfo = {
	type: string;
	payload: ApiEcosystemFrankencoinInfo;
};

export type DispatchApiEcosystemFrankencoinMinters = {
	type: string;
	payload: ApiMinterListing;
};

export type DispatchApiEcosystemFrankencoinSupply = {
	type: string;
	payload: ApiEcosystemFrankencoinSupply;
};

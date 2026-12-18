import { useQuery } from "@tanstack/react-query";
import { Address } from "viem";
import { ApiFpsYearlyRow, ReportingToken } from "@frankencoin/api";
import { EMPTY_ARRAY, addr, yearlyReportQuery } from "@data";

export const useFPSYearlyReport = (address: Address | undefined, token: ReportingToken = "combined"): ApiFpsYearlyRow[] => {
	const { data } = useQuery(yearlyReportQuery(address && addr(address), token));
	return data ?? EMPTY_ARRAY;
};

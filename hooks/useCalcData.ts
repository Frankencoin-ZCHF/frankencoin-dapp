import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { dailyLogQuery, leadrateRatesQuery } from "@data";
import { CalcData, buildCalcData } from "../utils/calculator";

/** Protocol history for the "what if" calculator, built from the shared daily log and lead rate queries. */
export function useCalcData(): { data: CalcData | null; error: boolean } {
	const daily = useQuery(dailyLogQuery);
	const rates = useQuery(leadrateRatesQuery);

	const data = useMemo(() => (daily.data && rates.data ? buildCalcData(daily.data, rates.data) : null), [daily.data, rates.data]);
	return { data, error: daily.isError || rates.isError };
}

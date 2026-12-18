import { Address } from "viem";

/** One shared empty array: a hook returning `data ?? EMPTY_ARRAY` keeps a stable reference while loading. */
export const EMPTY_ARRAY: never[] = [];

/** The API and the indexer use lowercase addresses everywhere. */
export const addr = (a: string): Address => a.toLowerCase() as Address;

export function indexBy<T, K extends string | number>(items: readonly T[], key: (item: T) => K): Record<K, T> {
	const out = {} as Record<K, T>;
	for (const item of items) out[key(item)] = item;
	return out;
}

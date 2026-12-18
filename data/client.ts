import { CONFIG } from "../app.config";
import type { Paginated } from "@frankencoin/api";

/**
 * Network access of the app. Two sources, nothing else:
 *   - the Frankencoin API (REST)  -> `apiGet`, `apiAll`
 *   - the Ponder indexer (GraphQL) -> `ponderAll`
 * Caching, deduplication and refetching are NOT done here, that is the job of the one QueryClient (see queryClient.ts).
 */

export class HttpError extends Error {
	constructor(public readonly status: number, message: string) {
		super(message);
		this.name = "HttpError";
	}
}

type Param = string | number | boolean | null | undefined;
export type Params = Record<string, Param>;

const TIMEOUT_MS = 30_000;
const PAGE_SIZE = 500;
const MAX_PAGES = 200;

function url(base: string, path: string, params?: Params): string {
	const u = new URL(path.replace(/^\//, ""), base.replace(/\/+$/, "") + "/");
	for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== null && v !== "") u.searchParams.set(k, String(v));
	return u.toString();
}

function signalOf(signal?: AbortSignal): AbortSignal {
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/** GET a JSON resource of the Frankencoin API. */
export async function apiGet<T>(path: string, params?: Params, signal?: AbortSignal): Promise<T> {
	const res = await fetch(url(CONFIG.api, path, params), { signal: signalOf(signal) });
	if (!res.ok) throw new HttpError(res.status, `${path} answered ${res.status}`);
	return (await res.json()) as T;
}

/** Every item of a paginated API list (`{ items, next }`). A failed page fails the whole read, never a partial result. */
export async function apiAll<T>(path: string, params?: Params, signal?: AbortSignal): Promise<T[]> {
	const items: T[] = [];
	let after: string | null = null;

	for (let i = 0; i < MAX_PAGES; i++) {
		const page: Paginated<T> = await apiGet<Paginated<T>>(path, { ...params, limit: PAGE_SIZE, after }, signal);
		items.push(...page.items);
		if (!page.next) return items;
		after = page.next;
	}
	throw new Error(`${path} exceeded ${MAX_PAGES} pages`);
}

// --------------------------------------------------------------------------------
// Ponder (GraphQL)

type PonderPage<T> = { items: T[]; pageInfo: { endCursor: string | null; hasNextPage: boolean } };
export type PonderWhere = Record<string, string | number | boolean>;

/**
 * Every row of one Ponder table. `table` is the GraphQL root field (e.g. `equityDelegations`), `fields` the selected columns.
 * Ponder caps a page at 1000 rows, so the cursor is walked until the end.
 */
export async function ponderAll<T>(
	table: string,
	fields: readonly (keyof T & string)[],
	opts: { where?: PonderWhere; orderBy?: string; orderDirection?: "asc" | "desc"; signal?: AbortSignal } = {}
): Promise<T[]> {
	const where = Object.entries(opts.where ?? {})
		.map(([k, v]) => `${k}: ${JSON.stringify(v)}`)
		.join(", ");
	const args = [
		where && `where: { ${where} }`,
		opts.orderBy && `orderBy: "${opts.orderBy}"`,
		opts.orderDirection && `orderDirection: "${opts.orderDirection}"`,
		"limit: 1000",
		"after: $after",
	]
		.filter(Boolean)
		.join(", ");
	const query = `query ($after: String) { ${table}(${args}) { items { ${fields.join(" ")} } pageInfo { endCursor hasNextPage } } }`;

	const rows: T[] = [];
	let after: string | null = null;

	for (let i = 0; i < MAX_PAGES; i++) {
		const res = await fetch(CONFIG.ponder, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ query, variables: { after } }),
			signal: signalOf(opts.signal),
		});
		const body = await res.json().catch(() => undefined);
		if (!res.ok || body?.errors || !body?.data?.[table]) {
			throw new HttpError(res.status, `indexer ${table}: ${body?.errors?.[0]?.message ?? res.status}`);
		}

		const page = body.data[table] as PonderPage<T>;
		rows.push(...page.items);
		if (!page.pageInfo.hasNextPage) return rows;
		after = page.pageInfo.endCursor;
	}
	throw new Error(`indexer ${table} exceeded ${MAX_PAGES} pages`);
}

/** Plain GET against the indexer (`/ready`, `/state`, ...). */
export async function ponderGet<T>(path: string, signal?: AbortSignal): Promise<T> {
	const res = await fetch(url(CONFIG.ponder, path), { signal: signalOf(signal) });
	if (!res.ok) throw new HttpError(res.status, `${path} answered ${res.status}`);
	return (await res.json()) as T;
}

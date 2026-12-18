/** Three-way comparison of bigints, for table sorting. Never goes through `Number`, so wei values keep their precision. */
export const compareBigInt = (a: bigint, b: bigint): number => (a > b ? 1 : a < b ? -1 : 0);

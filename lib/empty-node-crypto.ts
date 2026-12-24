// Browser-safe stub for server-only `node:crypto` imports inside shared core barrels.
export function createHash(): never {
	throw new Error("node:crypto is server-only");
}

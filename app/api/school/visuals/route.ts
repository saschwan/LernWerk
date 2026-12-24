import { queryVerifiedVisuals } from "@/src/server";

export const dynamic = "force-dynamic";

function parseVisualIds(url: URL): string[] {
	const rawParams = url.searchParams.getAll("visualIds");
	const ids: string[] = [];
	for (const raw of rawParams) {
		for (const part of raw.split(",")) {
			const trimmed = part.trim();
			if (trimmed) ids.push(trimmed);
		}
	}
	return ids;
}

export async function GET(req: Request) {
	const url = new URL(req.url);
	const subjectId = url.searchParams.get("subjectId")?.trim() || undefined;
	const query = (url.searchParams.get("q") ?? url.searchParams.get("query"))?.trim() || undefined;
	const visualIds = parseVisualIds(url);
	const allowOnlineRaw = url.searchParams.get("allowOnline")?.trim().toLowerCase();
	const allowOnlineQuery = allowOnlineRaw === "1" || allowOnlineRaw === "true";

	const result = await queryVerifiedVisuals({
		...(visualIds.length > 0 ? { visualIds } : {}),
		...(subjectId ? { subjectId } : {}),
		...(query ? { query } : {}),
		allowOnlineQuery,
	});

	return Response.json(result);
}

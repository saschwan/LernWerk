import { buildClearSessionCookieHeader } from "@/src/server";

export const dynamic = "force-dynamic";

export async function POST() {
	return Response.json(
		{ ok: true },
		{
			status: 200,
			headers: {
				"Set-Cookie": buildClearSessionCookieHeader(),
				"Cache-Control": "no-store",
			},
		},
	);
}

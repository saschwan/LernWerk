import {
	ensureDemoGeminiSettings,
	getAuthUserFromRequest,
	listDemoAccountPreviews,
} from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
	ensureDemoGeminiSettings();
	const user = await getAuthUserFromRequest(req);
	return Response.json(
		{
			user,
			demoAccounts: listDemoAccountPreviews(),
		},
		{
			status: 200,
			headers: {
				"Cache-Control": "no-store",
			},
		},
	);
}

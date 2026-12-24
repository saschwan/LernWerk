import {
	createOrUpdateTopic,
	enforceTeacherApiAccess,
	getSchoolDashboardData,
	type TopicUpsertInput,
} from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(req: Request) {
	const guard = await enforceTeacherApiAccess(req);
	if ("response" in guard) return guard.response;

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	if (typeof body.title !== "string" || !body.title.trim()) {
		return Response.json({ error: "Thementitel darf nicht leer sein." }, { status: 400 });
	}
	if (typeof body.subjectId !== "string" || !body.subjectId.trim()) {
		return Response.json({ error: "Fach-ID (subjectId) ist erforderlich." }, { status: 400 });
	}

	try {
		const { topic } = createOrUpdateTopic(body as unknown as TopicUpsertInput);
		return Response.json({ topic, ...getSchoolDashboardData() });
	} catch (error) {
		const message = error instanceof Error ? error.message : "Thema konnte nicht gespeichert werden.";
		return Response.json({ error: message }, { status: 400 });
	}
}

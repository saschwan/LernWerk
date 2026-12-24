import {
	createOrUpdateTopic,
	deleteTopic,
	enforceTeacherApiAccess,
	getSchoolDashboardData,
	type TopicUpsertInput,
} from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
	const guard = await enforceTeacherApiAccess(req);
	if ("response" in guard) return guard.response;

	const { id } = await context.params;
	if (!id?.trim()) {
		return Response.json({ error: "Themen-ID fehlt." }, { status: 400 });
	}

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	if (body.title !== undefined && (typeof body.title !== "string" || !body.title.trim())) {
		return Response.json({ error: "Thementitel darf nicht leer sein." }, { status: 400 });
	}
	if (body.subjectId !== undefined && (typeof body.subjectId !== "string" || !body.subjectId.trim())) {
		return Response.json({ error: "Fach-ID (subjectId) darf nicht leer sein." }, { status: 400 });
	}

	const existing = getSchoolDashboardData().state.topics.find((t) => t.id === id);
	const title = typeof body.title === "string" ? body.title : (existing?.title ?? "");
	const subjectId = typeof body.subjectId === "string" ? body.subjectId : (existing?.subjectId ?? "");

	try {
		const payload: TopicUpsertInput = {
			...(body as unknown as Partial<TopicUpsertInput>),
			id,
			title,
			subjectId,
		};
		const { topic } = createOrUpdateTopic(payload);
		return Response.json({ topic, ...getSchoolDashboardData() });
	} catch (error) {
		const message = error instanceof Error ? error.message : "Thema konnte nicht aktualisiert werden.";
		return Response.json({ error: message }, { status: 400 });
	}
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
	const guard = await enforceTeacherApiAccess(req);
	if ("response" in guard) return guard.response;

	const { id } = await context.params;
	if (!id?.trim()) {
		return Response.json({ error: "Themen-ID fehlt." }, { status: 400 });
	}

	const { deleted } = deleteTopic(id);
	if (!deleted) {
		return Response.json({ error: `Thema nicht gefunden: ${id}` }, { status: 404 });
	}

	return Response.json({ deleted: true, ...getSchoolDashboardData() });
}

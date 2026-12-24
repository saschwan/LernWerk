import {
	enforceAuthenticatedApiAccess,
	ensureSchoolState,
	launchStudentTopicSession,
} from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(req: Request) {
	const auth = await enforceAuthenticatedApiAccess(req);
	if ("response" in auth) return auth.response;

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	if (typeof body.topicId !== "string" || !body.topicId.trim()) {
		return Response.json({ error: "Themen-ID (topicId) ist erforderlich." }, { status: 400 });
	}

	if (body.mode !== undefined && body.mode !== "teach" && body.mode !== "practice") {
		return Response.json({ error: 'mode muss "teach" oder "practice" sein.' }, { status: 400 });
	}

	if (body.studentId !== undefined && typeof body.studentId !== "string") {
		return Response.json({ error: "studentId muss ein Text sein." }, { status: 400 });
	}

	let studentId: string;
	if (auth.authUser?.role === "student") {
		if (!auth.authUser.studentId) {
			return Response.json({ error: "Kein Schülerprofil zugeordnet." }, { status: 403 });
		}
		studentId = auth.authUser.studentId;
	} else {
		const state = ensureSchoolState();
		studentId =
			typeof body.studentId === "string" && body.studentId.trim()
				? body.studentId.trim()
				: state.activeStudentId;
	}

	if (!studentId) {
		return Response.json({ error: "Schüler-ID (studentId) ist erforderlich." }, { status: 400 });
	}

	try {
		const result = launchStudentTopicSession({
			studentId,
			topicId: body.topicId.trim(),
			mode: body.mode as "teach" | "practice" | undefined,
		});
		return Response.json(result);
	} catch (error) {
		const message = error instanceof Error ? error.message : "Lernsitzung konnte nicht gestartet werden.";
		const status = message.includes("nicht gefunden") ? 404 : 400;
		return Response.json({ error: message }, { status });
	}
}

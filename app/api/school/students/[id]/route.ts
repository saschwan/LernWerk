import type { StudentTopicOverride } from "@/src/core";
import {
	addTeacherImpulse,
	enforceTeacherApiAccess,
	getSchoolDashboardData,
	updateStudentProfile,
	type StudentProfilePatch,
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
		return Response.json({ error: "Schüler-ID fehlt." }, { status: 400 });
	}

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	const patch: StudentProfilePatch = {};

	if (body.teacherNote !== undefined) {
		if (typeof body.teacherNote !== "string") {
			return Response.json({ error: "teacherNote muss ein Text sein." }, { status: 400 });
		}
		patch.teacherNote = body.teacherNote;
	}

	if (body.weeklyGoalMinutes !== undefined) {
		if (typeof body.weeklyGoalMinutes !== "number" || !Number.isFinite(body.weeklyGoalMinutes)) {
			return Response.json({ error: "weeklyGoalMinutes muss eine Zahl sein." }, { status: 400 });
		}
		patch.weeklyGoalMinutes = body.weeklyGoalMinutes;
	}

	if (body.assignedTopicIds !== undefined) {
		if (!Array.isArray(body.assignedTopicIds)) {
			return Response.json({ error: "assignedTopicIds muss eine Liste sein." }, { status: 400 });
		}
		patch.assignedTopicIds = body.assignedTopicIds.filter((x): x is string => typeof x === "string");
	}

	if (body.topicOverrides !== undefined) {
		if (!isPlainObject(body.topicOverrides)) {
			return Response.json({ error: "topicOverrides muss ein Objekt sein." }, { status: 400 });
		}
		patch.topicOverrides = body.topicOverrides as Record<string, StudentTopicOverride | null>;
	}

	try {
		const { student } = updateStudentProfile(id, patch);
		return Response.json({ student, ...getSchoolDashboardData() });
	} catch (error) {
		const message = error instanceof Error ? error.message : "Schülerprofil konnte nicht aktualisiert werden.";
		const status = message.includes("nicht gefunden") ? 404 : 400;
		return Response.json({ error: message }, { status });
	}
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
	const guard = await enforceTeacherApiAccess(req);
	if ("response" in guard) return guard.response;

	const { id } = await context.params;
	if (!id?.trim()) {
		return Response.json({ error: "Schüler-ID fehlt." }, { status: 400 });
	}

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	if (typeof body.topicId !== "string" || !body.topicId.trim()) {
		return Response.json({ error: "Themen-ID (topicId) ist erforderlich." }, { status: 400 });
	}
	if (typeof body.message !== "string" || !body.message.trim()) {
		return Response.json({ error: "Impuls-Nachricht darf nicht leer sein." }, { status: 400 });
	}

	try {
		const { impulse } = addTeacherImpulse(id, body.topicId.trim(), body.message);
		return Response.json({ impulse, ...getSchoolDashboardData() });
	} catch (error) {
		const message = error instanceof Error ? error.message : "Impuls konnte nicht gesendet werden.";
		const status = message.includes("nicht gefunden") ? 404 : 400;
		return Response.json({ error: message }, { status });
	}
}

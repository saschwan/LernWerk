import {
	applySyllabusToClass,
	assignTopicToClass,
	enforceTeacherApiAccess,
	getSchoolDashboardData,
} from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Teacher-only syllabus endpoint (POST /api/school/syllabus):
 * - `{ action: "apply", classId, syllabusId }` → applies a Swiss Lehrplan 21 preset to a class
 * - `{ action: "assign_class_topic", classId, topicId, assigned }` → assigns/unassigns a topic for all students in class
 */
export async function POST(req: Request) {
	const guard = await enforceTeacherApiAccess(req);
	if ("response" in guard) return guard.response;

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	const action = typeof body.action === "string" ? body.action : "apply";

	try {
		if (action === "assign_class_topic") {
			const classId = typeof body.classId === "string" ? body.classId.trim() : "";
			const topicId = typeof body.topicId === "string" ? body.topicId.trim() : "";
			const assigned = Boolean(body.assigned);
			if (!classId || !topicId) {
				return Response.json({ error: "classId und topicId sind erforderlich." }, { status: 400 });
			}
			assignTopicToClass({ classId, topicId, assigned });
			return Response.json({ ok: true, ...getSchoolDashboardData() });
		}

		const classId = typeof body.classId === "string" ? body.classId.trim() : "";
		const syllabusId = typeof body.syllabusId === "string" ? body.syllabusId.trim() : "";
		if (!classId || !syllabusId) {
			return Response.json({ error: "classId und syllabusId sind erforderlich." }, { status: 400 });
		}
		const result = applySyllabusToClass({ classId, syllabusId });
		return Response.json({
			ok: true,
			addedTopicsCount: result.addedTopicsCount,
			...getSchoolDashboardData(),
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : "Lehrplan konnte nicht angewendet werden.";
		return Response.json({ error: message }, { status: 400 });
	}
}

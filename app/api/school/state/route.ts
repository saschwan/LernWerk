import type { SchoolRole } from "@/src/core";
import { getSchoolDashboardData, updateSchoolContext, type UpdateSchoolContextPatch } from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
	return Response.json(getSchoolDashboardData());
}

export async function PUT(req: Request) {
	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	const patch: UpdateSchoolContextPatch = {};

	if (body.activeRole !== undefined) {
		if (body.activeRole !== "teacher" && body.activeRole !== "student") {
			return Response.json(
				{ error: 'activeRole muss "teacher" oder "student" sein.' },
				{ status: 400 },
			);
		}
		patch.activeRole = body.activeRole as SchoolRole;
	}

	if (body.activeClassId !== undefined) {
		if (typeof body.activeClassId !== "string" || !body.activeClassId.trim()) {
			return Response.json({ error: "activeClassId muss ein nicht-leerer Text sein." }, { status: 400 });
		}
		patch.activeClassId = body.activeClassId.trim();
	}

	if (body.activeStudentId !== undefined) {
		if (typeof body.activeStudentId !== "string" || !body.activeStudentId.trim()) {
			return Response.json({ error: "activeStudentId muss ein nicht-leerer Text sein." }, { status: 400 });
		}
		patch.activeStudentId = body.activeStudentId.trim();
	}

	if (body.studentLockPin !== undefined) {
		if (typeof body.studentLockPin !== "string") {
			return Response.json({ error: "studentLockPin muss ein Text sein." }, { status: 400 });
		}
		patch.studentLockPin = body.studentLockPin;
	}

	try {
		updateSchoolContext(patch);
		return Response.json(getSchoolDashboardData());
	} catch (error) {
		const message = error instanceof Error ? error.message : "Kontext konnte nicht aktualisiert werden.";
		const status = message.includes("nicht gefunden") ? 404 : 400;
		return Response.json({ error: message }, { status });
	}
}

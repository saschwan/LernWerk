import {
	addStudentToClass,
	enforceTeacherApiAccess,
	getSchoolDashboardData,
	type AddStudentInput,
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

	if (typeof body.name !== "string" || !body.name.trim()) {
		return Response.json(
			{ error: "Name der Schülerin / des Schülers darf nicht leer sein." },
			{ status: 400 },
		);
	}

	if (body.classId !== undefined && typeof body.classId !== "string") {
		return Response.json({ error: "classId muss ein Text sein." }, { status: 400 });
	}

	if (body.teacherNote !== undefined && typeof body.teacherNote !== "string") {
		return Response.json({ error: "teacherNote muss ein Text sein." }, { status: 400 });
	}

	if (
		body.weeklyGoalMinutes !== undefined &&
		(typeof body.weeklyGoalMinutes !== "number" || !Number.isFinite(body.weeklyGoalMinutes))
	) {
		return Response.json({ error: "weeklyGoalMinutes muss eine Zahl sein." }, { status: 400 });
	}

	const input: AddStudentInput = {
		name: body.name,
		...(typeof body.classId === "string" ? { classId: body.classId } : {}),
		...(typeof body.teacherNote === "string" ? { teacherNote: body.teacherNote } : {}),
		...(typeof body.weeklyGoalMinutes === "number"
			? { weeklyGoalMinutes: body.weeklyGoalMinutes }
			: {}),
	};

	try {
		const { student, credentials } = addStudentToClass(input);
		return Response.json({ student, credentials, ...getSchoolDashboardData() });
	} catch (error) {
		const message =
			error instanceof Error ? error.message : "Schülerin/Schüler konnte nicht hinzugefügt werden.";
		const status = message.includes("nicht gefunden") ? 404 : 400;
		return Response.json({ error: message }, { status });
	}
}

import {
	addSchoolClass,
	enforceTeacherApiAccess,
	getSchoolDashboardData,
	type AddSchoolClassInput,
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
		return Response.json({ error: "Klassenname darf nicht leer sein." }, { status: 400 });
	}

	if (body.schoolType !== undefined && typeof body.schoolType !== "string") {
		return Response.json({ error: "schoolType muss ein Text sein." }, { status: 400 });
	}
	if (body.gradeLevel !== undefined && typeof body.gradeLevel !== "string") {
		return Response.json({ error: "gradeLevel muss ein Text sein." }, { status: 400 });
	}
	if (body.teacherName !== undefined && typeof body.teacherName !== "string") {
		return Response.json({ error: "teacherName muss ein Text sein." }, { status: 400 });
	}
	if (
		body.subjectIds !== undefined &&
		(!Array.isArray(body.subjectIds) || !body.subjectIds.every((id) => typeof id === "string"))
	) {
		return Response.json({ error: "subjectIds muss eine Liste von Texten sein." }, { status: 400 });
	}

	const input: AddSchoolClassInput = {
		name: body.name,
		...(typeof body.schoolType === "string" ? { schoolType: body.schoolType } : {}),
		...(typeof body.gradeLevel === "string" ? { gradeLevel: body.gradeLevel } : {}),
		...(typeof body.teacherName === "string"
			? { teacherName: body.teacherName }
			: guard.authUser?.displayName
				? { teacherName: guard.authUser.displayName }
				: {}),
		...(Array.isArray(body.subjectIds) ? { subjectIds: body.subjectIds as string[] } : {}),
	};

	try {
		const { schoolClass } = addSchoolClass(input);
		return Response.json({ schoolClass, ...getSchoolDashboardData() });
	} catch (error) {
		const message = error instanceof Error ? error.message : "Klasse konnte nicht erstellt werden.";
		return Response.json({ error: message }, { status: 400 });
	}
}

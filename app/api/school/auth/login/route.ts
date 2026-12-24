import {
	authenticateCredentials,
	buildSessionCookieHeader,
	createSessionToken,
	ensureDemoGeminiSettings,
	ensureSchoolState,
	updateSchoolContext,
	type UpdateSchoolContextPatch,
} from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(req: Request) {
	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	const username =
		typeof body.username === "string"
			? body.username.trim()
			: typeof body.email === "string"
				? body.email.trim()
				: "";

	const secret =
		typeof body.secret === "string"
			? body.secret
			: typeof body.password === "string"
				? body.password
				: typeof body.pin === "string"
					? body.pin
					: "";

	if (!username || !secret) {
		return Response.json(
			{ error: "Bitte Benutzername und Passwort bzw. PIN eingeben." },
			{ status: 400 },
		);
	}

	const user = await authenticateCredentials(username, secret);
	if (!user) {
		return Response.json(
			{ error: "Benutzername oder Passwort/PIN ist nicht korrekt." },
			{ status: 401 },
		);
	}

	ensureDemoGeminiSettings();

	// Sync legacy SchoolContext fields for demo continuity without ever blocking login.
	try {
		const state = ensureSchoolState();
		const patch: UpdateSchoolContextPatch = { activeRole: user.role };
		if (user.role === "student" && user.studentId) {
			const matchedStudent = state.students.find((s) => s.id === user.studentId);
			if (matchedStudent) {
				patch.activeStudentId = matchedStudent.id;
				if (state.classes.some((c) => c.id === matchedStudent.classId)) {
					patch.activeClassId = matchedStudent.classId;
				}
			}
		} else if (user.classId && state.classes.some((c) => c.id === user.classId)) {
			patch.activeClassId = user.classId;
		}
		updateSchoolContext(patch);
	} catch {
		// Demo context sync is best-effort.
	}

	const token = await createSessionToken(user);
	return Response.json(
		{ user },
		{
			status: 200,
			headers: {
				"Set-Cookie": buildSessionCookieHeader(token),
				"Cache-Control": "no-store",
			},
		},
	);
}

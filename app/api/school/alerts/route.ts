import {
	createManualHelpAlert,
	enforceAuthenticatedApiAccess,
	enforceTeacherApiAccess,
	ensureSchoolState,
	evaluateAllClassSessions,
	getSchoolDashboardData,
	getScopedSchoolDashboardData,
} from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET(req?: Request) {
	const guard = await enforceTeacherApiAccess(req);
	if ("response" in guard) return guard.response;

	return Response.json({ alerts: getSchoolDashboardData().state.alerts });
}

export async function POST(req: Request) {
	const auth = await enforceAuthenticatedApiAccess(req);
	if ("response" in auth) return auth.response;

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	if (body.action === "scan") {
		if (auth.authUser?.role === "student") {
			return Response.json({ error: "Nur für Lehrkräfte zugänglich." }, { status: 403 });
		}
		const nowMs = typeof body.nowMs === "number" && Number.isFinite(body.nowMs) ? body.nowMs : undefined;
		const { scanned, alertsCreatedOrUpdated, openAlerts } = evaluateAllClassSessions(
			nowMs !== undefined ? { nowMs } : undefined,
		);
		return Response.json({
			scanned,
			alertsCreatedOrUpdated,
			openAlerts,
			...getSchoolDashboardData(),
		});
	}

	if (body.action === "help_request") {
		if (typeof body.topicId !== "string" || !body.topicId.trim()) {
			return Response.json({ error: "Themen-ID (topicId) ist erforderlich." }, { status: 400 });
		}
		if (typeof body.chatId !== "string" || !body.chatId.trim()) {
			return Response.json({ error: "Sitzungs-ID (chatId) ist erforderlich." }, { status: 400 });
		}
		if (body.message !== undefined && typeof body.message !== "string") {
			return Response.json({ error: "message muss ein Text sein." }, { status: 400 });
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

		const alert = createManualHelpAlert({
			studentId,
			topicId: body.topicId.trim(),
			chatId: body.chatId.trim(),
			message: typeof body.message === "string" ? body.message : "",
		});
		return Response.json({ alert, ...getScopedSchoolDashboardData(auth.authUser) });
	}

	return Response.json(
		{ error: 'Ungültige Aktion. Erwartet "scan" oder "help_request".' },
		{ status: 400 },
	);
}

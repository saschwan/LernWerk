import {
	createManualHelpAlert,
	ensureSchoolState,
	evaluateAllClassSessions,
	getSchoolDashboardData,
} from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function GET() {
	return Response.json({ alerts: getSchoolDashboardData().state.alerts });
}

export async function POST(req: Request) {
	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	if (body.action === "scan") {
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

		const state = ensureSchoolState();
		const studentId =
			typeof body.studentId === "string" && body.studentId.trim()
				? body.studentId.trim()
				: state.activeStudentId;

		if (!studentId) {
			return Response.json({ error: "Schüler-ID (studentId) ist erforderlich." }, { status: 400 });
		}

		const alert = createManualHelpAlert({
			studentId,
			topicId: body.topicId.trim(),
			chatId: body.chatId.trim(),
			message: typeof body.message === "string" ? body.message : "",
		});
		return Response.json({ alert, ...getSchoolDashboardData() });
	}

	return Response.json(
		{ error: 'Ungültige Aktion. Erwartet "scan" oder "help_request".' },
		{ status: 400 },
	);
}

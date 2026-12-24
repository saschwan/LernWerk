import type { AlertStatus } from "@/src/core";
import {
	enforceTeacherApiAccess,
	getSchoolDashboardData,
	updateAlertStatus,
	type UpdateAlertStatusPatch,
} from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
	const guard = await enforceTeacherApiAccess(req);
	if ("response" in guard) return guard.response;

	const { id } = await context.params;
	if (!id?.trim()) {
		return Response.json({ error: "Warnungs-ID fehlt." }, { status: 400 });
	}

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	const patch: UpdateAlertStatusPatch = {};

	if (body.status !== undefined) {
		if (body.status !== "open" && body.status !== "acknowledged" && body.status !== "resolved") {
			return Response.json(
				{ error: 'status muss "open", "acknowledged" oder "resolved" sein.' },
				{ status: 400 },
			);
		}
		patch.status = body.status as AlertStatus;
	}

	if (body.teacherNote !== undefined) {
		if (typeof body.teacherNote !== "string") {
			return Response.json({ error: "teacherNote muss ein Text sein." }, { status: 400 });
		}
		patch.teacherNote = body.teacherNote;
	}

	if (body.sendImpulse !== undefined) {
		if (typeof body.sendImpulse !== "string") {
			return Response.json({ error: "sendImpulse muss ein Text sein." }, { status: 400 });
		}
		patch.sendImpulse = body.sendImpulse;
	}

	try {
		const { alert, impulse } = updateAlertStatus(id, patch);
		return Response.json({ alert, impulse: impulse ?? null, ...getSchoolDashboardData() });
	} catch (error) {
		const message = error instanceof Error ? error.message : "Warnung konnte nicht aktualisiert werden.";
		const status = message.includes("nicht gefunden") ? 404 : 400;
		return Response.json({ error: message }, { status });
	}
}

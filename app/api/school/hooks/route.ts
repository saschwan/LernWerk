import type { AlertHookConfig } from "@/src/core";
import { enforceTeacherApiAccess, getSchoolDashboardData, updateAlertHookConfig } from "@/src/server";

export const dynamic = "force-dynamic";

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

const NUMERIC_KEYS = [
	"wrongAnswerStreakThreshold",
	"lowAccuracyThreshold",
	"lowConfidenceThreshold",
	"nodeStagnationChecks",
	"slowProgressMinutesMultiplier",
	"sideQuestionBurstThreshold",
	"dismissedQuestionsThreshold",
] as const;

export async function PUT(req: Request) {
	const guard = await enforceTeacherApiAccess(req);
	if ("response" in guard) return guard.response;

	const body: unknown = await req.json().catch(() => null);
	if (!isPlainObject(body)) {
		return Response.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
	}

	if (body.enabled !== undefined && typeof body.enabled !== "boolean") {
		return Response.json({ error: "enabled muss ein Boolean sein." }, { status: 400 });
	}
	if (body.webhookUrl !== undefined && typeof body.webhookUrl !== "string") {
		return Response.json({ error: "webhookUrl muss ein Text sein." }, { status: 400 });
	}
	for (const key of NUMERIC_KEYS) {
		const value = body[key];
		if (value !== undefined && (typeof value !== "number" || !Number.isFinite(value))) {
			return Response.json({ error: `${key} muss eine Zahl sein.` }, { status: 400 });
		}
	}

	const { hookConfig } = updateAlertHookConfig(body as Partial<AlertHookConfig>);
	return Response.json({ hookConfig, ...getSchoolDashboardData() });
}

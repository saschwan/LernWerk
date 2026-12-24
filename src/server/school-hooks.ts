/**
 * School diagnostic hook engine — evaluates sessions for struggle/slow-progress
 * alerts, handles manual student help requests, updates alert status & teacher
 * impulses, manages hook config, and dispatches optional best-effort webhooks.
 */

import { randomUUID } from "node:crypto";
import {
	ALERT_SEVERITY_RANK,
	sanitizeAlertHookConfig,
	type AlertHookConfig,
	type AlertStatus,
	type SchoolState,
	type TeacherAlert,
	type TeacherImpulse,
} from "../core/school.ts";
import { compareTeacherAlerts } from "../core/school-analytics.ts";
import { emit } from "../core/events.ts";
import { analyzeSessionStruggle } from "../core/struggle-detector.ts";
import { schoolStore } from "../store/school.ts";
import { ensureSchoolState } from "./school.ts";
import { stores } from "./stores.ts";

// ─── Optional non-blocking webhook delivery ─────────────────────────────────

function isValidHttpUrl(raw: string): boolean {
	if (!raw) return false;
	try {
		const parsed = new URL(raw);
		return parsed.protocol === "http:" || parsed.protocol === "https:";
	} catch {
		return false;
	}
}

function dispatchAlertWebhook(webhookUrl: string, alert: TeacherAlert, eventType: string): void {
	if (process.env.NODE_ENV === "test") return;
	if (!isValidHttpUrl(webhookUrl)) return;
	try {
		void fetch(webhookUrl, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				event: eventType,
				timestamp: new Date().toISOString(),
				alert,
			}),
			signal: AbortSignal.timeout(5_000),
		}).catch((err) => {
			console.warn("[school-hooks] webhook dispatch failed:", err);
		});
	} catch (err) {
		console.warn("[school-hooks] webhook setup failed:", err);
	}
}

// ─── Session struggle evaluation hook ───────────────────────────────────────

/**
 * Evaluate a single linked school session for struggle / slow-progress signals.
 * Creates or updates the automated TeacherAlert for (studentId, topicId, chatId),
 * preserving teacher notes and status unless severity escalated (which reopens
 * the alert). Returns the alert or null when healthy / unlinked / disabled.
 */
export function evaluateSessionForAlerts(
	chatId: string,
	options?: { nowMs?: number },
): TeacherAlert | null {
	const state = schoolStore.readSchoolState();
	if (!state) return null;
	if (!state.hookConfig.enabled) return null;

	const link = state.sessionLinks[chatId];
	if (!link) return null;

	const record = stores.chatStore.getChat(chatId);
	if (!record) return null;

	const student = state.students.find((s) => s.id === link.studentId);
	const topic = state.topics.find((t) => t.id === link.topicId);

	const analysis = analyzeSessionStruggle({
		record,
		topic,
		student,
		config: state.hookConfig,
		nowMs: options?.nowMs,
	});
	if (!analysis) return null;

	const nowIso = new Date(options?.nowMs ?? Date.now()).toISOString();
	const existingIndex = state.alerts.findIndex(
		(a) =>
			a.studentId === link.studentId &&
			a.topicId === link.topicId &&
			a.chatId === chatId &&
			!a.signals.includes("help_requested"),
	);

	let savedAlert: TeacherAlert;
	let shouldNotifyWebhook = false;
	const alerts = [...state.alerts];

	if (existingIndex >= 0) {
		const prev = alerts[existingIndex]!;
		const escalated = ALERT_SEVERITY_RANK[analysis.severity] > ALERT_SEVERITY_RANK[prev.severity];
		const status: AlertStatus = escalated ? "open" : prev.status;

		savedAlert = {
			...prev,
			severity: analysis.severity,
			status,
			riskScore: analysis.riskScore,
			signals: analysis.signals,
			...(analysis.stuckNodeId ? { stuckNodeId: analysis.stuckNodeId } : { stuckNodeId: undefined }),
			...(analysis.stuckNodeTitle ? { stuckNodeTitle: analysis.stuckNodeTitle } : { stuckNodeTitle: undefined }),
			summary: analysis.summary,
			rootCauseAnalysis: analysis.rootCauseAnalysis,
			evidence: analysis.evidence,
			recommendations: analysis.recommendations,
			updatedAt: nowIso,
		};
		alerts[existingIndex] = savedAlert;
		shouldNotifyWebhook = escalated;
	} else {
		savedAlert = {
			id: `alert_${randomUUID().slice(0, 8)}`,
			studentId: link.studentId,
			topicId: link.topicId,
			subjectId: link.subjectId || topic?.subjectId || "",
			chatId,
			severity: analysis.severity,
			status: "open",
			riskScore: analysis.riskScore,
			signals: analysis.signals,
			...(analysis.stuckNodeId ? { stuckNodeId: analysis.stuckNodeId } : {}),
			...(analysis.stuckNodeTitle ? { stuckNodeTitle: analysis.stuckNodeTitle } : {}),
			summary: analysis.summary,
			rootCauseAnalysis: analysis.rootCauseAnalysis,
			evidence: analysis.evidence,
			recommendations: analysis.recommendations,
			createdAt: nowIso,
			updatedAt: nowIso,
		};
		alerts.unshift(savedAlert);
		shouldNotifyWebhook = true;
	}

	const next: SchoolState = { ...state, alerts, updatedAt: nowIso };
	schoolStore.writeSchoolState(next);

	if (shouldNotifyWebhook) {
		emit("school-alert", { alertId: savedAlert.id, studentId: savedAlert.studentId, severity: savedAlert.severity });
		dispatchAlertWebhook(state.hookConfig.webhookUrl, savedAlert, "school.alert.triggered");
	}

	return savedAlert;
}

/**
 * Scan every linked session in the classroom and return summary counts plus
 * currently open alerts.
 */
export function evaluateAllClassSessions(options?: { nowMs?: number }): {
	scanned: number;
	alertsCreatedOrUpdated: number;
	openAlerts: TeacherAlert[];
} {
	const initial = ensureSchoolState();
	const chatIds = Object.keys(initial.sessionLinks);
	let alertsCreatedOrUpdated = 0;

	for (const chatId of chatIds) {
		const alert = evaluateSessionForAlerts(chatId, options);
		if (alert) alertsCreatedOrUpdated++;
	}

	const latest = schoolStore.readSchoolState() ?? initial;
	const openAlerts = latest.alerts
		.filter((a) => a.status === "open")
		.sort(compareTeacherAlerts);

	return {
		scanned: chatIds.length,
		alertsCreatedOrUpdated,
		openAlerts,
	};
}

// ─── Manual student help request ────────────────────────────────────────────

export interface ManualHelpAlertInput {
	studentId: string;
	topicId: string;
	chatId: string;
	message: string;
}

/**
 * Immediately create a critical "help_requested" alert when a student clicks
 * "Lehrkraft um Hilfe bitten".
 */
export function createManualHelpAlert(input: ManualHelpAlertInput): TeacherAlert {
	const state = ensureSchoolState();
	const student = state.students.find((s) => s.id === input.studentId);
	const topic = state.topics.find((t) => t.id === input.topicId);
	const link = state.sessionLinks[input.chatId];
	const nowIso = new Date().toISOString();

	const cleanMessage = input.message.trim() || "Ich komme hier gerade nicht weiter und brauche Hilfe.";
	const studentName = student?.name ?? input.studentId;
	const topicTitle = topic?.title ?? "diesem Thema";

	const alert: TeacherAlert = {
		id: `alert_help_${randomUUID().slice(0, 8)}`,
		studentId: input.studentId,
		topicId: input.topicId,
		subjectId: topic?.subjectId ?? link?.subjectId ?? "",
		chatId: input.chatId,
		severity: "kritisch",
		status: "open",
		riskScore: 95,
		signals: ["help_requested"],
		summary: `${studentName} bittet direkt um Unterstützung bei „${topicTitle}“.`,
		rootCauseAnalysis: `Direkte Schüleranfrage aus der Lernsitzung zu „${topicTitle}“: „${cleanMessage}“`,
		evidence: [
			{
				kind: "help_requested",
				label: "Direkte Hilfeanfrage",
				detail: cleanMessage,
				value: "Sofortige Hilfe",
			},
		],
		recommendations: [
			{
				id: `rec_help_checkin_${input.chatId}`,
				actionType: "check_in",
				label: "Direkt mit Lernendem sprechen",
				description: `Kurz bei ${studentName} melden und das konkrete Problem direkt klären.`,
			},
			{
				id: `rec_help_impulse_${input.chatId}`,
				actionType: "send_impulse",
				label: "Gezielten Tutor-Impuls senden",
				description: "Dem KI-Tutor eine konkrete Hilfestellung zur Schülerfrage mitgeben.",
				suggestedImpulse: `Reagiere direkt und beruhigend auf die Frage von ${studentName.split(" ")[0]} („${cleanMessage}“) und erkläre den Schritt an einem sehr einfachen Beispiel neu.`,
			},
		],
		createdAt: nowIso,
		updatedAt: nowIso,
	};

	const next: SchoolState = {
		...state,
		alerts: [alert, ...state.alerts],
		updatedAt: nowIso,
	};
	schoolStore.writeSchoolState(next);

	emit("school-alert", { alertId: alert.id, studentId: alert.studentId, severity: alert.severity });
	dispatchAlertWebhook(state.hookConfig.webhookUrl, alert, "school.help.requested");
	return alert;
}

// ─── Alert triage & hook config updates ─────────────────────────────────────

export interface UpdateAlertStatusPatch {
	status?: AlertStatus;
	teacherNote?: string;
	sendImpulse?: string;
}

export function updateAlertStatus(
	alertId: string,
	patch: UpdateAlertStatusPatch,
): { state: SchoolState; alert: TeacherAlert; impulse?: TeacherImpulse } {
	const state = ensureSchoolState();
	const idx = state.alerts.findIndex((a) => a.id === alertId);
	if (idx < 0) throw new Error(`Warnung nicht gefunden: ${alertId}`);

	const nowIso = new Date().toISOString();
	const current = state.alerts[idx]!;
	const trimmedImpulse = patch.sendImpulse?.trim();

	let nextStatus: AlertStatus = current.status;
	if (patch.status === "open" || patch.status === "acknowledged" || patch.status === "resolved") {
		nextStatus = patch.status;
	} else if (trimmedImpulse && current.status === "open") {
		nextStatus = "acknowledged";
	}

	const alert: TeacherAlert = {
		...current,
		status: nextStatus,
		...(typeof patch.teacherNote === "string" ? { teacherNote: patch.teacherNote.trim() || undefined } : {}),
		updatedAt: nowIso,
	};

	const alerts = [...state.alerts];
	alerts[idx] = alert;

	let students = state.students;
	let createdImpulse: TeacherImpulse | undefined;
	if (trimmedImpulse) {
		const stuIdx = state.students.findIndex((s) => s.id === alert.studentId);
		if (stuIdx >= 0) {
			createdImpulse = {
				id: `imp_${randomUUID().slice(0, 8)}`,
				topicId: alert.topicId,
				message: trimmedImpulse,
				createdAt: nowIso,
				applied: false,
			};
			students = [...state.students];
			const targetStudent = students[stuIdx]!;
			students[stuIdx] = {
				...targetStudent,
				impulses: [...targetStudent.impulses, createdImpulse],
			};
		}
	}

	const next: SchoolState = { ...state, alerts, students, updatedAt: nowIso };
	schoolStore.writeSchoolState(next);
	return { state: next, alert, ...(createdImpulse ? { impulse: createdImpulse } : {}) };
}

export function updateAlertHookConfig(
	patch: Partial<AlertHookConfig>,
): { state: SchoolState; hookConfig: AlertHookConfig } {
	const state = ensureSchoolState();
	const hookConfig = sanitizeAlertHookConfig({ ...state.hookConfig, ...patch });
	const next: SchoolState = {
		...state,
		hookConfig,
		updatedAt: new Date().toISOString(),
	};
	schoolStore.writeSchoolState(next);
	return { state: next, hookConfig };
}

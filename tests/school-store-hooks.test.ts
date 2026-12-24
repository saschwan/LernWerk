/**
 * End-to-end persistence & hook tests for SchoolStore, server school services,
 * and diagnostic alert hooks under an isolated temp LH_DATA_DIR.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const TMP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), "lh-school-store-hooks-"));
process.env.LH_DATA_DIR = TMP_DATA;
process.env.LH_AUTH_FILE = path.join(TMP_DATA, "auth.json");
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

const { getGraph } = await import("../src/core/graph.ts");
const { schoolStore } = await import("../src/store/school.ts");
const { stores } = await import("../src/server/stores.ts");
const {
	addTeacherImpulse,
	createOrUpdateTopic,
	deleteTopic,
	ensureSchoolState,
	getSchoolDashboardData,
	getSchoolPromptContextForChat,
	launchStudentTopicSession,
	resetDemoClassroom,
	seedDemoClassroom,
	updateSchoolContext,
	updateStudentProfile,
} = await import("../src/server/school.ts");
const {
	createManualHelpAlert,
	evaluateAllClassSessions,
	evaluateSessionForAlerts,
	updateAlertHookConfig,
	updateAlertStatus,
} = await import("../src/server/school-hooks.ts");

after(() => fs.rmSync(TMP_DATA, { recursive: true, force: true }));

describe("school store, services, and diagnostic hooks", () => {
	it("never auto-seeds in NODE_ENV=test and returns clean empty state", () => {
		assert.equal(schoolStore.readSchoolState(), null);
		const state = ensureSchoolState();
		assert.equal(state.version, 1);
		assert.equal(state.students.length, 0);
		assert.equal(state.topics.length, 0);
		assert.equal(schoolStore.readSchoolState(), null);
		assert.equal(getSchoolPromptContextForChat("chat_nonexistent"), null);
	});

	it("seeds the demo classroom with valid chats, graph ledgers, folders, and alerts", () => {
		const seeded = seedDemoClassroom(new Date("2026-12-24T12:00:00Z"));
		assert.equal(seeded.seededDemo, true);
		assert.equal(seeded.students.filter((s) => s.classId === "cls_9b").length, 5);
		assert.equal(seeded.topics.filter((t) => t.classId === "cls_9b").length, 8);
		assert.equal(seeded.alerts.length, 3);

		// Persisted on disk and readable via schoolStore
		const fromDisk = schoolStore.readSchoolState();
		assert.ok(fromDisk);
		assert.equal(fromDisk.students.filter((s) => s.classId === "cls_9b").length, 5);

		// Demo chats readable via chatStore
		const miaChat = stores.chatStore.getChat("chat_demo_mia_mathe");
		assert.ok(miaChat);
		assert.equal(miaChat.version, 2);
		assert.ok(miaChat.tree && miaChat.tree.nodes.length === 4);

		// Demo graph readable via graphStore & core/graph.ts getGraph
		const graph = getGraph(stores.graphStore);
		assert.equal(graph.nodes.length, 24);
		assert.equal(graph.chains.length, 18);

		// Subject folders written to sourceOrganizationStore
		const org = stores.sourceOrganizationStore.read();
		assert.equal(org.folders.length, 4);
		assert.equal(org.placements.chat_demo_mia_mathe?.folderId, "folder_subj_mathe");

		// Dashboard overview reflects seeded data
		const dashboard = getSchoolDashboardData();
		assert.equal(dashboard.overview.kpis.totalStudents, 5);
		assert.equal(dashboard.overview.kpis.openAlertsCount, 3);
	});

	it("launches, stamps strong model slot, organizes into subject folder, and reuses student topic sessions", () => {
		// Configure a strong model slot so launchStudentTopicSession stamps it
		stores.settingsStore.writeSettings({
			version: 1,
			models: {
				strong: {
					model: { provider: "anthropic", id: "claude-sonnet-4-5" },
					thinkingLevel: "medium",
				},
			},
		});

		const first = launchStudentTopicSession({
			studentId: "stu_klara",
			topicId: "top_physik_newton",
			mode: "teach",
		});
		assert.equal(first.reused, false);
		assert.equal(first.student.id, "stu_klara");
		assert.equal(first.topic.id, "top_physik_newton");

		const createdChat = stores.chatStore.getChat(first.chatId);
		assert.ok(createdChat);
		assert.equal(createdChat.title, "Newtonsche Gesetze & Kräftegleichgewicht — Klara Hofstetter");
		assert.equal(createdChat.settings?.model?.id, "claude-sonnet-4-5");
		assert.equal(createdChat.settings?.thinkingLevel, "medium");

		const org = stores.sourceOrganizationStore.read();
		assert.equal(org.placements[first.chatId]?.folderId, "folder_subj_physik");

		// Second call reuses the exact same session
		const second = launchStudentTopicSession({
			studentId: "stu_klara",
			topicId: "top_physik_newton",
			mode: "teach",
		});
		assert.equal(second.reused, true);
		assert.equal(second.chatId, first.chatId);

		// Practice mode creates a separate practice session
		const practice = launchStudentTopicSession({
			studentId: "stu_klara",
			topicId: "top_physik_newton",
			mode: "practice",
		});
		assert.equal(practice.reused, false);
		assert.notEqual(practice.chatId, first.chatId);
		assert.equal(stores.chatStore.getChat(practice.chatId)?.kind, "practice");
	});

	it("resolves SchoolPromptContext including student overrides, impulses, and open alerts", () => {
		updateStudentProfile("stu_mia", {
			teacherNote: "Fokus auf Vorzeichen-Checks",
			topicOverrides: {
				top_mathe_quad: {
					difficultyOverride: "basis",
					extraHint: "Wertetabelle zuerst anlegen lassen.",
				},
			},
		});
		addTeacherImpulse(
			"stu_mia",
			"top_mathe_quad",
			"Bitte mit einem ganz kleinen Zahlenbeispiel für (x - 2)² starten.",
			{ acknowledgeRelatedAlerts: false },
		);

		const ctx = getSchoolPromptContextForChat("chat_demo_mia_mathe");
		assert.ok(ctx);
		assert.equal(ctx.locale, "de");
		assert.equal(ctx.studentName, "Mia Weber");
		assert.equal(ctx.topicTitle, "Quadratische Funktionen & Scheitelpunktform");
		assert.equal(ctx.subjectName, "Mathematik");
		assert.equal(ctx.gradeLevel, "9. Klasse");
		assert.equal(ctx.difficulty, "basis");
		assert.match(ctx.pedagogicalHints ?? "", /Wertetabelle zuerst anlegen lassen\./);
		assert.equal(ctx.studentProfileNote, "Fokus auf Vorzeichen-Checks");
		assert.equal(ctx.teacherImpulses?.length, 1);
		assert.match(ctx.teacherImpulses?.[0]?.message ?? "", /\(x - 2\)²/);
	});

	it("handles manual help requests, alert evaluation, escalation reopening, and alert resolution with impulse", () => {
		const helpAlert = createManualHelpAlert({
			studentId: "stu_klara",
			topicId: "top_mathe_quad",
			chatId: "chat_demo_klara_mathe",
			message: "Ich verstehe die quadratische Ergänzung gerade überhaupt nicht.",
		});
		assert.equal(helpAlert.severity, "kritisch");
		assert.deepEqual(helpAlert.signals, ["help_requested"]);
		assert.equal(helpAlert.status, "open");

		// Teacher triages the alert: adds note, sends impulse, resolves alert in one call
		const resolved = updateAlertStatus(helpAlert.id, {
			status: "resolved",
			teacherNote: "Kurz am Tisch geklärt, jetzt wieder sicher.",
			sendImpulse: "Noch eine einfache Übungsaufgabe mit geradem p stellen.",
		});
		assert.equal(resolved.alert.status, "resolved");
		assert.equal(resolved.alert.teacherNote, "Kurz am Tisch geklärt, jetzt wieder sicher.");
		assert.ok(resolved.impulse);

		// Acknowledge Jonas's alert and verify re-evaluating at the same severity preserves status & note
		const stateBefore = schoolStore.readSchoolState()!;
		const jonasAlert = stateBefore.alerts.find((a) => a.studentId === "stu_jonas")!;
		updateAlertStatus(jonasAlert.id, {
			status: "acknowledged",
			teacherNote: "Beobachte ich weiter",
		});

		const reEvaluated = evaluateSessionForAlerts("chat_demo_jonas_bio", {
			nowMs: Date.parse("2026-12-24T12:00:00Z"),
		});
		assert.ok(reEvaluated);
		assert.equal(reEvaluated.id, jonasAlert.id);
		assert.equal(reEvaluated.status, "acknowledged");
		assert.equal(reEvaluated.teacherNote, "Beobachte ich weiter");

		// Lower severity manually so next evaluation escalates and reopens it
		const tweaked = schoolStore.readSchoolState()!;
		const idx = tweaked.alerts.findIndex((a) => a.id === jonasAlert.id);
		tweaked.alerts[idx] = { ...tweaked.alerts[idx]!, severity: "hinweis", status: "acknowledged" };
		schoolStore.writeSchoolState(tweaked);

		const escalated = evaluateSessionForAlerts("chat_demo_jonas_bio", {
			nowMs: Date.parse("2026-12-24T12:00:00Z"),
		});
		assert.ok(escalated);
		assert.equal(escalated.status, "open");

		// evaluateAllClassSessions scans every linked chat
		const scan = evaluateAllClassSessions({ nowMs: Date.parse("2026-12-24T12:00:00Z") });
		assert.ok(scan.scanned >= 10);
		assert.ok(scan.alertsCreatedOrUpdated >= 3);

		// Disabling hooks stops automated evaluation
		updateAlertHookConfig({ enabled: false });
		assert.equal(evaluateSessionForAlerts("chat_demo_mia_mathe"), null);
		updateAlertHookConfig({ enabled: true });
	});

	it("supports curriculum topic CRUD, context switching, and clean demo reset", () => {
		const created = createOrUpdateTopic({
			subjectId: "subj_mathe",
			title: "Satz des Pythagoras",
			category: "Geometrie",
			description: "Rechtwinklige Dreiecke berechnen.",
			estimatedMinutes: 25,
			difficulty: "basis",
			releaseStatus: "available",
		});
		assert.ok(created.topic.id.startsWith("top_"));

		const updated = createOrUpdateTopic({
			id: created.topic.id,
			subjectId: "subj_mathe",
			title: "Satz des Pythagoras (Vertiefung)",
			difficulty: "erweitert",
		});
		assert.equal(updated.topic.title, "Satz des Pythagoras (Vertiefung)");
		assert.equal(updated.topic.difficulty, "erweitert");

		const removed = deleteTopic(created.topic.id);
		assert.equal(removed.deleted, true);
		assert.equal(removed.state.topics.some((t) => t.id === created.topic.id), false);

		const switched = updateSchoolContext({ activeRole: "student", activeStudentId: "stu_amina" });
		assert.equal(switched.activeRole, "student");
		assert.equal(switched.activeStudentId, "stu_amina");

		// Reset restores fresh demo state cleanly without duplicating graph nodes
		const reset = resetDemoClassroom(new Date("2026-12-24T12:00:00Z"));
		assert.equal(reset.activeRole, "teacher");
		assert.equal(reset.topics.filter((t) => t.classId === "cls_9b").length, 8);
		assert.equal(getGraph(stores.graphStore).nodes.length, 24);
		assert.equal(getGraph(stores.graphStore).chains.length, 18);
	});
});

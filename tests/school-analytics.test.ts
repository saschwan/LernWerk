/**
 * Unit & integration tests for Wave 3 Teacher Intelligence & Class Analytics:
 *   - computeClassMisconceptionRadar
 *   - computeTopicClassMetrics
 *   - buildLessonBriefingMarkdown
 *   - addStudentToClass & POST /api/school/students
 *   - help_requested alert sort priority (core comparator + evaluateAllClassSessions)
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const TMP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), "lh-school-analytics-"));
process.env.LH_DATA_DIR = TMP_DATA;
process.env.LH_AUTH_FILE = path.join(TMP_DATA, "auth.json");
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

const {
	buildLessonBriefingMarkdown,
	compareTeacherAlerts,
	computeClassMisconceptionRadar,
	computeTopicClassMetrics,
	isManualHelpAlert,
	sortTeacherAlerts,
} = await import("../src/core/school-analytics.ts");
import type { TeacherAlert } from "../src/core/school.ts";
const { schoolStore } = await import("../src/store/school.ts");
const { addStudentToClass, getSchoolDashboardData, seedDemoClassroom } = await import(
	"../src/server/school.ts"
);
const { createManualHelpAlert, evaluateAllClassSessions } = await import(
	"../src/server/school-hooks.ts"
);
const studentsRoute = await import("../app/api/school/students/route.ts");

after(() => fs.rmSync(TMP_DATA, { recursive: true, force: true }));

function makeAlert(overrides: Partial<TeacherAlert>): TeacherAlert {
	return {
		id: "alert_test",
		studentId: "stu_mia",
		topicId: "top_mathe_quad",
		subjectId: "subj_mathe",
		chatId: "chat_demo_mia_mathe",
		severity: "hoch",
		status: "open",
		riskScore: 65,
		signals: ["repeated_errors"],
		summary: "Zusammenfassung",
		rootCauseAnalysis: "Ursache",
		evidence: [],
		recommendations: [],
		createdAt: "2026-12-24T10:00:00Z",
		updatedAt: "2026-12-24T10:00:00Z",
		...overrides,
	};
}

describe("school analytics & teacher intelligence", () => {
	it("prioritizes open help_requested alerts strictly above automated struggle alerts", () => {
		const autoCriticalMax = makeAlert({
			id: "a_auto_max",
			severity: "kritisch",
			status: "open",
			riskScore: 100,
			signals: ["repeated_errors", "node_stagnation"],
			updatedAt: "2026-12-24T12:00:00Z",
		});
		const openHelp = makeAlert({
			id: "a_open_help",
			severity: "kritisch",
			status: "open",
			riskScore: 95,
			signals: ["help_requested"],
			updatedAt: "2026-12-24T09:00:00Z",
		});
		const ackHelp = makeAlert({
			id: "a_ack_help",
			severity: "kritisch",
			status: "acknowledged",
			riskScore: 95,
			signals: ["help_requested"],
			updatedAt: "2026-12-24T12:30:00Z",
		});
		const openMedium = makeAlert({
			id: "a_open_mittel",
			severity: "mittel",
			status: "open",
			riskScore: 40,
			signals: ["slow_progress"],
			updatedAt: "2026-12-24T11:00:00Z",
		});
		const resolvedCritical = makeAlert({
			id: "a_resolved_crit",
			severity: "kritisch",
			status: "resolved",
			riskScore: 98,
			signals: ["repeated_errors"],
			updatedAt: "2026-12-24T13:00:00Z",
		});

		assert.equal(isManualHelpAlert(openHelp), true);
		assert.equal(isManualHelpAlert(autoCriticalMax), false);
		assert.ok(compareTeacherAlerts(openHelp, autoCriticalMax) < 0);

		const sorted = sortTeacherAlerts([
			resolvedCritical,
			openMedium,
			ackHelp,
			autoCriticalMax,
			openHelp,
		]);
		assert.deepEqual(
			sorted.map((a) => a.id),
			["a_open_help", "a_auto_max", "a_open_mittel", "a_ack_help", "a_resolved_crit"],
		);
	});

	it("computes class misconception radar grouped by (topicId, stuckNodeTitle || primarySignal)", () => {
		seedDemoClassroom(new Date("2026-12-24T12:00:00Z"));
		const { state, overview } = getSchoolDashboardData();

		// Add a second student alert on the exact same node as Mia's Mathe alert + a resolved alert that must be excluded
		const miaAlert = state.alerts.find((a) => a.studentId === "stu_mia")!;
		assert.ok(miaAlert.stuckNodeTitle);

		const secondAlertSameNode = makeAlert({
			id: "alert_klara_same_node",
			studentId: "stu_klara",
			topicId: miaAlert.topicId,
			subjectId: miaAlert.subjectId,
			chatId: "chat_demo_klara_mathe",
			severity: "hoch",
			status: "acknowledged",
			riskScore: 70,
			signals: ["repeated_errors"],
			stuckNodeTitle: miaAlert.stuckNodeTitle,
			rootCauseAnalysis: miaAlert.rootCauseAnalysis,
		});
		const resolvedNoise = makeAlert({
			id: "alert_resolved_noise",
			studentId: "stu_amina",
			topicId: "top_geschichte_weimar",
			subjectId: "subj_geschichte",
			status: "resolved",
			severity: "kritisch",
			riskScore: 99,
			stuckNodeTitle: "Inflation 1923",
		});

		const augmentedState = {
			...state,
			alerts: [...state.alerts, secondAlertSameNode, resolvedNoise],
		};

		const clusters = computeClassMisconceptionRadar(augmentedState, overview);
		assert.ok(clusters.length >= 3);

		// Top cluster should be the 2-student cluster on Mia & Klara's shared node
		const top = clusters[0]!;
		assert.equal(top.topicId, miaAlert.topicId);
		assert.equal(top.patternTitle, miaAlert.stuckNodeTitle);
		assert.equal(top.affectedStudents.length, 2);
		assert.deepEqual(
			top.affectedStudents.map((s) => s.id).sort(),
			["stu_klara", "stu_mia"],
		);
		assert.equal(top.averageRiskScore, Math.round((miaAlert.riskScore + 70) / 2));
		assert.ok(top.recommendedBoardAction.length > 20);
		assert.match(top.recommendedBoardAction, /Tafel|Fehlkonzept|Plenumsphase/);

		// Resolved alert must NOT appear in radar
		assert.equal(
			clusters.some((c) => c.patternTitle === "Inflation 1923"),
			false,
		);
	});

	it("computes per-topic class metrics accurately over the seeded classroom", () => {
		const { state, overview } = getSchoolDashboardData();
		const metrics = computeTopicClassMetrics(state, overview);

		assert.equal(metrics.length, 13);
		const matheAddSub = metrics.find((m) => m.topicId === "top_4b_ma_addsub");
		assert.ok(matheAddSub);
		assert.equal(matheAddSub.subjectName, "Mathematik");
		assert.equal(matheAddSub.estimatedMinutes, 30);
		assert.ok(matheAddSub.startedCount >= 3);
		assert.ok(matheAddSub.completedCount >= 1);
		assert.ok(matheAddSub.strugglingCount >= 1);
		assert.ok(matheAddSub.averageProgressPercent > 0 && matheAddSub.averageProgressPercent <= 100);
		assert.ok(matheAddSub.averageAccuracy !== null && matheAddSub.averageAccuracy >= 0 && matheAddSub.averageAccuracy <= 1);
		assert.ok(matheAddSub.averageConfidence !== null && matheAddSub.averageConfidence >= 1 && matheAddSub.averageConfidence <= 5);
		assert.ok(matheAddSub.averageActiveMinutes > 0);
	});

	it("builds a complete German Markdown lesson briefing with all required sections", () => {
		const helpAlert = createManualHelpAlert({
			studentId: "stu_klara",
			topicId: "top_4b_ma_addsub",
			chatId: "chat_demo_klara_mathe",
			message: "Wie borge ich über zwei Nullen bei 4'005 − 1'678?",
		});

		// Verify evaluateAllClassSessions puts help_requested FIRST in openAlerts
		const scan = evaluateAllClassSessions({ nowMs: Date.parse("2026-12-24T12:00:00Z") });
		assert.ok(scan.openAlerts.length >= 2);
		assert.equal(scan.openAlerts[0]!.id, helpAlert.id);
		assert.equal(isManualHelpAlert(scan.openAlerts[0]!), true);

		// Even if an automated alert has riskScore 100, open help_requested still ranks #1
		const rawState = schoolStore.readSchoolState()!;
		const bumpedAlerts = rawState.alerts.map((a) =>
			a.id !== helpAlert.id && a.status === "open"
				? { ...a, severity: "kritisch" as const, riskScore: 100 }
				: a,
		);
		schoolStore.writeSchoolState({ ...rawState, alerts: bumpedAlerts });
		const scanAfterBump = evaluateAllClassSessions({ nowMs: Date.parse("2026-12-24T12:00:00Z") });
		assert.equal(scanAfterBump.openAlerts[0]!.id, helpAlert.id);

		const { state, overview } = getSchoolDashboardData();
		const md = buildLessonBriefingMarkdown(state, overview, new Date("2026-12-24T14:30:00Z"));

		assert.match(md, /^# Klassen- & Unterrichtsbericht — Klasse 4b/);
		assert.match(md, /Frau Dr\. Weber/);
		assert.match(md, /## Sofortiger Handlungsbedarf \(Offene Warnungen & Hilfeanfragen\)/);
		assert.match(md, /\[SOFORTIGE HILFEANFRAGE\] Klara Hofstetter/);
		assert.match(md, /## Fehlvorstellungs-Radar für die nächste Unterrichtsstunde/);
		assert.match(md, /## Themen-Übersicht \(Fortschritt, Genauigkeit, Zeitbedarf\)/);
		assert.match(md, /## Individuelle Förderung & Vertiefung \(Schüler:innen-Status\)/);
		assert.match(md, /Schriftliche Addition & Subtraktion/);
		assert.match(md, /Mia Weber/);
	});

	it("adds a new student via addStudentToClass and POST /api/school/students with validation", async () => {
		const initialDashboard = getSchoolDashboardData();
		const beforeCount = initialDashboard.state.students.length;
		const beforeClassCount = initialDashboard.overview.kpis.totalStudents;

		// Direct server service
		const added = addStudentToClass({
			name: "Lukas Bergmann",
			classId: "cls_4b",
			teacherNote: "Stark im Kopfrechnen, profitiert von Knobelaufgaben.",
			weeklyGoalMinutes: 120,
		});
		assert.ok(added.student.id.startsWith("stu_"));
		assert.equal(added.student.name, "Lukas Bergmann");
		assert.equal(added.student.initials, "LB");
		assert.equal(added.student.classId, "cls_4b");
		assert.equal(added.student.weeklyGoalMinutes, 120);
		assert.equal(added.student.teacherNote, "Stark im Kopfrechnen, profitiert von Knobelaufgaben.");
		assert.equal(added.state.students.length, beforeCount + 1);

		// REST API POST /api/school/students
		const postRes = await studentsRoute.POST(
			new Request("http://localhost/api/school/students", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: "Nadia Al-Mansoor",
					classId: "cls_4b",
					teacherNote: "Sprachliche Unterstützung bei Fachtexten hilfreich.",
					weeklyGoalMinutes: 105,
				}),
			}),
		);
		assert.equal(postRes.status, 200);
		const postData = await postRes.json();
		assert.equal(postData.student.name, "Nadia Al-Mansoor");
		assert.equal(postData.student.initials, "NA");
		assert.equal(postData.overview.kpis.totalStudents, beforeClassCount + 2);
		assert.equal(
			postData.state.students.some((s: { name: string }) => s.name === "Nadia Al-Mansoor"),
			true,
		);

		// Validation: empty name -> 400
		const badNameRes = await studentsRoute.POST(
			new Request("http://localhost/api/school/students", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ name: "   ", classId: "cls_4b" }),
			}),
		);
		assert.equal(badNameRes.status, 400);

		// Validation: unknown classId -> 404
		const badClassRes = await studentsRoute.POST(
			new Request("http://localhost/api/school/students", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ name: "Max Mustermann", classId: "cls_does_not_exist" }),
			}),
		);
		assert.equal(badClassRes.status, 404);
	});
});

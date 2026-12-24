import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	computeActiveMinutesFromRecord,
	computeClassOverview,
	computeStudentTopicProgress,
	createEmptySchoolState,
	DEFAULT_ALERT_HOOK_CONFIG,
	effectiveTopicReleaseStatus,
	normalizeConfidenceToFiveScale,
	sanitizeAlertHookConfig,
	sanitizeSchoolState,
} from "../src/core/school.ts";
import { buildDemoClassroomSeed } from "../src/core/school-seed.ts";
import { parseSourceOrganization } from "../src/core/source-organization.ts";
import { CURRENT_CHAT_VERSION, type ChatRecord } from "../src/core/contracts/chat.ts";

describe("school domain model & sanitizers", () => {
	it("normalizes both 0..100 LearnHarness confidence stops and 1..5 ratings cleanly", () => {
		assert.equal(normalizeConfidenceToFiveScale(0), 1);
		assert.equal(normalizeConfidenceToFiveScale(30), 2.2);
		assert.equal(normalizeConfidenceToFiveScale(50), 3);
		assert.equal(normalizeConfidenceToFiveScale(70), 3.8);
		assert.equal(normalizeConfidenceToFiveScale(90), 4.6);
		assert.equal(normalizeConfidenceToFiveScale(100), 5);
		assert.equal(normalizeConfidenceToFiveScale(1), 1);
		assert.equal(normalizeConfidenceToFiveScale(2.2), 2.2);
		assert.equal(normalizeConfidenceToFiveScale(5), 5);
	});

	it("sanitizes AlertHookConfig bounds and falls back on malformed inputs", () => {
		const sanitized = sanitizeAlertHookConfig({
			enabled: false,
			wrongAnswerStreakThreshold: 99,
			lowAccuracyThreshold: 0.01,
			lowConfidenceThreshold: 10,
			nodeStagnationChecks: 1,
			slowProgressMinutesMultiplier: 0.2,
			sideQuestionBurstThreshold: 0,
			dismissedQuestionsThreshold: 50,
			webhookUrl: "  https://schule.example/hooks  ",
		});

		assert.equal(sanitized.enabled, false);
		assert.equal(sanitized.wrongAnswerStreakThreshold, 10);
		assert.equal(sanitized.lowAccuracyThreshold, 0.05);
		assert.equal(sanitized.lowConfidenceThreshold, 5);
		assert.equal(sanitized.nodeStagnationChecks, 2);
		assert.equal(sanitized.slowProgressMinutesMultiplier, 1);
		assert.equal(sanitized.sideQuestionBurstThreshold, 1);
		assert.equal(sanitized.dismissedQuestionsThreshold, 10);
		assert.equal(sanitized.webhookUrl, "https://schule.example/hooks");
		assert.deepEqual(sanitizeAlertHookConfig(null), DEFAULT_ALERT_HOOK_CONFIG);
	});

	it("sanitizes corrupt or partial SchoolState without crashing", () => {
		const empty = sanitizeSchoolState(null);
		assert.equal(empty.version, 1);
		assert.equal(empty.activeRole, "teacher");
		assert.deepEqual(empty.students, []);

		const partial = sanitizeSchoolState({
			activeRole: "student",
			classes: [{ id: "c1", name: "9a" }],
			students: [{ id: "s1", name: "Max Mustermann", classId: "c1" }],
			topics: [{ id: "t1", title: "Bruchrechnung", subjectId: "sub1", classId: "c1" }],
		});
		assert.equal(partial.activeRole, "student");
		assert.equal(partial.activeClassId, "c1");
		assert.equal(partial.activeStudentId, "s1");
		assert.equal(partial.students[0]?.initials, "MM");
		assert.equal(partial.topics[0]?.difficulty, "mittel");
	});

	it("respects per-student topic unlock override", () => {
		const seed = buildDemoClassroomSeed(new Date("2026-12-24T12:00:00Z"));
		const lockedTopic = seed.schoolState.topics.find((t) => t.id === "top_physik_energie")!;
		const mia = seed.schoolState.students.find((s) => s.id === "stu_mia")!;
		const amina = seed.schoolState.students.find((s) => s.id === "stu_amina")!;

		assert.equal(effectiveTopicReleaseStatus(mia, lockedTopic), "locked");
		assert.equal(effectiveTopicReleaseStatus(amina, lockedTopic), "available");
	});

	it("caps idle overnight gaps when estimating active minutes", () => {
		const base = Date.parse("2026-12-24T10:00:00Z");
		const record: ChatRecord = {
			id: "chat_gap",
			title: "Gap test",
			createdAt: new Date(base).toISOString(),
			updatedAt: new Date(base + 12 * 3_600_000).toISOString(),
			version: CURRENT_CHAT_VERSION,
			messages: [
				{ id: "m1", role: "user", content: "Start", timestamp: base } as never,
				{ id: "m2", role: "user", content: "Noch dran", timestamp: base + 5 * 60_000 } as never,
				{ id: "m3", role: "user", content: "Nächster Tag", timestamp: base + 12 * 3_600_000 } as never,
				{ id: "m4", role: "user", content: "Fertig", timestamp: base + 12 * 3_600_000 + 4 * 60_000 } as never,
			],
		};
		// 5 min + 15 min cap + 4 min = 24 min (not 720 min)
		assert.equal(computeActiveMinutesFromRecord(record), 24);
	});
});

describe("demo classroom seed & progress matrix", () => {
	it("builds a valid Klasse 9b demo seed with 4 subjects, 8 topics, 5 students, 24 graph nodes, and 18 chains", () => {
		const seed = buildDemoClassroomSeed(new Date("2026-12-24T12:00:00Z"));
		const { schoolState, demoChats, demoGraphNodes, demoGraphChains, demoOrganization } = seed;

		assert.equal(schoolState.classes.length, 3);
		assert.equal(schoolState.classes[0]?.name, "Klasse 9b");
		assert.equal(schoolState.subjects.length, 4);
		assert.equal(schoolState.topics.filter((t) => t.classId === "cls_9b").length, 8);
		assert.equal(schoolState.students.filter((s) => s.classId === "cls_9b").length, 5);
		assert.equal(demoChats.length, 10);
		assert.equal(demoGraphNodes.length, 24);
		assert.equal(demoGraphChains.length, 18);

		// SourceOrganization passes strict core parser
		assert.deepEqual(parseSourceOrganization(demoOrganization), demoOrganization);
		assert.equal(demoOrganization.folders.length, 4);
		assert.equal(Object.keys(demoOrganization.placements).length, demoChats.length);

		// Every seeded chat has schema version 2
		for (const chat of demoChats) {
			assert.equal(chat.version, CURRENT_CHAT_VERSION);
		}

		// Alerts were derived genuinely for Mia, Lukas, and Jonas — not Amina or Klara
		const alertStudents = new Set(schoolState.alerts.map((a) => a.studentId));
		assert.equal(alertStudents.has("stu_mia"), true);
		assert.equal(alertStudents.has("stu_lukas"), true);
		assert.equal(alertStudents.has("stu_jonas"), true);
		assert.equal(alertStudents.has("stu_amina"), false);
		assert.equal(alertStudents.has("stu_klara"), false);

		const miaAlert = schoolState.alerts.find((a) => a.studentId === "stu_mia")!;
		assert.ok(miaAlert.severity === "kritisch" || miaAlert.severity === "hoch");
		assert.equal(miaAlert.stuckNodeId, "scheitelpunkt-vorzeichen");

		const lukasAlert = schoolState.alerts.find((a) => a.studentId === "stu_lukas")!;
		assert.ok(lukasAlert.severity === "hoch" || lukasAlert.severity === "kritisch");
		assert.ok(lukasAlert.signals.includes("slow_progress"));
		assert.ok(lukasAlert.signals.includes("high_clarification_friction"));

		const jonasAlert = schoolState.alerts.find((a) => a.studentId === "stu_jonas")!;
		assert.ok(jonasAlert.severity === "mittel" || jonasAlert.severity === "hoch");
		assert.ok(jonasAlert.signals.includes("low_confidence"));
		assert.ok(jonasAlert.signals.includes("dismissed_questions"));
	});

	it("computes accurate StudentTopicProgress and ClassOverview KPIs from demo chats", () => {
		const seed = buildDemoClassroomSeed(new Date("2026-12-24T12:00:00Z"));
		const chatsById = Object.fromEntries(seed.demoChats.map((c) => [c.id, c]));

		const amina = seed.schoolState.students.find((s) => s.id === "stu_amina")!;
		const quadTopic = seed.schoolState.topics.find((t) => t.id === "top_mathe_quad")!;
		const mia = seed.schoolState.students.find((s) => s.id === "stu_mia")!;

		const aminaQuad = computeStudentTopicProgress(
			amina,
			quadTopic,
			chatsById,
			seed.schoolState.sessionLinks,
			seed.schoolState.alerts,
		);
		assert.equal(aminaQuad.status, "completed");
		assert.equal(aminaQuad.percentComplete, 100);
		assert.equal(aminaQuad.completedSteps, 4);
		assert.equal(aminaQuad.totalSteps, 4);
		assert.equal(aminaQuad.accuracy, 1);

		const miaQuad = computeStudentTopicProgress(
			mia,
			quadTopic,
			chatsById,
			seed.schoolState.sessionLinks,
			seed.schoolState.alerts,
		);
		assert.equal(miaQuad.status, "struggling");
		assert.equal(miaQuad.wrongCount, 3);
		assert.equal(miaQuad.questionCount, 4);
		assert.equal(miaQuad.openAlertCount, 1);

		const overview = computeClassOverview(seed.schoolState, chatsById);
		assert.equal(overview.kpis.totalStudents, 5);
		assert.equal(overview.kpis.activeStudents, 5);
		assert.equal(overview.kpis.openAlertsCount, 3);
		assert.ok(overview.kpis.completedModulesCount >= 4);
		assert.ok(overview.kpis.averageProgressPercent > 0);
		assert.equal(overview.students.length, 5);
		assert.equal(overview.matrix.stu_mia?.top_mathe_quad?.status, "struggling");
		assert.equal(overview.matrix.stu_amina?.top_mathe_quad?.status, "completed");

		// Empty state produces clean zero KPIs
		const emptyOverview = computeClassOverview(createEmptySchoolState(), {});
		assert.equal(emptyOverview.kpis.totalStudents, 0);
		assert.equal(emptyOverview.kpis.openAlertsCount, 0);
	});
});

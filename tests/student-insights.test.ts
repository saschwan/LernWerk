import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeStudentInsights } from "../components/student/student-insights.ts";
import {
	computeClassOverview,
	createEmptySchoolState,
	type ClassOverview,
	type CurriculumTopic,
	type SchoolState,
	type SchoolStudent,
	type SchoolSubject,
	type StudentTopicProgress,
} from "../src/core/school.ts";
import { buildDemoClassroomSeed } from "../src/core/school-seed.ts";

function makeSubject(id: string, name: string, hue: number): SchoolSubject {
	return {
		id,
		name,
		shortCode: name.slice(0, 2).toUpperCase(),
		hue,
		icon: "book",
		description: "",
	};
}

function makeTopic(
	id: string,
	subjectId: string,
	title: string,
	order: number,
	releaseStatus: CurriculumTopic["releaseStatus"] = "available",
): CurriculumTopic {
	const now = "2026-12-24T12:00:00Z";
	return {
		id,
		subjectId,
		classId: "cls_1",
		order,
		title,
		category: "Test",
		description: "Beschreibung",
		estimatedMinutes: 30,
		difficulty: "mittel",
		prerequisites: [],
		releaseStatus,
		teacherGuidance: {
			learningObjectives: [],
			keyConcepts: [],
			commonMisconceptions: [],
			pedagogicalHints: "",
			targetGrade: "9. Klasse",
			socraticStrictness: "ausgewogen",
			allowPracticeMode: true,
		},
		createdAt: now,
		updatedAt: now,
	};
}

function makeStudent(overrides: Partial<SchoolStudent> = {}): SchoolStudent {
	return {
		id: "stu_test",
		name: "Test Schüler",
		initials: "TS",
		avatarHue: 210,
		classId: "cls_1",
		teacherNote: "",
		weeklyGoalMinutes: 90,
		streakDays: 0,
		topicOverrides: {},
		impulses: [],
		...overrides,
	};
}

function makeProgress(
	studentId: string,
	topicId: string,
	overrides: Partial<StudentTopicProgress> = {},
): StudentTopicProgress {
	return {
		topicId,
		studentId,
		status: "available",
		percentComplete: 0,
		completedSteps: 0,
		totalSteps: 4,
		accuracy: null,
		avgConfidence: null,
		activeMinutes: 0,
		questionCount: 0,
		wrongCount: 0,
		lastActivityAt: null,
		chatId: null,
		openAlertCount: 0,
		highestAlertSeverity: null,
		currentNodeTitle: null,
		...overrides,
	};
}

function makeOverview(
	student: SchoolStudent,
	row: Record<string, StudentTopicProgress>,
	activeMinutes = 0,
): ClassOverview {
	return {
		classId: student.classId,
		kpis: {
			totalStudents: 1,
			activeStudents: activeMinutes > 0 ? 1 : 0,
			averageProgressPercent: 0,
			openAlertsCount: 0,
			criticalAlertsCount: 0,
			completedModulesCount: Object.values(row).filter((p) => p.status === "completed").length,
		},
		students: [
			{
				studentId: student.id,
				name: student.name,
				initials: student.initials,
				avatarHue: student.avatarHue,
				streakDays: student.streakDays,
				weeklyGoalMinutes: student.weeklyGoalMinutes,
				activeMinutes,
				averageProgressPercent: 0,
				completedTopics: Object.values(row).filter((p) => p.status === "completed").length,
				inProgressTopics: Object.values(row).filter((p) => p.status === "in_progress").length,
				strugglingTopics: Object.values(row).filter((p) => p.status === "struggling").length,
				openAlertCount: 0,
				highestAlertSeverity: null,
				lastActivityAt: null,
			},
		],
		matrix: { [student.id]: row },
		openAlerts: [],
	};
}

describe("computeStudentInsights", () => {
	it("returns clean baseline insights for a fresh student with no activity", () => {
		const student = makeStudent({ streakDays: 0, weeklyGoalMinutes: 90 });
		const state: SchoolState = {
			...createEmptySchoolState(new Date("2026-12-24T12:00:00Z")),
			activeClassId: "cls_1",
			activeStudentId: student.id,
			classes: [
				{
					id: "cls_1",
					name: "9a",
					schoolType: "Gymnasium",
					gradeLevel: "9. Klasse",
					teacherName: "Herr Klein",
					subjectIds: ["sub_m", "sub_p"],
				},
			],
			subjects: [makeSubject("sub_m", "Mathematik", 215), makeSubject("sub_p", "Physik", 275)],
			students: [student],
			topics: [
				makeTopic("top_1", "sub_m", "Lineare Funktionen", 1, "recommended"),
				makeTopic("top_2", "sub_p", "Mechanik", 2, "available"),
			],
		};

		const insights = computeStudentInsights(student, state, null);
		assert.equal(insights.strongestSubject, null);
		assert.equal(insights.earnedMilestonesCount, 0);
		assert.equal(insights.milestones.length, 4);
		assert.deepEqual(
			insights.milestones.map((m) => m.title),
			["Erster Schritt", "Dranbleiber", "Themen-Meister:in", "Wissens-Entdecker:in"],
		);
		assert.ok(insights.milestones.every((m) => m.earned === false));
		assert.match(insights.recommendedMicroGoal, /Lineare Funktionen/);
	});

	it("produces encouraging, non-punitive insights for Mia (active struggling student in demo seed)", () => {
		const seed = buildDemoClassroomSeed(new Date("2026-12-24T12:00:00Z"));
		const chatsById = Object.fromEntries(seed.demoChats.map((c) => [c.id, c]));
		const overview = computeClassOverview(seed.schoolState, chatsById);
		const mia = seed.schoolState.students.find((s) => s.id === "stu_mia")!;

		const insights = computeStudentInsights(mia, seed.schoolState, overview);

		// Mia has streakDays = 4, completed NMG Wasserkreislauf, and is active in Mathe & NMG.
		assert.equal(insights.earnedMilestonesCount, 4);
		assert.ok(insights.milestones.every((m) => m.earned));
		assert.ok(insights.strongestSubject !== null);
		assert.equal(insights.strongestSubject.id, "subj_nmg");
		assert.equal(insights.strongestSubject.name, "Natur, Mensch, Gesellschaft");
		assert.ok(insights.strongestSubject.percent > 0);
		assert.ok(insights.recommendedMicroGoal.length > 0);
		// Strictly non-punitive wording (no error/failure language).
		assert.doesNotMatch(insights.recommendedMicroGoal, /Fehler|schlecht|Problem|Alarm/i);
	});

	it("unlocks all milestones and highlights strongest subject for Amina (high-performing student)", () => {
		const seed = buildDemoClassroomSeed(new Date("2026-12-24T12:00:00Z"));
		const chatsById = Object.fromEntries(seed.demoChats.map((c) => [c.id, c]));
		const overview = computeClassOverview(seed.schoolState, chatsById);
		const amina = seed.schoolState.students.find((s) => s.id === "stu_amina")!;

		const insights = computeStudentInsights(amina, seed.schoolState, overview);

		assert.equal(insights.earnedMilestonesCount, 4);
		assert.ok(insights.milestones.every((m) => m.earned));
		assert.ok(insights.strongestSubject !== null);
		assert.ok(insights.strongestSubject.percent >= 50);
		assert.ok(insights.recommendedMicroGoal.length > 0);
	});

	it("respects exact unlock thresholds for each of the 4 milestones", () => {
		const subjects = [makeSubject("sub_m", "Mathematik", 215), makeSubject("sub_b", "Biologie", 145)];
		const topics = [
			makeTopic("t1", "sub_m", "Parabeln", 1),
			makeTopic("t2", "sub_m", "Gleichungen", 2),
			makeTopic("t3", "sub_b", "Zellen", 3),
		];
		const baseState = (student: SchoolStudent): SchoolState => ({
			...createEmptySchoolState(new Date("2026-12-24T12:00:00Z")),
			activeClassId: "cls_1",
			activeStudentId: student.id,
			subjects,
			students: [student],
			topics,
		});

		// Case 1: 2 started topics in the SAME subject, 0 completed, streakDays = 2
		const s1 = makeStudent({ streakDays: 2 });
		const row1 = {
			t1: makeProgress(s1.id, "t1", { status: "in_progress", percentComplete: 30, activeMinutes: 10 }),
			t2: makeProgress(s1.id, "t2", { status: "struggling", percentComplete: 20, activeMinutes: 10 }),
			t3: makeProgress(s1.id, "t3", { status: "available", percentComplete: 0 }),
		};
		const r1 = computeStudentInsights(s1, baseState(s1), makeOverview(s1, row1, 20));
		assert.deepEqual(
			Object.fromEntries(r1.milestones.map((m) => [m.title, m.earned])),
			{
				"Erster Schritt": true,
				Dranbleiber: false,
				"Themen-Meister:in": false,
				"Wissens-Entdecker:in": false,
			},
		);
		assert.equal(r1.earnedMilestonesCount, 1);

		// Case 2: streakDays = 3, 1 completed topic, active in 2 subjects
		const s2 = makeStudent({ streakDays: 3 });
		const row2 = {
			t1: makeProgress(s2.id, "t1", { status: "completed", percentComplete: 100, activeMinutes: 25 }),
			t2: makeProgress(s2.id, "t2", { status: "available", percentComplete: 0 }),
			t3: makeProgress(s2.id, "t3", { status: "in_progress", percentComplete: 25, activeMinutes: 10 }),
		};
		const r2 = computeStudentInsights(s2, baseState(s2), makeOverview(s2, row2, 35));
		assert.deepEqual(
			Object.fromEntries(r2.milestones.map((m) => [m.title, m.earned])),
			{
				"Erster Schritt": true,
				Dranbleiber: true,
				"Themen-Meister:in": true,
				"Wissens-Entdecker:in": true,
			},
		);
		assert.equal(r2.earnedMilestonesCount, 4);
	});

	it("breaks strongestSubject ties deterministically by completed topics then subject order", () => {
		const student = makeStudent({ streakDays: 1 });
		const subjects = [
			makeSubject("sub_a", "Mathematik", 215),
			makeSubject("sub_b", "Physik", 275),
			makeSubject("sub_c", "Biologie", 145),
		];
		const topics = [
			makeTopic("a1", "sub_a", "A1", 1),
			makeTopic("a2", "sub_a", "A2", 2),
			makeTopic("b1", "sub_b", "B1", 3),
			makeTopic("b2", "sub_b", "B2", 4),
			makeTopic("c1", "sub_c", "C1", 5),
			makeTopic("c2", "sub_c", "C2", 6, "locked"),
		];
		const state: SchoolState = {
			...createEmptySchoolState(new Date("2026-12-24T12:00:00Z")),
			activeClassId: "cls_1",
			activeStudentId: student.id,
			subjects,
			students: [student],
			topics,
		};

		// sub_a has [50%, 50%] (avg 50%, 0 completed); sub_b has [100%, 0%] (avg 50%, 1 completed).
		// sub_c has [40%, locked] (avg 40% over unlocked).
		// sub_b should win the 50% tie because it has a completed topic.
		const row1 = {
			a1: makeProgress(student.id, "a1", { status: "in_progress", percentComplete: 50 }),
			a2: makeProgress(student.id, "a2", { status: "in_progress", percentComplete: 50 }),
			b1: makeProgress(student.id, "b1", { status: "completed", percentComplete: 100 }),
			b2: makeProgress(student.id, "b2", { status: "available", percentComplete: 0 }),
			c1: makeProgress(student.id, "c1", { status: "in_progress", percentComplete: 40 }),
			c2: makeProgress(student.id, "c2", { status: "locked", percentComplete: 0 }),
		};
		const tieByCompleted = computeStudentInsights(student, state, makeOverview(student, row1, 30));
		assert.deepEqual(tieByCompleted.strongestSubject, {
			id: "sub_b",
			name: "Physik",
			hue: 275,
			percent: 50,
		});

		// Complete tie (same percent, same completed, same started): sub_a comes before sub_b in state.subjects.
		const row2 = {
			a1: makeProgress(student.id, "a1", { status: "in_progress", percentComplete: 60 }),
			a2: makeProgress(student.id, "a2", { status: "available", percentComplete: 0 }),
			b1: makeProgress(student.id, "b1", { status: "in_progress", percentComplete: 60 }),
			b2: makeProgress(student.id, "b2", { status: "available", percentComplete: 0 }),
			c1: makeProgress(student.id, "c1", { status: "available", percentComplete: 0 }),
			c2: makeProgress(student.id, "c2", { status: "locked", percentComplete: 0 }),
		};
		const tieByOrder = computeStudentInsights(student, state, makeOverview(student, row2, 20));
		assert.deepEqual(tieByOrder.strongestSubject, {
			id: "sub_a",
			name: "Mathematik",
			hue: 215,
			percent: 30,
		});

		// Locked topic is excluded from average: sub_c with 1 unlocked topic at 80% + 1 locked topic averages 80%.
		const row3 = {
			a1: makeProgress(student.id, "a1", { status: "in_progress", percentComplete: 50 }),
			a2: makeProgress(student.id, "a2", { status: "in_progress", percentComplete: 50 }),
			b1: makeProgress(student.id, "b1", { status: "available", percentComplete: 0 }),
			b2: makeProgress(student.id, "b2", { status: "available", percentComplete: 0 }),
			c1: makeProgress(student.id, "c1", { status: "in_progress", percentComplete: 80 }),
			c2: makeProgress(student.id, "c2", { status: "locked", percentComplete: 0 }),
		};
		const lockedExcluded = computeStudentInsights(student, state, makeOverview(student, row3, 25));
		assert.deepEqual(lockedExcluded.strongestSubject, {
			id: "sub_c",
			name: "Biologie",
			hue: 145,
			percent: 80,
		});
	});

	it("selects contextual German micro-goal copy across progress states", () => {
		const student = makeStudent({ weeklyGoalMinutes: 60, streakDays: 2 });
		const subjects = [makeSubject("sub_m", "Mathematik", 215)];
		const topics = [
			makeTopic("t1", "sub_m", "Quadratische Funktionen", 1, "recommended"),
			makeTopic("t2", "sub_m", "pq-Formel", 2, "available"),
		];
		const state: SchoolState = {
			...createEmptySchoolState(new Date("2026-12-24T12:00:00Z")),
			activeClassId: "cls_1",
			activeStudentId: student.id,
			subjects,
			students: [student],
			topics,
		};

		// 1. Nearly finished active topic (>= 60%)
		const nearDone = computeStudentInsights(
			student,
			state,
			makeOverview(
				student,
				{
					t1: makeProgress(student.id, "t1", { status: "in_progress", percentComplete: 75 }),
					t2: makeProgress(student.id, "t2", { status: "available", percentComplete: 0 }),
				},
				20,
			),
		);
		assert.equal(
			nearDone.recommendedMicroGoal,
			"Nächster Meilenstein: Quadratische Funktionen abschließen",
		);

		// 2. Close to weekly goal (<= 30 Min remaining) with topic under 60%
		const nearWeeklyGoal = computeStudentInsights(
			student,
			state,
			makeOverview(
				student,
				{
					t1: makeProgress(student.id, "t1", { status: "in_progress", percentComplete: 30 }),
					t2: makeProgress(student.id, "t2", { status: "available", percentComplete: 0 }),
				},
				45,
			),
		);
		assert.equal(
			nearWeeklyGoal.recommendedMicroGoal,
			"Noch 15 Min. bis zu deinem Wochenziel!",
		);

		// 3. Weekly goal reached + next available topic waiting
		const weeklyGoalDoneNext = computeStudentInsights(
			student,
			state,
			makeOverview(
				student,
				{
					t1: makeProgress(student.id, "t1", { status: "completed", percentComplete: 100 }),
					t2: makeProgress(student.id, "t2", { status: "available", percentComplete: 0 }),
				},
				65,
			),
		);
		assert.match(weeklyGoalDoneNext.recommendedMicroGoal, /Wochenziel erreicht/);
		assert.match(weeklyGoalDoneNext.recommendedMicroGoal, /pq-Formel/);

		// 4. All topics completed & weekly goal reached
		const allDone = computeStudentInsights(
			student,
			state,
			makeOverview(
				student,
				{
					t1: makeProgress(student.id, "t1", { status: "completed", percentComplete: 100 }),
					t2: makeProgress(student.id, "t2", { status: "completed", percentComplete: 100 }),
				},
				70,
			),
		);
		assert.match(allDone.recommendedMicroGoal, /Wochenziel erreicht/);
		assert.match(allDone.recommendedMicroGoal, /Wissensgraph/);
	});
});

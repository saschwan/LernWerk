import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	buildSubjectCurriculumTrees,
	deriveMasteredGoalIds,
	deriveTopicGoals,
	resolveRequiredGoalsToPass,
} from "../src/core/curriculum-tree.ts";
import {
	computeClassOverview,
	createEmptySchoolState,
	sanitizeSchoolState,
	type CurriculumGoal,
	type CurriculumTopic,
	type SchoolState,
	type SchoolStudent,
	type SchoolSubject,
	type StudentTopicProgress,
} from "../src/core/school.ts";
import { buildDemoClassroomSeed } from "../src/core/school-seed.ts";

function makeGoals(prefix: string, count: number): CurriculumGoal[] {
	return Array.from({ length: count }, (_, i) => ({
		id: `${prefix}_g${i + 1}`,
		title: `Ziel ${i + 1} (${prefix})`,
		description: `Beschreibung ${i + 1}`,
		masteryCriteria: `Kriterium ${i + 1}`,
	}));
}

function makeSubject(id: string, name: string, hue = 215): SchoolSubject {
	return {
		id,
		name,
		shortCode: name.slice(0, 2).toUpperCase(),
		hue,
		icon: "book",
		description: "",
	};
}

function makeTopic(overrides: Partial<CurriculumTopic> & { id: string; title: string }): CurriculumTopic {
	const now = "2026-12-24T12:00:00Z";
	return {
		subjectId: "subj_m",
		classId: "cls_test",
		order: 1,
		category: "Allgemein",
		description: "Themenbeschreibung",
		estimatedMinutes: 30,
		difficulty: "mittel",
		prerequisites: [],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: ["Objektiv A", "Objektiv B", "Objektiv C"],
			keyConcepts: [],
			commonMisconceptions: [],
			pedagogicalHints: "",
			targetGrade: "9. Klasse",
			socraticStrictness: "ausgewogen",
			allowPracticeMode: true,
		},
		createdAt: now,
		updatedAt: now,
		...overrides,
	};
}

function makeStudent(overrides: Partial<SchoolStudent> = {}): SchoolStudent {
	return {
		id: "stu_1",
		name: "Test Lernende",
		initials: "TL",
		avatarHue: 200,
		classId: "cls_test",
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

function makeState(
	student: SchoolStudent,
	topics: CurriculumTopic[],
	subjects: SchoolSubject[] = [makeSubject("subj_m", "Mathematik")],
): SchoolState {
	return {
		...createEmptySchoolState(new Date("2026-12-24T12:00:00Z")),
		activeClassId: student.classId,
		activeStudentId: student.id,
		classes: [
			{
				id: student.classId,
				name: "Testklasse",
				schoolType: "Gymnasium",
				gradeLevel: "9. Klasse",
				teacherName: "Frau Test",
				subjectIds: subjects.map((s) => s.id),
			},
		],
		subjects,
		students: [student],
		topics,
	};
}

describe("curriculum-tree goal derivation & mastery", () => {
	it("derives explicit topic goals or synthesizes clean goals from learningObjectives", () => {
		const explicitGoals = makeGoals("exp", 3);
		const withExplicit = makeTopic({ id: "t_exp", title: "Explizit", goals: explicitGoals });
		assert.deepEqual(deriveTopicGoals(withExplicit), explicitGoals);

		const fromObjectives = makeTopic({ id: "t_obj", title: "Aus Lernzielen" });
		const derived = deriveTopicGoals(fromObjectives);
		assert.equal(derived.length, 3);
		assert.equal(derived[0]?.title, "Objektiv A");
		assert.equal(derived[0]?.id, "t_obj_goal_1");
		assert.equal(resolveRequiredGoalsToPass(fromObjectives, derived), 3); // ceil(3 * 0.7) = 3

		const emptyObj = makeTopic({
			id: "t_fallback",
			title: "Fallback Thema",
			teacherGuidance: {
				learningObjectives: [],
				keyConcepts: [],
				commonMisconceptions: [],
				pedagogicalHints: "",
				targetGrade: "9. Klasse",
				socraticStrictness: "ausgewogen",
				allowPracticeMode: true,
			},
		});
		const fallback = deriveTopicGoals(emptyObj);
		assert.equal(fallback.length, 1);
		assert.equal(fallback[0]?.title, "Fallback Thema");
		assert.equal(resolveRequiredGoalsToPass(emptyObj, fallback), 1);
	});

	it("derives mastered goals from completion, solid progress, low-accuracy caps, and teacher overrides", () => {
		const goals = makeGoals("par", 4);
		const topic = makeTopic({
			id: "t_par",
			title: "Parabeln",
			goals,
			requiredGoalsToPass: 3,
		});

		// 1. Completed topic -> all 4 goals mastered
		const completed = deriveMasteredGoalIds({
			topic,
			goals,
			progress: makeProgress("stu_1", topic.id, {
				status: "completed",
				percentComplete: 100,
				completedSteps: 4,
				totalSteps: 4,
				accuracy: 0.9,
			}),
		});
		assert.equal(completed.length, 4);

		// 2. Solid progress (3/4 steps, accuracy 0.75) -> 3 goals mastered (passes!)
		const solid = deriveMasteredGoalIds({
			topic,
			goals,
			progress: makeProgress("stu_1", topic.id, {
				status: "in_progress",
				percentComplete: 75,
				completedSteps: 3,
				totalSteps: 4,
				accuracy: 0.75,
				questionCount: 4,
				wrongCount: 1,
			}),
		});
		assert.equal(solid.length, 3);

		// 3. Struggling / low accuracy (< 0.5) -> capped strictly below requiredGoalsToPass (3)
		const struggling = deriveMasteredGoalIds({
			topic,
			goals,
			progress: makeProgress("stu_1", topic.id, {
				status: "struggling",
				percentComplete: 75,
				completedSteps: 3,
				totalSteps: 4,
				accuracy: 0.25,
				questionCount: 4,
				wrongCount: 3,
			}),
		});
		assert.ok(struggling.length < 3);

		// 4. Explicit teacher-verified completedGoalIds merges cleanly
		const withTeacherOverride = deriveMasteredGoalIds({
			topic,
			goals,
			progress: makeProgress("stu_1", topic.id, { status: "available", percentComplete: 0 }),
			override: { completedGoalIds: ["par_g1", "par_g3", "par_g4", "nonexistent_goal"] },
		});
		assert.deepEqual(withTeacherOverride, ["par_g1", "par_g3", "par_g4"]);
	});

	it("preserves goals, requiredGoalsToPass, visualIds, and completedGoalIds in sanitizeSchoolState", () => {
		const sanitized = sanitizeSchoolState({
			activeRole: "student",
			classes: [{ id: "c1", name: "9a", subjectIds: ["s1"] }],
			subjects: [{ id: "s1", name: "Mathe", shortCode: "MA", hue: 215, icon: "sigma" }],
			students: [
				{
					id: "stu1",
					name: "Anna",
					classId: "c1",
					topicOverrides: {
						t1: {
							unlocked: true,
							completedGoalIds: ["g1", "g1", "  g2  ", ""],
						},
					},
				},
			],
			topics: [
				{
					id: "t1",
					title: "Parabeln",
					subjectId: "s1",
					classId: "c1",
					goals: [
						{ id: "g1", title: "Ziel 1", description: "D1", masteryCriteria: "M1" },
						{ id: "g2", title: "Ziel 2", description: "D2", masteryCriteria: "M2" },
						{ id: "", title: "Ungültig" },
					],
					requiredGoalsToPass: 5, // should clamp to goals.length = 2
					visualIds: ["vis_parabola_lab", "vis_parabola_lab", " "],
				},
			],
		});

		const topic = sanitized.topics[0]!;
		assert.equal(topic.goals?.length, 2);
		assert.equal(topic.requiredGoalsToPass, 2);
		assert.deepEqual(topic.visualIds, ["vis_parabola_lab"]);
		assert.deepEqual(sanitized.students[0]?.topicOverrides.t1?.completedGoalIds, ["g1", "g2"]);
	});
});

describe("curriculum-tree topological layout & prerequisite gatekeeping", () => {
	it("computes longest-path topological depths on a diamond DAG and guards against cycles", () => {
		const student = makeStudent();
		const tA = makeTopic({ id: "tA", title: "Grundlagen", order: 1, prerequisites: [], goals: makeGoals("a", 2), requiredGoalsToPass: 2 });
		const tB = makeTopic({ id: "tB", title: "Vertiefung Links", order: 2, prerequisites: ["tA"], goals: makeGoals("b", 2), requiredGoalsToPass: 2 });
		const tC = makeTopic({ id: "tC", title: "Vertiefung Rechts", order: 3, prerequisites: ["tA"], goals: makeGoals("c", 2), requiredGoalsToPass: 2 });
		const tD = makeTopic({ id: "tD", title: "Synthese", order: 4, prerequisites: ["tA", "tB", "tC"], goals: makeGoals("d", 2), requiredGoalsToPass: 2 });

		const trees = buildSubjectCurriculumTrees({
			state: makeState(student, [tA, tB, tC, tD]),
			student,
		});
		assert.equal(trees.length, 1);
		const tree = trees[0]!;
		assert.equal(tree.levels.length, 3);
		assert.deepEqual(tree.levels[0]?.map((n) => n.topic.id), ["tA"]);
		assert.deepEqual(tree.levels[1]?.map((n) => n.topic.id), ["tB", "tC"]);
		assert.deepEqual(tree.levels[2]?.map((n) => n.topic.id), ["tD"]);

		// Cycle guard: cyclic prerequisites must terminate cleanly without throwing
		const cyc1 = makeTopic({ id: "c1", title: "Zyklus 1", order: 1, prerequisites: ["c2"] });
		const cyc2 = makeTopic({ id: "c2", title: "Zyklus 2", order: 2, prerequisites: ["c1"] });
		const cycTrees = buildSubjectCurriculumTrees({
			state: makeState(student, [cyc1, cyc2]),
			student,
		});
		assert.equal(cycTrees.length, 1);
		assert.equal(cycTrees[0]!.totalTopics, 2);
	});

	it("enforces goal-threshold unlocking and respects teacher manual unlock overrides", () => {
		const parentGoals = makeGoals("root", 3);
		const childGoals = makeGoals("child", 3);
		const root = makeTopic({
			id: "t_root",
			title: "Basismodul",
			order: 1,
			prerequisites: [],
			goals: parentGoals,
			requiredGoalsToPass: 2,
		});
		const child = makeTopic({
			id: "t_child",
			title: "Aufbaumodul",
			order: 2,
			prerequisites: ["t_root"],
			releaseStatus: "locked",
			goals: childGoals,
			requiredGoalsToPass: 2,
		});

		// Case 1: Parent mastered 1 / 2 required -> child stays locked
		const stuLocked = makeStudent({
			topicOverrides: { t_root: { completedGoalIds: ["root_g1"] } },
		});
		const treeLocked = buildSubjectCurriculumTrees({
			state: makeState(stuLocked, [root, child]),
			student: stuLocked,
		})[0]!;
		const childLocked = treeLocked.levels[1]![0]!;
		assert.equal(treeLocked.levels[0]![0]!.passed, false);
		assert.equal(childLocked.unlocked, false);
		assert.equal(childLocked.status, "locked");
		assert.deepEqual(childLocked.blockingParentTitles, ["Basismodul"]);
		assert.equal(treeLocked.edges[0]?.satisfied, false);

		// Case 2: Parent mastered 2 / 2 required -> child unlocks automatically!
		const stuPassed = makeStudent({
			topicOverrides: { t_root: { completedGoalIds: ["root_g1", "root_g2"] } },
		});
		const treePassed = buildSubjectCurriculumTrees({
			state: makeState(stuPassed, [root, child]),
			student: stuPassed,
		})[0]!;
		const childUnlocked = treePassed.levels[1]![0]!;
		assert.equal(treePassed.levels[0]![0]!.passed, true);
		assert.equal(childUnlocked.unlocked, true);
		assert.equal(childUnlocked.status, "available");
		assert.deepEqual(childUnlocked.blockingParentTitles, []);
		assert.equal(treePassed.edges[0]?.satisfied, true);

		// Case 3: Teacher manual unlock override unlocks child even when parent < requiredGoalsToPass
		const stuOverride = makeStudent({
			topicOverrides: { t_child: { unlocked: true } },
		});
		const treeOverride = buildSubjectCurriculumTrees({
			state: makeState(stuOverride, [root, child]),
			student: stuOverride,
		})[0]!;
		const childOverride = treeOverride.levels[1]![0]!;
		assert.equal(treeOverride.levels[0]![0]!.passed, false);
		assert.equal(childOverride.unlocked, true);
		assert.equal(childOverride.status, "available");
		assert.deepEqual(childOverride.blockingParentTitles, []);
	});
});

describe("multi-class demo seed (Swiss 4th grade 4b, fresh 4a, empty 5a)", () => {
	it("seeds Klasse 4b with LP21 4th grade syllabus/goals/openQuestions, fresh-start Klasse 4a, and empty Klasse 5a", () => {
		const seed = buildDemoClassroomSeed(new Date("2026-12-24T12:00:00Z"));
		const { schoolState, demoChats } = seed;
		const chatsById = Object.fromEntries(demoChats.map((c) => [c.id, c]));

		// 3 classes present
		assert.equal(schoolState.classes.length, 3);
		assert.deepEqual(
			schoolState.classes.map((c) => c.id),
			["cls_4b", "class_4a", "class_5a"],
		);
		assert.equal(schoolState.classes[0]?.syllabusId, "lp21-ch-4");

		// Every Klasse 4b topic has explicit goals, requiredGoalsToPass, and openQuestions
		const topics4b = schoolState.topics.filter((t) => t.classId === "cls_4b");
		assert.equal(topics4b.length, 13);
		for (const topic of topics4b) {
			assert.ok(topic.goals && topic.goals.length >= 3, `${topic.id} should have >=3 goals`);
			assert.ok(
				typeof topic.requiredGoalsToPass === "number" && topic.requiredGoalsToPass >= 2,
				`${topic.id} should have requiredGoalsToPass >= 2`,
			);
			assert.ok(
				topic.openQuestions && topic.openQuestions.length >= 3,
				`${topic.id} should have guided openQuestions`,
			);
		}

		// Klasse 4b trees: Mia struggles in Schriftliche Add/Sub -> Mul/Div stays locked; Amina completed Add/Sub -> Mul/Div unlocked
		const overview4b = computeClassOverview(schoolState, chatsById);
		const mia = schoolState.students.find((s) => s.id === "stu_mia")!;
		const amina = schoolState.students.find((s) => s.id === "stu_amina")!;

		const miaTrees = buildSubjectCurriculumTrees({
			state: schoolState,
			student: mia,
			chatsById,
			matrixRow: overview4b.matrix[mia.id],
		});
		const miaMathe = miaTrees.find((t) => t.subject.id === "subj_mathe")!;
		const miaAddSub = miaMathe.levels.flat().find((n) => n.topic.id === "top_4b_ma_addsub")!;
		const miaMulDiv = miaMathe.levels.flat().find((n) => n.topic.id === "top_4b_ma_muldiv")!;
		assert.equal(miaAddSub.passed, false);
		assert.equal(miaMulDiv.unlocked, false);

		const aminaTrees = buildSubjectCurriculumTrees({
			state: schoolState,
			student: amina,
			chatsById,
			matrixRow: overview4b.matrix[amina.id],
		});
		const aminaMathe = aminaTrees.find((t) => t.subject.id === "subj_mathe")!;
		const aminaAddSub = aminaMathe.levels.flat().find((n) => n.topic.id === "top_4b_ma_addsub")!;
		const aminaMulDiv = aminaMathe.levels.flat().find((n) => n.topic.id === "top_4b_ma_muldiv")!;
		assert.equal(aminaAddSub.passed, true);
		assert.equal(aminaMulDiv.unlocked, true);

		// Klasse 4a: 3 fresh students, full 13-topic LP21 syllabus, 3 assigned starter topics each, 0 prior chats, 0% progress
		const students4a = schoolState.students.filter((s) => s.classId === "class_4a");
		const topics4a = schoolState.topics.filter((t) => t.classId === "class_4a");
		assert.deepEqual(
			students4a.map((s) => s.id),
			["stu_lena", "stu_noah", "stu_sofia"],
		);
		assert.equal(topics4a.length, 13);
		const lena = students4a[0]!;
		assert.equal(lena.assignedTopicIds?.length, 3);
		const lenaHasChats = Object.values(schoolState.sessionLinks).some((l) => l.studentId === lena.id);
		assert.equal(lenaHasChats, false);

		const lenaTrees = buildSubjectCurriculumTrees({
			state: schoolState,
			student: lena,
			chatsById,
		});
		assert.equal(lenaTrees.length, 4); // MA, DE, NMG, MI
		for (const tree of lenaTrees) {
			assert.equal(tree.masteredGoals, 0);
			assert.equal(tree.passedTopics, 0);
			assert.equal(tree.levels[0]![0]!.unlocked, true);
		}

		// Klasse 5a: completely empty class (0 students, 0 topics)
		const students5a = schoolState.students.filter((s) => s.classId === "class_5a");
		const topics5a = schoolState.topics.filter((t) => t.classId === "class_5a");
		assert.equal(students5a.length, 0);
		assert.equal(topics5a.length, 0);
		const emptyOverview5a = computeClassOverview({ ...schoolState, activeClassId: "class_5a" }, chatsById);
		assert.equal(emptyOverview5a.kpis.totalStudents, 0);
		assert.equal(emptyOverview5a.kpis.openAlertsCount, 0);
		const synthetic5aStudent = makeStudent({ id: "stu_5a_preview", classId: "class_5a" });
		assert.deepEqual(
			buildSubjectCurriculumTrees({ state: schoolState, student: synthetic5aStudent, chatsById }),
			[],
		);
	});
});

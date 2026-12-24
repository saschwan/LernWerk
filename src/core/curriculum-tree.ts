/**
 * Curriculum dependency tree — topological layering per subject, concrete
 * mastery goals per topic, and goal-threshold prerequisite unlocking.
 *
 * Pure browser-safe core module: never imports IO layers (agent/server/store)
 * or Node builtins.
 */

import type { ChatRecord } from "./contracts/chat.ts";
import {
	computeStudentTopicProgress,
	type CurriculumGoal,
	type CurriculumTopic,
	type SchoolState,
	type SchoolStudent,
	type SchoolSubject,
	type StudentTopicOverride,
	type StudentTopicProgress,
} from "./school.ts";

export interface CurriculumTreeNode {
	topic: CurriculumTopic;
	/** Topological depth in subject tree (0 = root/foundations, 1 = next tier, ...). */
	depth: number;
	parentIds: string[];
	childIds: string[];
	goals: CurriculumGoal[];
	requiredGoalsToPass: number;
	masteredGoalIds: string[];
	masteredCount: number;
	/** True when masteredCount >= requiredGoalsToPass. */
	passed: boolean;
	/** True when root OR all parent topics passed OR teacher override unlocked. */
	unlocked: boolean;
	blockingParentTitles: string[];
	status: StudentTopicProgress["status"];
	percentComplete: number;
	activeMinutes: number;
	chatId: string | null;
	visualIds: string[];
}

export interface SubjectCurriculumTree {
	subject: SchoolSubject;
	levels: CurriculumTreeNode[][];
	edges: Array<{ from: string; to: string; satisfied: boolean }>;
	totalTopics: number;
	passedTopics: number;
	totalGoals: number;
	masteredGoals: number;
}

/**
 * Resolve how many goals must be mastered to pass a topic and unlock its children.
 * Defaults to 70 % of available goals (at least 1, never exceeding total goals).
 */
export function resolveRequiredGoalsToPass(
	topic: CurriculumTopic,
	goals: readonly CurriculumGoal[],
): number {
	const count = Math.max(1, goals.length);
	if (typeof topic.requiredGoalsToPass === "number" && Number.isFinite(topic.requiredGoalsToPass)) {
		return Math.max(1, Math.min(count, Math.round(topic.requiredGoalsToPass)));
	}
	const baseCount = goals.length > 0 ? goals.length : 3;
	return Math.max(1, Math.min(count, Math.ceil(baseCount * 0.7)));
}

/**
 * Return concrete mastery goals for a topic. Uses explicit `topic.goals` when
 * present, otherwise synthesizes deterministic goals from
 * `topic.teacherGuidance.learningObjectives` (with a topic-title fallback so
 * every topic always has at least one measurable goal).
 */
export function deriveTopicGoals(topic: CurriculumTopic): CurriculumGoal[] {
	if (topic.goals && topic.goals.length > 0) {
		return topic.goals.map((g) => ({ ...g }));
	}
	const objectives = topic.teacherGuidance.learningObjectives
		.map((o) => o.trim())
		.filter((o) => o.length > 0);
	if (objectives.length > 0) {
		return objectives.map((objective, idx) => ({
			id: `${topic.id}_goal_${idx + 1}`,
			title: objective,
			description: topic.description || `Lernziel ${idx + 1} im Thema ${topic.title}.`,
			masteryCriteria: `Kann „${objective}“ selbstständig anwenden und begründen.`,
		}));
	}
	return [
		{
			id: `${topic.id}_goal_1`,
			title: topic.title,
			description: topic.description || `Grundverständnis zu ${topic.title}.`,
			masteryCriteria: `Beherrscht die Kernkonzepte von „${topic.title}“.`,
		},
	];
}

/**
 * Derive mastered goal IDs for a student on a topic by combining explicit
 * teacher-verified `override.completedGoalIds` with progress-based mastery.
 *
 * - Completed topics master all goals.
 * - Active topics unlock proportional goals when step progress & accuracy are solid.
 * - Struggling or low-accuracy sessions (< 0.5) are capped below `requiredGoalsToPass`
 *   so students must demonstrate mastery before unlocking downstream branches.
 */
export function deriveMasteredGoalIds(params: {
	topic: CurriculumTopic;
	goals: CurriculumGoal[];
	progress: StudentTopicProgress;
	override?: StudentTopicOverride;
	record?: ChatRecord;
}): string[] {
	const { topic, goals, progress, override, record } = params;
	if (goals.length === 0) return [];

	const validGoalIds = new Set(goals.map((g) => g.id));
	const mastered = new Set<string>(
		(override?.completedGoalIds ?? []).filter((id) => validGoalIds.has(id)),
	);

	if (progress.status === "completed" || progress.percentComplete >= 100) {
		for (const goal of goals) mastered.add(goal.id);
		return goals.map((g) => g.id);
	}

	const required = resolveRequiredGoalsToPass(topic, goals);
	const effectiveTotalSteps =
		progress.totalSteps > 0 ? progress.totalSteps : (record?.tree?.nodes.length ?? 0);
	const completedSteps = progress.completedSteps;
	const accuracy = progress.accuracy;

	let autoCount = 0;
	if (completedSteps > 0 || progress.percentComplete > 0) {
		const ratio =
			effectiveTotalSteps > 0
				? Math.min(1, completedSteps / effectiveTotalSteps)
				: Math.min(1, progress.percentComplete / 100);

		const proportional = Math.floor(ratio * goals.length);
		if (completedSteps >= 2 && (accuracy === null || accuracy >= 0.6)) {
			autoCount = Math.max(1, proportional);
		} else if (completedSteps >= 1 && (accuracy === null || accuracy >= 0.65)) {
			autoCount = Math.max(proportional, progress.percentComplete >= 50 ? 1 : 0);
		} else {
			autoCount = proportional;
		}

		// Low accuracy or active struggle caps automatic mastery strictly below passing threshold.
		const lowAccuracy = accuracy !== null && accuracy < 0.5;
		const struggling = progress.status === "struggling";
		if (lowAccuracy || struggling) {
			const maxBelowPass = Math.max(0, required - 1);
			if (lowAccuracy) {
				const hadAnyCorrect = progress.questionCount > progress.wrongCount;
				autoCount = hadAnyCorrect ? Math.min(autoCount, Math.min(1, maxBelowPass)) : 0;
			} else {
				autoCount = Math.min(autoCount, maxBelowPass);
			}
		}
	}

	const boundedAuto = Math.max(0, Math.min(goals.length, autoCount));
	for (let i = 0; i < boundedAuto; i++) {
		mastered.add(goals[i]!.id);
	}

	return goals.map((g) => g.id).filter((id) => mastered.has(id));
}

interface TopicEvaluation {
	topic: CurriculumTopic;
	progress: StudentTopicProgress;
	goals: CurriculumGoal[];
	requiredGoalsToPass: number;
	masteredGoalIds: string[];
	masteredCount: number;
	passed: boolean;
}

/**
 * Build layered per-subject curriculum dependency trees for a student.
 */
export function buildSubjectCurriculumTrees(params: {
	state: SchoolState;
	student: SchoolStudent;
	chatsById?: Record<string, ChatRecord>;
	matrixRow?: Record<string, StudentTopicProgress>;
}): SubjectCurriculumTree[] {
	const { state, student, chatsById = {}, matrixRow } = params;

	const classTopics = state.topics
		.filter((t) => t.classId === student.classId)
		.sort((a, b) => a.order - b.order);

	if (classTopics.length === 0) return [];

	const classTopicById = new Map<string, CurriculumTopic>();
	for (const topic of classTopics) {
		classTopicById.set(topic.id, topic);
	}

	// Evaluate every topic in the student's class first so prerequisite pass checks are O(1).
	const evalByTopicId = new Map<string, TopicEvaluation>();
	for (const topic of classTopics) {
		const progress =
			matrixRow?.[topic.id] ??
			computeStudentTopicProgress(student, topic, chatsById, state.sessionLinks, state.alerts);
		const goals = deriveTopicGoals(topic);
		const requiredGoalsToPass = resolveRequiredGoalsToPass(topic, goals);
		const override = student.topicOverrides[topic.id];
		const record = progress.chatId ? chatsById[progress.chatId] : undefined;
		const masteredGoalIds = deriveMasteredGoalIds({
			topic,
			goals,
			progress,
			override,
			record,
		});
		const masteredCount = masteredGoalIds.length;
		const passed = masteredCount >= requiredGoalsToPass;
		evalByTopicId.set(topic.id, {
			topic,
			progress,
			goals,
			requiredGoalsToPass,
			masteredGoalIds,
			masteredCount,
			passed,
		});
	}

	// Group topics by subject in state.subjects order.
	const topicsBySubject = new Map<string, CurriculumTopic[]>();
	for (const topic of classTopics) {
		const list = topicsBySubject.get(topic.subjectId) ?? [];
		list.push(topic);
		topicsBySubject.set(topic.subjectId, list);
	}

	const trees: SubjectCurriculumTree[] = [];

	for (const subject of state.subjects) {
		const subjectTopics = topicsBySubject.get(subject.id);
		if (!subjectTopics || subjectTopics.length === 0) continue;

		const subjectTopicIds = new Set(subjectTopics.map((t) => t.id));
		const parentMap = new Map<string, string[]>();
		const childMap = new Map<string, string[]>();

		for (const topic of subjectTopics) {
			parentMap.set(topic.id, []);
			childMap.set(topic.id, []);
		}

		for (const topic of subjectTopics) {
			const intraParents = Array.from(
				new Set(topic.prerequisites.filter((pid) => pid !== topic.id && subjectTopicIds.has(pid))),
			);
			parentMap.set(topic.id, intraParents);
			for (const pid of intraParents) {
				childMap.get(pid)?.push(topic.id);
			}
		}

		// Longest-path topological depth from roots with cycle guard.
		const depthMemo = new Map<string, number>();
		const visiting = new Set<string>();
		const computeDepth = (topicId: string): number => {
			const cached = depthMemo.get(topicId);
			if (cached !== undefined) return cached;
			if (visiting.has(topicId)) return 0;

			visiting.add(topicId);
			const parents = parentMap.get(topicId) ?? [];
			let maxParentDepth = -1;
			for (const pid of parents) {
				if (visiting.has(pid)) continue;
				const parentDepth = computeDepth(pid);
				if (parentDepth > maxParentDepth) maxParentDepth = parentDepth;
			}
			visiting.delete(topicId);

			const depth = maxParentDepth + 1;
			depthMemo.set(topicId, depth);
			return depth;
		};

		const nodes: CurriculumTreeNode[] = [];
		const edges: Array<{ from: string; to: string; satisfied: boolean }> = [];

		for (const topic of subjectTopics) {
			const ev = evalByTopicId.get(topic.id)!;
			const depth = computeDepth(topic.id);
			const parentIds = parentMap.get(topic.id) ?? [];
			const childIds = childMap.get(topic.id) ?? [];

			// Prerequisite check across all valid prerequisites in this class.
			const classParentIds = Array.from(
				new Set(topic.prerequisites.filter((pid) => pid !== topic.id && classTopicById.has(pid))),
			);
			const unpassedParents = classParentIds
				.map((pid) => evalByTopicId.get(pid))
				.filter((parentEv): parentEv is TopicEvaluation => parentEv !== undefined && !parentEv.passed);

			const hasTeacherUnlock = student.topicOverrides[topic.id]?.unlocked === true;
			const unlocked =
				classParentIds.length === 0 ? true : unpassedParents.length === 0 || hasTeacherUnlock;

			const blockingParentTitles = unlocked ? [] : unpassedParents.map((p) => p.topic.title);

			let status = ev.progress.status;
			if (!unlocked) {
				if (status === "available" || status === "recommended" || status === "locked") {
					status = "locked";
				}
			} else if (status === "locked") {
				status = "available";
			}

			nodes.push({
				topic,
				depth,
				parentIds,
				childIds,
				goals: ev.goals,
				requiredGoalsToPass: ev.requiredGoalsToPass,
				masteredGoalIds: ev.masteredGoalIds,
				masteredCount: ev.masteredCount,
				passed: ev.passed,
				unlocked,
				blockingParentTitles,
				status,
				percentComplete: ev.progress.percentComplete,
				activeMinutes: ev.progress.activeMinutes,
				chatId: ev.progress.chatId,
				visualIds: topic.visualIds ? [...topic.visualIds] : [],
			});

			for (const pid of parentIds) {
				const parentPassed = evalByTopicId.get(pid)?.passed ?? false;
				edges.push({ from: pid, to: topic.id, satisfied: parentPassed });
			}
		}

		// Group nodes into ordered levels by depth.
		const maxDepth = nodes.reduce((max, n) => Math.max(max, n.depth), 0);
		const levels: CurriculumTreeNode[][] = Array.from({ length: maxDepth + 1 }, () => []);
		for (const node of nodes) {
			levels[node.depth]!.push(node);
		}
		for (const level of levels) {
			level.sort((a, b) => a.topic.order - b.topic.order);
		}

		trees.push({
			subject,
			levels,
			edges,
			totalTopics: nodes.length,
			passedTopics: nodes.filter((n) => n.passed).length,
			totalGoals: nodes.reduce((sum, n) => sum + n.goals.length, 0),
			masteredGoals: nodes.reduce((sum, n) => sum + n.masteredCount, 0),
		});
	}

	return trees;
}

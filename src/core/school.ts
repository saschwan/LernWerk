/**
 * School domain model — classes, subjects, curriculum topics, students,
 * teacher guidance, tutor impulses, alert hooks, and pure progress folds.
 *
 * Pure browser-safe core module: never imports IO layers (agent/server/store)
 * or Node builtins.
 */

import type { ChatRecord } from "./contracts/chat.ts";
import { derivePlanStatusesLh, type PlanTree } from "./contracts/plan.ts";
import type { LhMessage } from "./native-messages.ts";
import { QUESTION_TOOLS } from "./pending.ts";
import type { QuestionAnswerData } from "./question-core.ts";

// ─── Role, curriculum & alert enums ─────────────────────────────────────────

export type SchoolRole = "teacher" | "student";
export type TopicDifficulty = "basis" | "mittel" | "erweitert";
export type SocraticStrictness = "sanft" | "ausgewogen" | "fordernd";
export type TopicReleaseStatus = "locked" | "available" | "recommended";
export type AlertSeverity = "kritisch" | "hoch" | "mittel" | "hinweis";
export type AlertStatus = "open" | "acknowledged" | "resolved";

export type StruggleSignalKind =
	| "repeated_errors"
	| "low_confidence"
	| "node_stagnation"
	| "slow_progress"
	| "high_clarification_friction"
	| "dismissed_questions"
	| "help_requested";

export const ALERT_SEVERITY_RANK: Readonly<Record<AlertSeverity, number>> = {
	kritisch: 4,
	hoch: 3,
	mittel: 2,
	hinweis: 1,
};

// ─── Domain entities ────────────────────────────────────────────────────────

export interface SchoolSubject {
	id: string;
	name: string;
	shortCode: string;
	hue: number;
	icon: string;
	folderId?: string;
	description: string;
}

export interface TeacherGuidance {
	learningObjectives: string[];
	keyConcepts: string[];
	commonMisconceptions: string[];
	pedagogicalHints: string;
	targetGrade: string;
	socraticStrictness: SocraticStrictness;
	allowPracticeMode: boolean;
}

export interface CurriculumGoal {
	id: string;
	title: string;
	description: string;
	masteryCriteria: string;
}

export interface CurriculumTopic {
	id: string;
	subjectId: string;
	classId: string;
	order: number;
	title: string;
	category: string;
	/** Student-facing description of the learning unit. */
	description: string;
	estimatedMinutes: number;
	difficulty: TopicDifficulty;
	/** Prerequisite topic IDs. */
	prerequisites: string[];
	releaseStatus: TopicReleaseStatus;
	teacherGuidance: TeacherGuidance;
	/** Concrete mastery goals for prerequisite tree gating. */
	goals?: CurriculumGoal[];
	/** Number of goals required to pass this topic and unlock children. */
	requiredGoalsToPass?: number;
	/** Interactive visual / lab IDs linked to this topic. */
	visualIds?: string[];
	/** Guided open questions a student can click to ask the AI tutor. */
	openQuestions?: string[];
	createdAt: string;
	updatedAt: string;
}

export interface SchoolClass {
	id: string;
	name: string;
	schoolType: string;
	gradeLevel: string;
	teacherName: string;
	subjectIds: string[];
	/** Optional syllabus preset ID (e.g. "lp21-ch-4" for Swiss 4th grade Lehrplan 21). */
	syllabusId?: string;
}

export interface TeacherImpulse {
	id: string;
	topicId: string;
	message: string;
	createdAt: string;
	applied: boolean;
}

export interface StudentTopicOverride {
	unlocked?: boolean;
	difficultyOverride?: TopicDifficulty;
	extraHint?: string;
	completedGoalIds?: string[];
}

export interface SchoolStudent {
	id: string;
	name: string;
	initials: string;
	avatarHue: number;
	classId: string;
	teacherNote: string;
	weeklyGoalMinutes: number;
	streakDays: number;
	/** Explicit syllabus topic IDs assigned by the teacher to this student.
	 *  When undefined, all unlocked topics of the student's class count as assigned. */
	assignedTopicIds?: string[];
	topicOverrides: Record<string, StudentTopicOverride>;
	impulses: TeacherImpulse[];
}

/** True when a syllabus topic is assigned to the student (defaults to true when unassigned list is omitted). */
export function isTopicAssignedToStudent(
	student: Pick<SchoolStudent, "assignedTopicIds">,
	topicId: string,
): boolean {
	if (student.assignedTopicIds === undefined) return true;
	return student.assignedTopicIds.includes(topicId);
}

export interface SessionSchoolLink {
	chatId: string;
	studentId: string;
	topicId: string;
	subjectId: string;
	mode: "teach" | "practice";
	startedAt: string;
}

export interface AlertEvidence {
	kind: StruggleSignalKind;
	label: string;
	detail: string;
	value: string;
}

export interface AlertRecommendation {
	id: string;
	actionType: "send_impulse" | "switch_to_basis" | "start_practice" | "check_in";
	label: string;
	description: string;
	suggestedImpulse?: string;
}

export interface TeacherAlert {
	id: string;
	studentId: string;
	topicId: string;
	subjectId: string;
	chatId: string;
	severity: AlertSeverity;
	status: AlertStatus;
	/** 0..100 weighted diagnostic risk score. */
	riskScore: number;
	signals: StruggleSignalKind[];
	stuckNodeId?: string;
	stuckNodeTitle?: string;
	summary: string;
	rootCauseAnalysis: string;
	evidence: AlertEvidence[];
	recommendations: AlertRecommendation[];
	teacherNote?: string;
	createdAt: string;
	updatedAt: string;
}

export interface AlertHookConfig {
	enabled: boolean;
	wrongAnswerStreakThreshold: number;
	lowAccuracyThreshold: number;
	lowConfidenceThreshold: number;
	nodeStagnationChecks: number;
	slowProgressMinutesMultiplier: number;
	sideQuestionBurstThreshold: number;
	dismissedQuestionsThreshold: number;
	webhookUrl: string;
}

export interface SchoolState {
	version: 1;
	activeRole: SchoolRole;
	activeClassId: string;
	activeStudentId: string;
	studentLockPin?: string;
	classes: SchoolClass[];
	subjects: SchoolSubject[];
	students: SchoolStudent[];
	topics: CurriculumTopic[];
	/** Keyed by chatId. */
	sessionLinks: Record<string, SessionSchoolLink>;
	alerts: TeacherAlert[];
	hookConfig: AlertHookConfig;
	seededDemo?: boolean;
	updatedAt: string;
}

// ─── Progress & class overview contracts ────────────────────────────────────

export type StudentTopicProgressStatus =
	| "completed"
	| "in_progress"
	| "struggling"
	| "available"
	| "recommended"
	| "locked";

export interface StudentTopicProgress {
	topicId: string;
	studentId: string;
	status: StudentTopicProgressStatus;
	percentComplete: number;
	completedSteps: number;
	totalSteps: number;
	accuracy: number | null;
	avgConfidence: number | null;
	activeMinutes: number;
	questionCount: number;
	wrongCount: number;
	lastActivityAt: string | null;
	chatId: string | null;
	openAlertCount: number;
	highestAlertSeverity: AlertSeverity | null;
	currentNodeTitle: string | null;
}

export interface StudentOverviewSummary {
	studentId: string;
	name: string;
	initials: string;
	avatarHue: number;
	streakDays: number;
	weeklyGoalMinutes: number;
	activeMinutes: number;
	averageProgressPercent: number;
	completedTopics: number;
	inProgressTopics: number;
	strugglingTopics: number;
	openAlertCount: number;
	highestAlertSeverity: AlertSeverity | null;
	lastActivityAt: string | null;
}

export interface ClassOverviewKpis {
	totalStudents: number;
	activeStudents: number;
	averageProgressPercent: number;
	openAlertsCount: number;
	criticalAlertsCount: number;
	completedModulesCount: number;
}

export interface ClassOverview {
	classId: string;
	kpis: ClassOverviewKpis;
	students: StudentOverviewSummary[];
	/** Keyed by studentId -> topicId -> StudentTopicProgress. */
	matrix: Record<string, Record<string, StudentTopicProgress>>;
	openAlerts: TeacherAlert[];
}

// ─── Defaults & sanitizers ──────────────────────────────────────────────────

export const DEFAULT_ALERT_HOOK_CONFIG: AlertHookConfig = {
	enabled: true,
	wrongAnswerStreakThreshold: 2,
	lowAccuracyThreshold: 0.5,
	lowConfidenceThreshold: 2.2,
	nodeStagnationChecks: 3,
	slowProgressMinutesMultiplier: 1.4,
	sideQuestionBurstThreshold: 3,
	dismissedQuestionsThreshold: 2,
	webhookUrl: "",
};

const VALID_ROLES = new Set<SchoolRole>(["teacher", "student"]);
const VALID_DIFFICULTIES = new Set<TopicDifficulty>(["basis", "mittel", "erweitert"]);
const VALID_STRICTNESS = new Set<SocraticStrictness>(["sanft", "ausgewogen", "fordernd"]);
const VALID_RELEASES = new Set<TopicReleaseStatus>(["locked", "available", "recommended"]);
const VALID_SEVERITIES = new Set<AlertSeverity>(["kritisch", "hoch", "mittel", "hinweis"]);
const VALID_ALERT_STATUS = new Set<AlertStatus>(["open", "acknowledged", "resolved"]);
const VALID_SIGNALS = new Set<StruggleSignalKind>([
	"repeated_errors",
	"low_confidence",
	"node_stagnation",
	"slow_progress",
	"high_clarification_friction",
	"dismissed_questions",
	"help_requested",
]);

function isRecord(v: unknown): v is Record<string, unknown> {
	return typeof v === "object" && v !== null && !Array.isArray(v);
}

function clampNumber(raw: unknown, fallback: number, min: number, max: number): number {
	if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
	return Math.max(min, Math.min(max, raw));
}

function clampInt(raw: unknown, fallback: number, min: number, max: number): number {
	return Math.round(clampNumber(raw, fallback, min, max));
}

function stringList(raw: unknown): string[] {
	if (!Array.isArray(raw)) return [];
	return raw.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim());
}

/**
 * Normalize confidence values to the 1..5 school diagnostic scale.
 * LearnHarness quiz answers store confidence as raw 0..100 probability
 * (stops: 0, 30, 50, 70, 90, 100); school fixtures may also provide direct
 * 1..5 ratings.
 *   - 0      -> 1.0
 *   - (0..5] -> kept as 1..5 (clamped to [1, 5])
 *   - > 5    -> linear map 0..100 -> 1..5 (30% -> 2.2, 50% -> 3.0, 100% -> 5.0)
 */
export function normalizeConfidenceToFiveScale(raw: number): number {
	if (!Number.isFinite(raw)) return 3;
	if (raw <= 0) return 1;
	if (raw <= 5) return Math.max(1, Math.min(5, raw));
	const clamped = Math.max(0, Math.min(100, raw));
	return Math.round((1 + (clamped / 100) * 4) * 100) / 100;
}

export function sanitizeAlertHookConfig(raw: unknown): AlertHookConfig {
	const r = isRecord(raw) ? raw : {};
	return {
		enabled: typeof r.enabled === "boolean" ? r.enabled : DEFAULT_ALERT_HOOK_CONFIG.enabled,
		wrongAnswerStreakThreshold: clampInt(
			r.wrongAnswerStreakThreshold,
			DEFAULT_ALERT_HOOK_CONFIG.wrongAnswerStreakThreshold,
			1,
			10,
		),
		lowAccuracyThreshold:
			Math.round(clampNumber(r.lowAccuracyThreshold, DEFAULT_ALERT_HOOK_CONFIG.lowAccuracyThreshold, 0.05, 0.95) * 100) /
			100,
		lowConfidenceThreshold:
			Math.round(clampNumber(r.lowConfidenceThreshold, DEFAULT_ALERT_HOOK_CONFIG.lowConfidenceThreshold, 1, 5) * 100) /
			100,
		nodeStagnationChecks: clampInt(r.nodeStagnationChecks, DEFAULT_ALERT_HOOK_CONFIG.nodeStagnationChecks, 2, 15),
		slowProgressMinutesMultiplier:
			Math.round(
				clampNumber(
					r.slowProgressMinutesMultiplier,
					DEFAULT_ALERT_HOOK_CONFIG.slowProgressMinutesMultiplier,
					1,
					5,
				) * 100,
			) / 100,
		sideQuestionBurstThreshold: clampInt(
			r.sideQuestionBurstThreshold,
			DEFAULT_ALERT_HOOK_CONFIG.sideQuestionBurstThreshold,
			1,
			20,
		),
		dismissedQuestionsThreshold: clampInt(
			r.dismissedQuestionsThreshold,
			DEFAULT_ALERT_HOOK_CONFIG.dismissedQuestionsThreshold,
			1,
			10,
		),
		webhookUrl: typeof r.webhookUrl === "string" ? r.webhookUrl.trim() : DEFAULT_ALERT_HOOK_CONFIG.webhookUrl,
	};
}

export function createEmptySchoolState(now: Date = new Date()): SchoolState {
	return {
		version: 1,
		activeRole: "teacher",
		activeClassId: "",
		activeStudentId: "",
		classes: [],
		subjects: [],
		students: [],
		topics: [],
		sessionLinks: {},
		alerts: [],
		hookConfig: { ...DEFAULT_ALERT_HOOK_CONFIG },
		seededDemo: false,
		updatedAt: now.toISOString(),
	};
}

function sanitizeCurriculumGoals(raw: unknown): CurriculumGoal[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const seen = new Set<string>();
	const goals: CurriculumGoal[] = [];
	for (const item of raw) {
		if (!isRecord(item)) continue;
		const id = typeof item.id === "string" ? item.id.trim() : "";
		const title = typeof item.title === "string" ? item.title.trim() : "";
		if (!id || !title || seen.has(id)) continue;
		seen.add(id);
		goals.push({
			id,
			title,
			description: typeof item.description === "string" ? item.description.trim() : "",
			masteryCriteria: typeof item.masteryCriteria === "string" ? item.masteryCriteria.trim() : "",
		});
	}
	return goals.length > 0 ? goals : undefined;
}

function sanitizeTeacherGuidance(raw: unknown): TeacherGuidance {
	const r = isRecord(raw) ? raw : {};
	return {
		learningObjectives: stringList(r.learningObjectives),
		keyConcepts: stringList(r.keyConcepts),
		commonMisconceptions: stringList(r.commonMisconceptions),
		pedagogicalHints: typeof r.pedagogicalHints === "string" ? r.pedagogicalHints.trim() : "",
		targetGrade: typeof r.targetGrade === "string" && r.targetGrade.trim() ? r.targetGrade.trim() : "9. Klasse",
		socraticStrictness: VALID_STRICTNESS.has(r.socraticStrictness as SocraticStrictness)
			? (r.socraticStrictness as SocraticStrictness)
			: "ausgewogen",
		allowPracticeMode: typeof r.allowPracticeMode === "boolean" ? r.allowPracticeMode : true,
	};
}

export function sanitizeSchoolState(raw: unknown): SchoolState {
	const nowIso = new Date().toISOString();
	if (!isRecord(raw)) return createEmptySchoolState();

	const classes: SchoolClass[] = Array.isArray(raw.classes)
		? raw.classes
				.filter(isRecord)
				.filter((c) => typeof c.id === "string" && c.id && typeof c.name === "string" && c.name)
				.map((c) => ({
					id: c.id as string,
					name: (c.name as string).trim(),
					schoolType: typeof c.schoolType === "string" ? c.schoolType.trim() : "",
					gradeLevel: typeof c.gradeLevel === "string" ? c.gradeLevel.trim() : "",
					teacherName: typeof c.teacherName === "string" ? c.teacherName.trim() : "",
					subjectIds: stringList(c.subjectIds),
					...(typeof c.syllabusId === "string" && c.syllabusId.trim()
						? { syllabusId: c.syllabusId.trim() }
						: {}),
				}))
		: [];

	const subjects: SchoolSubject[] = Array.isArray(raw.subjects)
		? raw.subjects
				.filter(isRecord)
				.filter((s) => typeof s.id === "string" && s.id && typeof s.name === "string" && s.name)
				.map((s) => ({
					id: s.id as string,
					name: (s.name as string).trim(),
					shortCode: typeof s.shortCode === "string" && s.shortCode.trim() ? s.shortCode.trim() : (s.name as string).slice(0, 2).toUpperCase(),
					hue: clampInt(s.hue, 215, 0, 360),
					icon: typeof s.icon === "string" && s.icon.trim() ? s.icon.trim() : "book",
					...(typeof s.folderId === "string" && s.folderId ? { folderId: s.folderId } : {}),
					description: typeof s.description === "string" ? s.description.trim() : "",
				}))
		: [];

	const students: SchoolStudent[] = Array.isArray(raw.students)
		? raw.students
				.filter(isRecord)
				.filter((s) => typeof s.id === "string" && s.id && typeof s.name === "string" && s.name)
				.map((s) => {
					const topicOverrides: Record<string, StudentTopicOverride> = {};
					if (isRecord(s.topicOverrides)) {
						for (const [topicId, ov] of Object.entries(s.topicOverrides)) {
							if (!isRecord(ov)) continue;
							const clean: StudentTopicOverride = {};
							if (typeof ov.unlocked === "boolean") clean.unlocked = ov.unlocked;
							if (VALID_DIFFICULTIES.has(ov.difficultyOverride as TopicDifficulty)) {
								clean.difficultyOverride = ov.difficultyOverride as TopicDifficulty;
							}
							if (typeof ov.extraHint === "string" && ov.extraHint.trim()) {
								clean.extraHint = ov.extraHint.trim();
							}
							const completedGoalIds = Array.from(new Set(stringList(ov.completedGoalIds)));
							if (completedGoalIds.length > 0) {
								clean.completedGoalIds = completedGoalIds;
							}
							topicOverrides[topicId] = clean;
						}
					}
					const impulses: TeacherImpulse[] = Array.isArray(s.impulses)
						? s.impulses
								.filter(isRecord)
								.filter((imp) => typeof imp.id === "string" && typeof imp.topicId === "string" && typeof imp.message === "string")
								.map((imp) => ({
									id: imp.id as string,
									topicId: imp.topicId as string,
									message: (imp.message as string).trim(),
									createdAt: typeof imp.createdAt === "string" ? imp.createdAt : nowIso,
									applied: Boolean(imp.applied),
								}))
						: [];
					const name = (s.name as string).trim();
					const fallbackInitials = name
						.split(/\s+/)
						.slice(0, 2)
						.map((p) => p[0]?.toUpperCase() ?? "")
						.join("");
					const assignedTopicIds = Array.isArray(s.assignedTopicIds)
						? Array.from(new Set(stringList(s.assignedTopicIds)))
						: undefined;
					return {
						id: s.id as string,
						name,
						initials: typeof s.initials === "string" && s.initials.trim() ? s.initials.trim() : fallbackInitials,
						avatarHue: clampInt(s.avatarHue, 210, 0, 360),
						classId: typeof s.classId === "string" ? s.classId : classes[0]?.id ?? "",
						teacherNote: typeof s.teacherNote === "string" ? s.teacherNote : "",
						weeklyGoalMinutes: clampInt(s.weeklyGoalMinutes, 90, 10, 600),
						streakDays: clampInt(s.streakDays, 0, 0, 365),
						...(assignedTopicIds !== undefined ? { assignedTopicIds } : {}),
						topicOverrides,
						impulses,
					};
				})
		: [];

	const topics: CurriculumTopic[] = Array.isArray(raw.topics)
		? raw.topics
				.filter(isRecord)
				.filter((t) => typeof t.id === "string" && t.id && typeof t.title === "string" && t.title)
				.map((t, index) => {
					const goals = sanitizeCurriculumGoals(t.goals);
					const visualIds = Array.from(new Set(stringList(t.visualIds)));
					const openQuestions = Array.from(new Set(stringList(t.openQuestions)));
					const maxGoals = goals ? goals.length : 50;
					const requiredGoalsToPass =
						typeof t.requiredGoalsToPass === "number" && Number.isFinite(t.requiredGoalsToPass)
							? clampInt(t.requiredGoalsToPass, 1, 1, maxGoals)
							: undefined;
					return {
						id: t.id as string,
						subjectId: typeof t.subjectId === "string" ? t.subjectId : subjects[0]?.id ?? "",
						classId: typeof t.classId === "string" ? t.classId : classes[0]?.id ?? "",
						order: clampInt(t.order, index + 1, 0, 1000),
						title: (t.title as string).trim(),
						category: typeof t.category === "string" ? t.category.trim() : "",
						description: typeof t.description === "string" ? t.description.trim() : "",
						estimatedMinutes: clampInt(t.estimatedMinutes, 30, 5, 300),
						difficulty: VALID_DIFFICULTIES.has(t.difficulty as TopicDifficulty)
							? (t.difficulty as TopicDifficulty)
							: "mittel",
						prerequisites: stringList(t.prerequisites),
						releaseStatus: VALID_RELEASES.has(t.releaseStatus as TopicReleaseStatus)
							? (t.releaseStatus as TopicReleaseStatus)
							: "available",
						teacherGuidance: sanitizeTeacherGuidance(t.teacherGuidance),
						...(goals ? { goals } : {}),
						...(requiredGoalsToPass !== undefined ? { requiredGoalsToPass } : {}),
						...(visualIds.length > 0 ? { visualIds } : {}),
						...(openQuestions.length > 0 ? { openQuestions } : {}),
						createdAt: typeof t.createdAt === "string" ? t.createdAt : nowIso,
						updatedAt: typeof t.updatedAt === "string" ? t.updatedAt : nowIso,
					};
				})
		: [];

	const sessionLinks: Record<string, SessionSchoolLink> = {};
	if (isRecord(raw.sessionLinks)) {
		for (const [key, link] of Object.entries(raw.sessionLinks)) {
			if (!isRecord(link)) continue;
			const chatId = typeof link.chatId === "string" && link.chatId ? link.chatId : key;
			if (typeof link.studentId !== "string" || typeof link.topicId !== "string") continue;
			sessionLinks[chatId] = {
				chatId,
				studentId: link.studentId,
				topicId: link.topicId,
				subjectId: typeof link.subjectId === "string" ? link.subjectId : "",
				mode: link.mode === "practice" ? "practice" : "teach",
				startedAt: typeof link.startedAt === "string" ? link.startedAt : nowIso,
			};
		}
	}

	const alerts: TeacherAlert[] = Array.isArray(raw.alerts)
		? raw.alerts
				.filter(isRecord)
				.filter(
					(a) =>
						typeof a.id === "string" &&
						a.id &&
						typeof a.studentId === "string" &&
						typeof a.topicId === "string" &&
						typeof a.chatId === "string",
				)
				.map((a) => ({
					id: a.id as string,
					studentId: a.studentId as string,
					topicId: a.topicId as string,
					subjectId: typeof a.subjectId === "string" ? a.subjectId : "",
					chatId: a.chatId as string,
					severity: VALID_SEVERITIES.has(a.severity as AlertSeverity) ? (a.severity as AlertSeverity) : "mittel",
					status: VALID_ALERT_STATUS.has(a.status as AlertStatus) ? (a.status as AlertStatus) : "open",
					riskScore: clampInt(a.riskScore, 0, 0, 100),
					signals: Array.isArray(a.signals)
						? a.signals.filter((s): s is StruggleSignalKind => VALID_SIGNALS.has(s as StruggleSignalKind))
						: [],
					...(typeof a.stuckNodeId === "string" && a.stuckNodeId ? { stuckNodeId: a.stuckNodeId } : {}),
					...(typeof a.stuckNodeTitle === "string" && a.stuckNodeTitle ? { stuckNodeTitle: a.stuckNodeTitle } : {}),
					summary: typeof a.summary === "string" ? a.summary : "",
					rootCauseAnalysis: typeof a.rootCauseAnalysis === "string" ? a.rootCauseAnalysis : "",
					evidence: Array.isArray(a.evidence)
						? a.evidence
								.filter(isRecord)
								.filter((e) => VALID_SIGNALS.has(e.kind as StruggleSignalKind))
								.map((e) => ({
									kind: e.kind as StruggleSignalKind,
									label: typeof e.label === "string" ? e.label : "",
									detail: typeof e.detail === "string" ? e.detail : "",
									value: typeof e.value === "string" ? e.value : "",
								}))
						: [],
					recommendations: Array.isArray(a.recommendations)
						? a.recommendations
								.filter(isRecord)
								.filter((rec) => typeof rec.id === "string" && typeof rec.label === "string")
								.map((rec) => ({
									id: rec.id as string,
									actionType:
										rec.actionType === "send_impulse" ||
										rec.actionType === "switch_to_basis" ||
										rec.actionType === "start_practice" ||
										rec.actionType === "check_in"
											? rec.actionType
											: "check_in",
									label: rec.label as string,
									description: typeof rec.description === "string" ? rec.description : "",
									...(typeof rec.suggestedImpulse === "string" && rec.suggestedImpulse
										? { suggestedImpulse: rec.suggestedImpulse }
										: {}),
								}))
						: [],
					...(typeof a.teacherNote === "string" && a.teacherNote ? { teacherNote: a.teacherNote } : {}),
					createdAt: typeof a.createdAt === "string" ? a.createdAt : nowIso,
					updatedAt: typeof a.updatedAt === "string" ? a.updatedAt : nowIso,
				}))
		: [];

	const activeClassId =
		typeof raw.activeClassId === "string" && classes.some((c) => c.id === raw.activeClassId)
			? raw.activeClassId
			: classes[0]?.id ?? "";

	const activeStudentId =
		typeof raw.activeStudentId === "string" && students.some((s) => s.id === raw.activeStudentId)
			? raw.activeStudentId
			: students[0]?.id ?? "";

	return {
		version: 1,
		activeRole: VALID_ROLES.has(raw.activeRole as SchoolRole) ? (raw.activeRole as SchoolRole) : "teacher",
		activeClassId,
		activeStudentId,
		...(typeof raw.studentLockPin === "string" && raw.studentLockPin ? { studentLockPin: raw.studentLockPin } : {}),
		classes,
		subjects,
		students,
		topics,
		sessionLinks,
		alerts,
		hookConfig: sanitizeAlertHookConfig(raw.hookConfig),
		...(typeof raw.seededDemo === "boolean" ? { seededDemo: raw.seededDemo } : {}),
		updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : nowIso,
	};
}

// ─── Progress computation (pure folds over native ChatRecords) ──────────────

const QUESTION_TOOL_SET = new Set<string>(QUESTION_TOOLS);
const MAX_ACTIVE_GAP_MS = 15 * 60 * 1000;

/** Extract QuestionAnswerData from a toolResult message (details first, JSON content fallback). */
export function readQuestionAnswerFromMessage(message: LhMessage): Partial<QuestionAnswerData> | null {
	if (message.role !== "toolResult") return null;
	if (!QUESTION_TOOL_SET.has(message.toolName)) return null;
	if (isRecord(message.details)) {
		return message.details as Partial<QuestionAnswerData>;
	}
	if (Array.isArray(message.content)) {
		for (const block of message.content) {
			if (isRecord(block) && block.type === "text" && typeof block.text === "string") {
				try {
					const parsed: unknown = JSON.parse(block.text);
					if (isRecord(parsed)) return parsed as Partial<QuestionAnswerData>;
				} catch {
					// Not JSON — skip
				}
			}
		}
	}
	return null;
}

/** Estimate active study minutes from message + side-chat timestamps, capping idle gaps at 15 min. */
export function computeActiveMinutesFromRecord(record: ChatRecord): number {
	const timestamps: number[] = [];
	for (const msg of record.messages) {
		if (typeof msg.timestamp === "number" && Number.isFinite(msg.timestamp) && msg.timestamp > 0) {
			timestamps.push(msg.timestamp);
		}
	}
	for (const thread of record.sideChats ?? []) {
		for (const sm of thread.messages) {
			const parsed = Date.parse(sm.at);
			if (Number.isFinite(parsed)) timestamps.push(parsed);
		}
	}
	if (timestamps.length === 0) {
		const start = Date.parse(record.createdAt);
		const end = Date.parse(record.updatedAt);
		if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
			return Math.max(1, Math.round(Math.min(end - start, MAX_ACTIVE_GAP_MS) / 60_000));
		}
		return 0;
	}
	if (timestamps.length === 1) return record.messages.length > 0 ? 1 : 0;
	timestamps.sort((a, b) => a - b);
	let activeMs = 0;
	for (let i = 1; i < timestamps.length; i++) {
		const gap = timestamps[i]! - timestamps[i - 1]!;
		if (gap > 0) activeMs += Math.min(gap, MAX_ACTIVE_GAP_MS);
	}
	if (activeMs === 0) return record.messages.length >= 2 ? 1 : 0;
	return Math.max(1, Math.round(activeMs / 60_000));
}

export function effectiveTopicReleaseStatus(student: SchoolStudent, topic: CurriculumTopic): TopicReleaseStatus {
	const override = student.topicOverrides[topic.id];
	if (override?.unlocked === true && topic.releaseStatus === "locked") {
		return "available";
	}
	return topic.releaseStatus;
}

function highestSeverityOf(alerts: readonly TeacherAlert[]): AlertSeverity | null {
	let best: AlertSeverity | null = null;
	for (const alert of alerts) {
		if (best === null || ALERT_SEVERITY_RANK[alert.severity] > ALERT_SEVERITY_RANK[best]) {
			best = alert.severity;
		}
	}
	return best;
}

function latestAnswerForNode(
	messages: readonly LhMessage[],
	nodeId: string,
): { answered: boolean; correct?: boolean; pending: boolean } {
	const callIdsForNode = new Set<string>();
	let lastCallId: string | null = null;
	for (const m of messages) {
		if (m.role !== "assistant" || !Array.isArray(m.content)) continue;
		for (const block of m.content) {
			if (block.type !== "toolCall") continue;
			if (block.name !== "quiz" && block.name !== "explain") continue;
			const args = block.arguments as { nodeId?: unknown } | undefined;
			if (args?.nodeId === nodeId) {
				callIdsForNode.add(block.id);
				lastCallId = block.id;
			}
		}
	}
	if (!lastCallId) return { answered: false, pending: false };

	let lastResult: Partial<QuestionAnswerData> | null = null;
	for (const m of messages) {
		if (m.role === "toolResult" && m.toolCallId === lastCallId) {
			lastResult = readQuestionAnswerFromMessage(m);
		}
	}
	if (!lastResult) return { answered: false, pending: true };
	return {
		answered: !lastResult.dismissed,
		correct: lastResult.dontKnow ? false : lastResult.correct,
		pending: false,
	};
}

function planProgressForRecord(
	tree: PlanTree | undefined,
	messages: readonly LhMessage[],
): { completedSteps: number; totalSteps: number; percentComplete: number; currentNodeTitle: string | null } {
	if (!tree || tree.nodes.length === 0) {
		const percent = messages.length > 0 ? Math.min(20, messages.length * 4) : 0;
		return { completedSteps: 0, totalSteps: 0, percentComplete: percent, currentNodeTitle: null };
	}

	const statuses = derivePlanStatusesLh(tree, messages);
	const totalSteps = tree.nodes.length;
	const currentNode = statuses.current ? tree.nodes.find((n) => n.id === statuses.current) ?? null : null;

	// Count visited nodes plus the final current node when it has been passed cleanly.
	const touched = new Set<string>(statuses.visited);
	if (statuses.current) touched.add(statuses.current);

	let completedSteps = statuses.visited.size;
	if (statuses.current && !statuses.visited.has(statuses.current) && touched.size === totalSteps) {
		const check = latestAnswerForNode(messages, statuses.current);
		if (check.answered && check.correct === true && !check.pending) {
			completedSteps = totalSteps;
		}
	} else if (statuses.current && statuses.visited.has(statuses.current) && touched.size === totalSteps) {
		const check = latestAnswerForNode(messages, statuses.current);
		if (check.answered && check.correct === true && !check.pending) {
			completedSteps = totalSteps;
		}
	}

	let percentComplete: number;
	if (completedSteps >= totalSteps) {
		percentComplete = 100;
	} else if (completedSteps > 0) {
		percentComplete = Math.min(95, Math.round((completedSteps / totalSteps) * 100));
	} else if (statuses.current) {
		percentComplete = Math.max(10, Math.round((0.5 / totalSteps) * 100));
	} else if (messages.length > 0) {
		percentComplete = Math.min(15, Math.max(5, messages.length * 3));
	} else {
		percentComplete = 0;
	}

	return {
		completedSteps,
		totalSteps,
		percentComplete,
		currentNodeTitle: currentNode?.title ?? null,
	};
}

export function computeStudentTopicProgress(
	student: SchoolStudent,
	topic: CurriculumTopic,
	chatsById: Readonly<Record<string, ChatRecord>>,
	links: Readonly<Record<string, SessionSchoolLink>> | readonly SessionSchoolLink[],
	alerts: readonly TeacherAlert[],
): StudentTopicProgress {
	const linkList = Array.isArray(links) ? links : Object.values(links);
	const matchingLinks = linkList.filter((l) => l.studentId === student.id && l.topicId === topic.id);
	const linkedRecords = matchingLinks
		.map((l) => ({ link: l, record: chatsById[l.chatId] }))
		.filter((entry): entry is { link: SessionSchoolLink; record: ChatRecord } => entry.record !== undefined);

	// Prefer teach session as primary curriculum record, ordered newest first.
	linkedRecords.sort((a, b) => {
		if (a.link.mode !== b.link.mode) return a.link.mode === "teach" ? -1 : 1;
		return b.record.updatedAt.localeCompare(a.record.updatedAt);
	});

	const primary = linkedRecords[0]?.record ?? null;
	const openAlerts = alerts.filter(
		(a) => a.studentId === student.id && a.topicId === topic.id && a.status === "open",
	);
	const highestAlertSeverity = highestSeverityOf(openAlerts);

	let questionCount = 0;
	let gradedCount = 0;
	let correctCount = 0;
	let wrongCount = 0;
	let confidenceSum = 0;
	let confidenceCount = 0;
	let activeMinutes = 0;
	let lastActivityAt: string | null = null;

	for (const { record } of linkedRecords) {
		activeMinutes += computeActiveMinutesFromRecord(record);
		if (!lastActivityAt || record.updatedAt > lastActivityAt) {
			lastActivityAt = record.updatedAt;
		}
		for (const msg of record.messages) {
			const ans = readQuestionAnswerFromMessage(msg);
			if (!ans) continue;
			questionCount++;
			if (ans.dismissed) continue;
			if (ans.dontKnow) {
				gradedCount++;
				wrongCount++;
			} else if (typeof ans.correct === "boolean") {
				gradedCount++;
				if (ans.correct) correctCount++;
				else wrongCount++;
			}
			if (typeof ans.confidence === "number" && Number.isFinite(ans.confidence)) {
				confidenceSum += normalizeConfidenceToFiveScale(ans.confidence);
				confidenceCount++;
			}
		}
	}

	const plan = primary
		? planProgressForRecord(primary.tree, primary.messages)
		: { completedSteps: 0, totalSteps: 0, percentComplete: 0, currentNodeTitle: null };

	const accuracy = gradedCount > 0 ? Math.round((correctCount / gradedCount) * 1000) / 1000 : null;
	const avgConfidence = confidenceCount > 0 ? Math.round((confidenceSum / confidenceCount) * 100) / 100 : null;

	let status: StudentTopicProgressStatus;
	const hasSevereOpenAlert =
		highestAlertSeverity === "kritisch" || highestAlertSeverity === "hoch" || highestAlertSeverity === "mittel";

	if (!primary || primary.messages.length === 0) {
		status = hasSevereOpenAlert ? "struggling" : effectiveTopicReleaseStatus(student, topic);
	} else if (hasSevereOpenAlert && (plan.percentComplete < 100 || highestAlertSeverity === "kritisch")) {
		status = "struggling";
	} else if (plan.percentComplete >= 100) {
		status = "completed";
	} else {
		status = "in_progress";
	}

	return {
		topicId: topic.id,
		studentId: student.id,
		status,
		percentComplete: plan.percentComplete,
		completedSteps: plan.completedSteps,
		totalSteps: plan.totalSteps,
		accuracy,
		avgConfidence,
		activeMinutes,
		questionCount,
		wrongCount,
		lastActivityAt,
		chatId: primary?.id ?? matchingLinks[0]?.chatId ?? null,
		openAlertCount: openAlerts.length,
		highestAlertSeverity,
		currentNodeTitle: plan.currentNodeTitle,
	};
}

export function computeClassOverview(
	state: SchoolState,
	chatsById: Readonly<Record<string, ChatRecord>>,
): ClassOverview {
	const classId = state.activeClassId || state.classes[0]?.id || "";
	const classStudents = classId
		? state.students.filter((s) => s.classId === classId)
		: state.students;
	const classTopics = classId
		? state.topics.filter((t) => t.classId === classId).sort((a, b) => a.order - b.order)
		: [...state.topics].sort((a, b) => a.order - b.order);

	const classStudentIds = new Set(classStudents.map((s) => s.id));
	const matrix: Record<string, Record<string, StudentTopicProgress>> = {};
	const studentSummaries: StudentOverviewSummary[] = [];

	let activeStudents = 0;
	let completedModulesCount = 0;
	let progressSum = 0;
	let progressCells = 0;

	for (const student of classStudents) {
		const row: Record<string, StudentTopicProgress> = {};
		let stuActiveMinutes = 0;
		let stuProgressSum = 0;
		let stuProgressCells = 0;
		let stuCompleted = 0;
		let stuInProgress = 0;
		let stuStruggling = 0;
		let stuLastActivity: string | null = null;

		for (const topic of classTopics) {
			const cell = computeStudentTopicProgress(student, topic, chatsById, state.sessionLinks, state.alerts);
			row[topic.id] = cell;
			stuActiveMinutes += cell.activeMinutes;
			if (cell.lastActivityAt && (!stuLastActivity || cell.lastActivityAt > stuLastActivity)) {
				stuLastActivity = cell.lastActivityAt;
			}
			if (cell.status === "completed") {
				stuCompleted++;
				completedModulesCount++;
			} else if (cell.status === "struggling") {
				stuStruggling++;
			} else if (cell.status === "in_progress") {
				stuInProgress++;
			}
			const countsForProgress =
				student.assignedTopicIds !== undefined
					? student.assignedTopicIds.includes(topic.id)
					: cell.status !== "locked";
			if (countsForProgress) {
				stuProgressSum += cell.percentComplete;
				stuProgressCells++;
				progressSum += cell.percentComplete;
				progressCells++;
			}
		}

		matrix[student.id] = row;
		const studentOpenAlerts = state.alerts.filter((a) => a.studentId === student.id && a.status === "open");
		if (stuCompleted > 0 || stuInProgress > 0 || stuStruggling > 0 || stuActiveMinutes > 0) {
			activeStudents++;
		}

		studentSummaries.push({
			studentId: student.id,
			name: student.name,
			initials: student.initials,
			avatarHue: student.avatarHue,
			streakDays: student.streakDays,
			weeklyGoalMinutes: student.weeklyGoalMinutes,
			activeMinutes: stuActiveMinutes,
			averageProgressPercent: stuProgressCells > 0 ? Math.round(stuProgressSum / stuProgressCells) : 0,
			completedTopics: stuCompleted,
			inProgressTopics: stuInProgress,
			strugglingTopics: stuStruggling,
			openAlertCount: studentOpenAlerts.length,
			highestAlertSeverity: highestSeverityOf(studentOpenAlerts),
			lastActivityAt: stuLastActivity,
		});
	}

	const openAlerts = state.alerts
		.filter((a) => a.status === "open" && (!classId || classStudentIds.has(a.studentId)))
		.sort((a, b) => {
			const sevDiff = ALERT_SEVERITY_RANK[b.severity] - ALERT_SEVERITY_RANK[a.severity];
			if (sevDiff !== 0) return sevDiff;
			if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore;
			return b.updatedAt.localeCompare(a.updatedAt);
		});

	const criticalAlertsCount = openAlerts.filter((a) => a.severity === "kritisch").length;

	return {
		classId,
		kpis: {
			totalStudents: classStudents.length,
			activeStudents,
			averageProgressPercent: progressCells > 0 ? Math.round(progressSum / progressCells) : 0,
			openAlertsCount: openAlerts.length,
			criticalAlertsCount,
			completedModulesCount,
		},
		students: studentSummaries,
		matrix,
		openAlerts,
	};
}

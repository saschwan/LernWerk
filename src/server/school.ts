/**
 * School server services — classroom state orchestration, curriculum CRUD,
 * student overrides, teacher impulses, session launching, prompt context
 * lookup, and demo classroom seeding/reset.
 */

import { randomUUID } from "node:crypto";
import type { SchoolPromptContext } from "../agent/school-prompts.ts";
import type { ChatRecord } from "../core/contracts/chat.ts";
import { emit } from "../core/events.ts";
import { buildDemoClassroomSeed } from "../core/school-seed.ts";
import { instantiateSyllabusForClass } from "../core/syllabus.ts";
import {
	computeClassOverview,
	createEmptySchoolState,
	DEFAULT_ALERT_HOOK_CONFIG,
	type ClassOverview,
	type CurriculumGoal,
	type CurriculumTopic,
	type SchoolClass,
	type SchoolRole,
	type SchoolState,
	type SchoolStudent,
	type SocraticStrictness,
	type StudentTopicOverride,
	type TeacherGuidance,
	type TeacherImpulse,
	type TopicDifficulty,
	type TopicReleaseStatus,
} from "../core/school.ts";
import type { AuthUser } from "../core/school-auth.ts";
import type { SourceOrganization } from "../core/source-organization.ts";
import { schoolStore } from "../store/school.ts";
import {
	getAuthUserFromRequest,
	registerStudentAccount,
	type RegisterStudentAccountResult,
} from "./school-auth.ts";
import { stores } from "./stores.ts";

// ─── State boot & demo seeding ──────────────────────────────────────────────

/**
 * Return the persisted SchoolState. On first boot outside test mode, seeds
 * the demo classroom (Klasse 9b) automatically. In test mode (NODE_ENV=test),
 * NEVER auto-seeds — returns a clean empty state unless explicitly seeded.
 */
export function ensureSchoolState(): SchoolState {
	const existing = schoolStore.readSchoolState();
	if (existing) return existing;
	if (process.env.NODE_ENV !== "test") {
		return seedDemoClassroom();
	}
	return createEmptySchoolState();
}

function mergeDemoOrganization(existing: SourceOrganization, demo: SourceOrganization): SourceOrganization {
	const folderIds = new Set(existing.folders.map((f) => f.id));
	const folders = [...existing.folders];
	for (const folder of demo.folders) {
		if (!folderIds.has(folder.id)) {
			folders.push(folder);
			folderIds.add(folder.id);
		}
	}
	const placements = { ...existing.placements };
	for (const [sourceId, placement] of Object.entries(demo.placements)) {
		if (!Object.hasOwn(placements, sourceId)) {
			placements[sourceId] = placement;
		}
	}
	return { version: 1, folders, placements };
}

/**
 * Populate the demo classroom: writes demo chats, demo graph nodes/chains,
 * subject folders in source organization, and persisted school state with
 * evidence-backed initial alerts. Idempotent on graph ledgers and folders.
 */
export function seedDemoClassroom(now: Date = new Date()): SchoolState {
	const { schoolState, demoChats, demoGraphNodes, demoGraphChains, demoOrganization } =
		buildDemoClassroomSeed(now);

	for (const chat of demoChats) {
		schoolStore.writeSeedChatRecord(chat);
	}

	// Preserve non-demo user graph entries while replacing any previous demo seed entries cleanly.
	const existingNodes = stores.graphStore.readNodes().filter((n) => !n.id.startsWith("n_demo_"));
	const existingChains = stores.graphStore.readChains().filter((c) => !c.id.startsWith("arg_demo_"));
	stores.graphStore.rewriteLedgers({
		nodes: [...existingNodes, ...demoGraphNodes],
		chains: [...existingChains, ...demoGraphChains],
	});

	const currentOrg = stores.sourceOrganizationStore.read();
	stores.sourceOrganizationStore.write(mergeDemoOrganization(currentOrg, demoOrganization));

	schoolStore.writeSchoolState(schoolState);
	emit("chats-changed", {});
	return schoolState;
}

/**
 * Reset the demo classroom back to its fresh seeded state.
 */
export function resetDemoClassroom(now: Date = new Date()): SchoolState {
	const prev = schoolStore.readSchoolState();
	if (prev) {
		for (const chatId of Object.keys(prev.sessionLinks)) {
			if (chatId.startsWith("chat_demo_")) {
				stores.chatStore.deleteChat(chatId);
			}
		}
	}
	return seedDemoClassroom(now);
}

// ─── API route authorization helpers ────────────────────────────────────────

/**
 * Resolve the request's auth user and enforce teacher-only API access.
 * - Students ALWAYS receive 403.
 * - Unauthenticated callers receive 401 outside NODE_ENV=test.
 * - Teachers (and cookie-less unit tests under NODE_ENV=test) are allowed.
 */
export async function enforceTeacherApiAccess(
	req?: Request,
): Promise<{ authUser: AuthUser | null } | { response: Response }> {
	const authUser = req ? await getAuthUserFromRequest(req) : null;
	if (authUser?.role === "student") {
		return {
			response: Response.json({ error: "Nur für Lehrkräfte zugänglich." }, { status: 403 }),
		};
	}
	if (!authUser && process.env.NODE_ENV !== "test") {
		return {
			response: Response.json({ error: "Nicht angemeldet." }, { status: 401 }),
		};
	}
	return { authUser };
}

/**
 * Resolve the request's auth user and require authentication outside NODE_ENV=test.
 * Students and teachers are both allowed; callers inspect `authUser` for role scoping.
 */
export async function enforceAuthenticatedApiAccess(
	req?: Request,
): Promise<{ authUser: AuthUser | null } | { response: Response }> {
	const authUser = req ? await getAuthUserFromRequest(req) : null;
	if (!authUser && process.env.NODE_ENV !== "test") {
		return {
			response: Response.json({ error: "Nicht angemeldet." }, { status: 401 }),
		};
	}
	return { authUser };
}

// ─── Dashboard & context switching ──────────────────────────────────────────

export interface SchoolDashboardData {
	state: SchoolState;
	overview: ClassOverview;
}

export function getSchoolDashboardData(): SchoolDashboardData {
	const state = ensureSchoolState();
	const chatsById: Record<string, ChatRecord> = {};
	for (const chatId of Object.keys(state.sessionLinks)) {
		const record = stores.chatStore.getChat(chatId);
		if (record) chatsById[chatId] = record;
	}
	const overview = computeClassOverview(state, chatsById);
	return { state, overview };
}

/**
 * Return role-scoped dashboard data:
 * - For an authenticated student: strictly isolated to ONLY that student,
 *   their own class, their class's topics with confidential teacher guidance
 *   (`pedagogicalHints`, `commonMisconceptions`) stripped, their own session
 *   links, zero alerts, and a single-student overview.
 * - For teachers (or unauthenticated test calls): full classroom view.
 */
export function getScopedSchoolDashboardData(user: AuthUser | null): SchoolDashboardData {
	if (user?.role === "student" && user.studentId) {
		const full = getSchoolDashboardData();
		const student = full.state.students.find((s) => s.id === user.studentId);
		const studentClassId = student?.classId ?? user.classId ?? "";

		const scopedClasses = studentClassId
			? full.state.classes.filter((c) => c.id === studentClassId)
			: [];
		const scopedTopics: CurriculumTopic[] = studentClassId
			? full.state.topics
					.filter((t) => t.classId === studentClassId)
					.map((t) => ({
						...t,
						teacherGuidance: {
							...t.teacherGuidance,
							pedagogicalHints: "",
							commonMisconceptions: [],
						},
					}))
			: [];
		const scopedSessionLinks = Object.fromEntries(
			Object.entries(full.state.sessionLinks).filter(([, link]) => link.studentId === user.studentId),
		);

		const { studentLockPin: _omitPin, ...stateRest } = full.state;
		const scopedState: SchoolState = {
			...stateRest,
			activeRole: "student",
			activeStudentId: user.studentId,
			activeClassId: studentClassId,
			classes: scopedClasses,
			students: student ? [student] : [],
			topics: scopedTopics,
			sessionLinks: scopedSessionLinks,
			alerts: [],
			hookConfig: {
				...full.state.hookConfig,
				webhookUrl: "",
			},
		};

		const scopedChatsById: Record<string, ChatRecord> = {};
		for (const chatId of Object.keys(scopedSessionLinks)) {
			const record = stores.chatStore.getChat(chatId);
			if (record) scopedChatsById[chatId] = record;
		}
		const scopedOverview = computeClassOverview(scopedState, scopedChatsById);

		return {
			state: scopedState,
			overview: scopedOverview,
		};
	}

	return getSchoolDashboardData();
}

export interface AddSchoolClassInput {
	name: string;
	schoolType?: string;
	gradeLevel?: string;
	teacherName?: string;
	subjectIds?: string[];
}

export function addSchoolClass(
	input: AddSchoolClassInput,
): { state: SchoolState; schoolClass: SchoolClass } {
	const trimmedName = input.name?.trim();
	if (!trimmedName) {
		throw new Error("Klassenname darf nicht leer sein.");
	}

	const state = ensureSchoolState();
	const subjectIds = Array.isArray(input.subjectIds)
		? Array.from(
				new Set(
					input.subjectIds
						.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
						.map((id) => id.trim()),
				),
			)
		: [];

	const schoolClass: SchoolClass = {
		id: `cls_${randomUUID().slice(0, 8)}`,
		name: trimmedName,
		schoolType: typeof input.schoolType === "string" ? input.schoolType.trim() : "",
		gradeLevel: typeof input.gradeLevel === "string" ? input.gradeLevel.trim() : "",
		teacherName: typeof input.teacherName === "string" ? input.teacherName.trim() : "",
		subjectIds,
	};

	const nowIso = new Date().toISOString();
	const next: SchoolState = {
		...state,
		activeClassId: schoolClass.id,
		classes: [...state.classes, schoolClass],
		updatedAt: nowIso,
	};
	schoolStore.writeSchoolState(next);
	emit("school-changed", {});
	return { state: next, schoolClass };
}

export interface UpdateSchoolContextPatch {
	activeRole?: SchoolRole;
	activeClassId?: string;
	activeStudentId?: string;
	studentLockPin?: string;
}

export function updateSchoolContext(patch: UpdateSchoolContextPatch): SchoolState {
	const state = ensureSchoolState();
	const next: SchoolState = { ...state, updatedAt: new Date().toISOString() };

	if (patch.activeRole === "teacher" || patch.activeRole === "student") {
		next.activeRole = patch.activeRole;
	}
	if (typeof patch.activeClassId === "string" && patch.activeClassId.trim()) {
		if (state.classes.length === 0 || state.classes.some((c) => c.id === patch.activeClassId)) {
			next.activeClassId = patch.activeClassId;
		} else {
			throw new Error(`Klasse nicht gefunden: ${patch.activeClassId}`);
		}
	}
	if (typeof patch.activeStudentId === "string" && patch.activeStudentId.trim()) {
		if (state.students.length === 0 || state.students.some((s) => s.id === patch.activeStudentId)) {
			next.activeStudentId = patch.activeStudentId;
		} else {
			throw new Error(`Schülerin/Schüler nicht gefunden: ${patch.activeStudentId}`);
		}
	}
	if (typeof patch.studentLockPin === "string") {
		const trimmed = patch.studentLockPin.trim();
		if (trimmed) next.studentLockPin = trimmed;
		else delete next.studentLockPin;
	}

	schoolStore.writeSchoolState(next);
	return next;
}

// ─── Curriculum topic management ────────────────────────────────────────────

export interface TopicUpsertInput {
	id?: string;
	subjectId: string;
	classId?: string;
	order?: number;
	title: string;
	category?: string;
	description?: string;
	estimatedMinutes?: number;
	difficulty?: TopicDifficulty;
	prerequisites?: string[];
	releaseStatus?: TopicReleaseStatus;
	teacherGuidance?: Partial<TeacherGuidance>;
	goals?: CurriculumGoal[];
	requiredGoalsToPass?: number;
	visualIds?: string[];
	openQuestions?: string[];
}

const VALID_DIFFICULTIES = new Set<TopicDifficulty>(["basis", "mittel", "erweitert"]);
const VALID_STRICTNESS = new Set<SocraticStrictness>(["sanft", "ausgewogen", "fordernd"]);
const VALID_RELEASES = new Set<TopicReleaseStatus>(["locked", "available", "recommended"]);

function normalizeTopicGoals(raw: unknown): CurriculumGoal[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const seen = new Set<string>();
	const goals: CurriculumGoal[] = [];
	for (const item of raw) {
		if (!item || typeof item !== "object") continue;
		const rec = item as Partial<CurriculumGoal>;
		const id = typeof rec.id === "string" ? rec.id.trim() : "";
		const title = typeof rec.title === "string" ? rec.title.trim() : "";
		if (!id || !title || seen.has(id)) continue;
		seen.add(id);
		goals.push({
			id,
			title,
			description: typeof rec.description === "string" ? rec.description.trim() : "",
			masteryCriteria: typeof rec.masteryCriteria === "string" ? rec.masteryCriteria.trim() : "",
		});
	}
	return goals.length > 0 ? goals : undefined;
}

function normalizeVisualIds(raw: unknown): string[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const ids = Array.from(
		new Set(
			raw
				.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
				.map((id) => id.trim()),
		),
	);
	return ids.length > 0 ? ids : undefined;
}

export function createOrUpdateTopic(input: TopicUpsertInput): { state: SchoolState; topic: CurriculumTopic } {
	const state = ensureSchoolState();
	const title = input.title?.trim();
	if (!title) throw new Error("Thementitel darf nicht leer sein.");
	if (!input.subjectId?.trim()) throw new Error("Fach-ID (subjectId) ist erforderlich.");

	const nowIso = new Date().toISOString();
	const existingIndex = input.id ? state.topics.findIndex((t) => t.id === input.id) : -1;
	const existing = existingIndex >= 0 ? state.topics[existingIndex] : undefined;

	const prevGuidance = existing?.teacherGuidance;
	const rawG = input.teacherGuidance ?? {};
	const teacherGuidance: TeacherGuidance = {
		learningObjectives: rawG.learningObjectives ?? prevGuidance?.learningObjectives ?? [],
		keyConcepts: rawG.keyConcepts ?? prevGuidance?.keyConcepts ?? [],
		commonMisconceptions: rawG.commonMisconceptions ?? prevGuidance?.commonMisconceptions ?? [],
		pedagogicalHints: rawG.pedagogicalHints ?? prevGuidance?.pedagogicalHints ?? "",
		targetGrade: rawG.targetGrade ?? prevGuidance?.targetGrade ?? "9. Klasse",
		socraticStrictness: VALID_STRICTNESS.has(rawG.socraticStrictness as SocraticStrictness)
			? (rawG.socraticStrictness as SocraticStrictness)
			: prevGuidance?.socraticStrictness ?? "ausgewogen",
		allowPracticeMode: rawG.allowPracticeMode ?? prevGuidance?.allowPracticeMode ?? true,
	};

	const goals = input.goals !== undefined ? normalizeTopicGoals(input.goals) : existing?.goals;
	const visualIds = input.visualIds !== undefined ? normalizeVisualIds(input.visualIds) : existing?.visualIds;
	const openQuestions = input.openQuestions !== undefined ? normalizeVisualIds(input.openQuestions) : existing?.openQuestions;
	const maxGoals = goals ? goals.length : 50;
	const rawRequired =
		typeof input.requiredGoalsToPass === "number" && Number.isFinite(input.requiredGoalsToPass)
			? input.requiredGoalsToPass
			: existing?.requiredGoalsToPass;
	const requiredGoalsToPass =
		rawRequired !== undefined ? Math.max(1, Math.min(maxGoals, Math.round(rawRequired))) : undefined;

	const maxOrder = state.topics.reduce((max, t) => Math.max(max, t.order), 0);
	const topic: CurriculumTopic = {
		id: existing?.id ?? (input.id?.trim() || `top_${randomUUID().slice(0, 8)}`),
		subjectId: input.subjectId.trim(),
		classId: input.classId?.trim() || existing?.classId || state.activeClassId || state.classes[0]?.id || "cls_default",
		order: typeof input.order === "number" && Number.isFinite(input.order) ? Math.round(input.order) : existing?.order ?? maxOrder + 1,
		title,
		category: input.category?.trim() ?? existing?.category ?? "Allgemein",
		description: input.description?.trim() ?? existing?.description ?? "",
		estimatedMinutes:
			typeof input.estimatedMinutes === "number" && Number.isFinite(input.estimatedMinutes)
				? Math.max(5, Math.min(300, Math.round(input.estimatedMinutes)))
				: existing?.estimatedMinutes ?? 30,
		difficulty: VALID_DIFFICULTIES.has(input.difficulty as TopicDifficulty)
			? (input.difficulty as TopicDifficulty)
			: existing?.difficulty ?? "mittel",
		prerequisites: input.prerequisites ?? existing?.prerequisites ?? [],
		releaseStatus: VALID_RELEASES.has(input.releaseStatus as TopicReleaseStatus)
			? (input.releaseStatus as TopicReleaseStatus)
			: existing?.releaseStatus ?? "available",
		teacherGuidance,
		...(goals ? { goals } : {}),
		...(requiredGoalsToPass !== undefined ? { requiredGoalsToPass } : {}),
		...(visualIds ? { visualIds } : {}),
		...(openQuestions ? { openQuestions } : {}),
		createdAt: existing?.createdAt ?? nowIso,
		updatedAt: nowIso,
	};

	const topics = [...state.topics];
	if (existingIndex >= 0) topics[existingIndex] = topic;
	else topics.push(topic);

	const next: SchoolState = { ...state, topics, updatedAt: nowIso };
	schoolStore.writeSchoolState(next);
	return { state: next, topic };
}

export function deleteTopic(topicId: string): { deleted: boolean; state: SchoolState } {
	const state = ensureSchoolState();
	const exists = state.topics.some((t) => t.id === topicId);
	if (!exists) return { deleted: false, state };

	const nowIso = new Date().toISOString();
	const topics = state.topics
		.filter((t) => t.id !== topicId)
		.map((t) => ({
			...t,
			prerequisites: t.prerequisites.filter((pid) => pid !== topicId),
		}));

	const students = state.students.map((s) => {
		if (!Object.hasOwn(s.topicOverrides, topicId)) return s;
		const topicOverrides = { ...s.topicOverrides };
		delete topicOverrides[topicId];
		return { ...s, topicOverrides };
	});

	const alerts = state.alerts.filter((a) => a.topicId !== topicId);
	const next: SchoolState = { ...state, topics, students, alerts, updatedAt: nowIso };
	schoolStore.writeSchoolState(next);
	return { deleted: true, state: next };
}

// ─── Student profile & teacher impulses ─────────────────────────────────────

export interface AddStudentInput {
	name: string;
	classId?: string;
	teacherNote?: string;
	weeklyGoalMinutes?: number;
}

const STUDENT_AVATAR_HUES = [205, 255, 160, 28, 330, 190, 285, 135] as const;

function deriveStudentInitials(name: string): string {
	const parts = name.trim().split(/\s+/).filter(Boolean);
	if (parts.length >= 2) {
		return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
	}
	return name.trim().slice(0, 2).toUpperCase();
}

function deriveAvatarHue(name: string, index: number): number {
	let hash = index;
	for (let i = 0; i < name.length; i++) {
		hash = (hash * 31 + name.charCodeAt(i)) % 997;
	}
	return STUDENT_AVATAR_HUES[Math.abs(hash) % STUDENT_AVATAR_HUES.length]!;
}

export function addStudentToClass(
	input: AddStudentInput,
): { state: SchoolState; student: SchoolStudent; credentials: RegisterStudentAccountResult } {
	const trimmedName = input.name?.trim();
	if (!trimmedName) {
		throw new Error("Name der Schülerin / des Schülers darf nicht leer sein.");
	}

	const state = ensureSchoolState();
	const requestedClassId = input.classId?.trim();
	if (
		requestedClassId &&
		state.classes.length > 0 &&
		!state.classes.some((c) => c.id === requestedClassId)
	) {
		throw new Error(`Klasse nicht gefunden: ${requestedClassId}`);
	}

	const classId = requestedClassId || state.activeClassId || state.classes[0]?.id || "cls_default";
	const weeklyGoalMinutes =
		typeof input.weeklyGoalMinutes === "number" && Number.isFinite(input.weeklyGoalMinutes)
			? Math.max(10, Math.min(600, Math.round(input.weeklyGoalMinutes)))
			: 90;

	const student: SchoolStudent = {
		id: `stu_${randomUUID().slice(0, 8)}`,
		name: trimmedName,
		initials: deriveStudentInitials(trimmedName),
		avatarHue: deriveAvatarHue(trimmedName, state.students.length),
		classId,
		teacherNote: typeof input.teacherNote === "string" ? input.teacherNote.trim() : "",
		weeklyGoalMinutes,
		streakDays: 0,
		topicOverrides: {},
		impulses: [],
	};

	const nowIso = new Date().toISOString();
	const next: SchoolState = {
		...state,
		activeStudentId: state.activeStudentId || student.id,
		students: [...state.students, student],
		updatedAt: nowIso,
	};
	schoolStore.writeSchoolState(next);
	const credentials = registerStudentAccount({
		studentId: student.id,
		name: student.name,
		classId: student.classId,
		initials: student.initials,
		avatarHue: student.avatarHue,
	});
	emit("school-changed", {});
	return { state: next, student, credentials };
}

export interface StudentProfilePatch {
	teacherNote?: string;
	weeklyGoalMinutes?: number;
	assignedTopicIds?: string[];
	topicOverrides?: Record<string, StudentTopicOverride | null>;
}

export function updateStudentProfile(
	studentId: string,
	patch: StudentProfilePatch,
): { state: SchoolState; student: SchoolStudent } {
	const state = ensureSchoolState();
	const idx = state.students.findIndex((s) => s.id === studentId);
	if (idx < 0) throw new Error(`Schülerin/Schüler nicht gefunden: ${studentId}`);

	const current = state.students[idx]!;
	const nextOverrides: Record<string, StudentTopicOverride> = { ...current.topicOverrides };
	if (patch.topicOverrides) {
		for (const [topicId, ov] of Object.entries(patch.topicOverrides)) {
			if (ov === null) {
				delete nextOverrides[topicId];
			} else {
				nextOverrides[topicId] = { ...(nextOverrides[topicId] ?? {}), ...ov };
			}
		}
	}

	const validClassTopicIds = new Set(
		state.topics.filter((t) => t.classId === current.classId).map((t) => t.id),
	);
	const nextAssignedTopicIds = Array.isArray(patch.assignedTopicIds)
		? Array.from(
				new Set(
					patch.assignedTopicIds
						.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
						.map((id) => id.trim())
						.filter((id) => validClassTopicIds.size === 0 || validClassTopicIds.has(id)),
				),
			)
		: undefined;

	const student: SchoolStudent = {
		...current,
		...(typeof patch.teacherNote === "string" ? { teacherNote: patch.teacherNote } : {}),
		...(typeof patch.weeklyGoalMinutes === "number" && Number.isFinite(patch.weeklyGoalMinutes)
			? { weeklyGoalMinutes: Math.max(10, Math.min(600, Math.round(patch.weeklyGoalMinutes))) }
			: {}),
		...(nextAssignedTopicIds !== undefined ? { assignedTopicIds: nextAssignedTopicIds } : {}),
		topicOverrides: nextOverrides,
	};

	const students = [...state.students];
	students[idx] = student;

	const next: SchoolState = { ...state, students, updatedAt: new Date().toISOString() };
	schoolStore.writeSchoolState(next);
	emit("school-changed", {});
	return { state: next, student };
}

/**
 * Apply a Swiss syllabus preset (e.g. "lp21-ch-4" or "lp21-ch-5") to a class:
 * adds missing subjects, replaces/populates the class's syllabus topics, and
 * optionally assigns recommended starter topics to students who have none yet.
 */
export function applySyllabusToClass(params: {
	classId: string;
	syllabusId: string;
}): { state: SchoolState; addedTopicsCount: number } {
	const state = ensureSchoolState();
	const clsIdx = state.classes.findIndex((c) => c.id === params.classId);
	if (clsIdx < 0) throw new Error(`Klasse nicht gefunden: ${params.classId}`);

	const nowIso = new Date().toISOString();
	const instantiated = instantiateSyllabusForClass({
		presetId: params.syllabusId,
		classId: params.classId,
		nowIso,
	});
	if (!instantiated) {
		throw new Error(`Lehrplan nicht gefunden: ${params.syllabusId}`);
	}

	const existingSubjectsById = new Map(state.subjects.map((s) => [s.id, s]));
	const nextSubjects = [...state.subjects];
	for (const subj of instantiated.subjects) {
		if (!existingSubjectsById.has(subj.id)) {
			nextSubjects.push(subj);
			existingSubjectsById.set(subj.id, subj);
		}
	}

	const otherClassTopics = state.topics.filter((t) => t.classId !== params.classId);
	const nextTopics = [...otherClassTopics, ...instantiated.topics];

	const nextClasses = [...state.classes];
	const currentClass = nextClasses[clsIdx]!;
	nextClasses[clsIdx] = {
		...currentClass,
		syllabusId: instantiated.preset.id,
		gradeLevel: currentClass.gradeLevel || instantiated.preset.gradeLevel,
		subjectIds: Array.from(
			new Set([...currentClass.subjectIds, ...instantiated.subjects.map((s) => s.id)]),
		),
	};

	const starterTopicIds = instantiated.topics
		.filter((t) => t.releaseStatus === "recommended")
		.slice(0, 3)
		.map((t) => t.id);
	const fallbackStarter =
		starterTopicIds.length > 0
			? starterTopicIds
			: instantiated.topics.slice(0, 3).map((t) => t.id);

	const validNewIds = new Set(instantiated.topics.map((t) => t.id));
	const nextStudents = state.students.map((s) => {
		if (s.classId !== params.classId) return s;
		const kept = (s.assignedTopicIds ?? []).filter((id) => validNewIds.has(id));
		return {
			...s,
			assignedTopicIds: kept.length > 0 ? kept : fallbackStarter,
		};
	});

	const next: SchoolState = {
		...state,
		classes: nextClasses,
		subjects: nextSubjects,
		topics: nextTopics,
		students: nextStudents,
		updatedAt: nowIso,
	};
	schoolStore.writeSchoolState(next);
	emit("school-changed", {});
	return { state: next, addedTopicsCount: instantiated.topics.length };
}

/** Assign or unassign a single syllabus topic across all students in a class. */
export function assignTopicToClass(params: {
	classId: string;
	topicId: string;
	assigned: boolean;
}): { state: SchoolState } {
	const state = ensureSchoolState();
	const topic = state.topics.find((t) => t.id === params.topicId && t.classId === params.classId);
	if (!topic) throw new Error(`Thema nicht gefunden: ${params.topicId}`);

	const classTopicIds = state.topics.filter((t) => t.classId === params.classId).map((t) => t.id);
	const nextStudents = state.students.map((s) => {
		if (s.classId !== params.classId) return s;
		const base = s.assignedTopicIds ?? classTopicIds;
		const set = new Set(base);
		if (params.assigned) set.add(params.topicId);
		else set.delete(params.topicId);
		return { ...s, assignedTopicIds: Array.from(set) };
	});

	const next: SchoolState = {
		...state,
		students: nextStudents,
		updatedAt: new Date().toISOString(),
	};
	schoolStore.writeSchoolState(next);
	emit("school-changed", {});
	return { state: next };
}

export interface AddTeacherImpulseOptions {
	resolveAlertId?: string;
	acknowledgeRelatedAlerts?: boolean;
}

export function addTeacherImpulse(
	studentId: string,
	topicId: string,
	message: string,
	options?: AddTeacherImpulseOptions,
): { state: SchoolState; student: SchoolStudent; impulse: TeacherImpulse } {
	const trimmed = message?.trim();
	if (!trimmed) throw new Error("Impuls-Nachricht darf nicht leer sein.");

	const state = ensureSchoolState();
	const idx = state.students.findIndex((s) => s.id === studentId);
	if (idx < 0) throw new Error(`Schülerin/Schüler nicht gefunden: ${studentId}`);

	const nowIso = new Date().toISOString();
	const impulse: TeacherImpulse = {
		id: `imp_${randomUUID().slice(0, 8)}`,
		topicId,
		message: trimmed,
		createdAt: nowIso,
		applied: false,
	};

	const current = state.students[idx]!;
	const student: SchoolStudent = {
		...current,
		impulses: [...current.impulses, impulse],
	};

	const students = [...state.students];
	students[idx] = student;

	const alerts = state.alerts.map((alert) => {
		if (options?.resolveAlertId && alert.id === options.resolveAlertId) {
			return { ...alert, status: "resolved" as const, updatedAt: nowIso };
		}
		if (
			options?.acknowledgeRelatedAlerts !== false &&
			alert.studentId === studentId &&
			alert.topicId === topicId &&
			alert.status === "open"
		) {
			return { ...alert, status: "acknowledged" as const, updatedAt: nowIso };
		}
		return alert;
	});

	const next: SchoolState = { ...state, students, alerts, updatedAt: nowIso };
	schoolStore.writeSchoolState(next);
	return { state: next, student, impulse };
}

// ─── Session launching & prompt context lookup ──────────────────────────────

export interface LaunchStudentTopicSessionResult {
	chatId: string;
	reused: boolean;
	topic: CurriculumTopic;
	student: SchoolStudent;
}

export function launchStudentTopicSession(params: {
	studentId: string;
	topicId: string;
	mode?: "teach" | "practice";
}): LaunchStudentTopicSessionResult {
	const mode = params.mode === "practice" ? "practice" : "teach";
	const state = ensureSchoolState();
	const student = state.students.find((s) => s.id === params.studentId);
	if (!student) throw new Error(`Schülerin/Schüler nicht gefunden: ${params.studentId}`);
	const topic = state.topics.find((t) => t.id === params.topicId);
	if (!topic) throw new Error(`Thema nicht gefunden: ${params.topicId}`);

	// Reuse existing live session for (studentId, topicId, mode) if it still exists on disk.
	const existingLinks = Object.values(state.sessionLinks)
		.filter((l) => l.studentId === student.id && l.topicId === topic.id && l.mode === mode)
		.sort((a, b) => b.startedAt.localeCompare(a.startedAt));

	for (const link of existingLinks) {
		if (stores.chatStore.getChat(link.chatId)) {
			return { chatId: link.chatId, reused: true, topic, student };
		}
	}

	// Create a new session with title "${topic.title} — ${student.name}".
	const chat = stores.chatStore.createChat(
		`${topic.title} — ${student.name}`,
		mode === "practice" ? "practice" : undefined,
	);

	// Stamp strong model slot if configured; silently continue if BYOK slots are still empty.
	try {
		const strong = stores.settingsStore.readSettings()?.models?.strong;
		if (strong?.model) {
			stores.chatStore.saveSettings(chat.id, {
				model: { provider: strong.model.provider, id: strong.model.id },
				...(strong.thinkingLevel ? { thinkingLevel: strong.thinkingLevel } : {}),
			});
		}
	} catch {
		// Unconfigured or unreadable settings never block session creation.
	}

	// Place session in the subject's SourceFolder if that folder exists.
	const subject = state.subjects.find((s) => s.id === topic.subjectId);
	if (subject?.folderId) {
		try {
			const org = stores.sourceOrganizationStore.read();
			if (org.folders.some((f) => f.id === subject.folderId)) {
				stores.sourceOrganizationStore.write({
					...org,
					placements: {
						...org.placements,
						[chat.id]: { folderId: subject.folderId },
					},
				});
			}
		} catch {
			// Placement is presentation metadata; never block session launch.
		}
	}

	const nowIso = new Date().toISOString();
	const next: SchoolState = {
		...state,
		sessionLinks: {
			...state.sessionLinks,
			[chat.id]: {
				chatId: chat.id,
				studentId: student.id,
				topicId: topic.id,
				subjectId: topic.subjectId,
				mode,
				startedAt: chat.createdAt,
			},
		},
		updatedAt: nowIso,
	};
	schoolStore.writeSchoolState(next);

	return { chatId: chat.id, reused: false, topic, student };
}

/**
 * Look up the full SchoolPromptContext (matching src/agent/school-prompts.ts)
 * for a given chatId, or null when the chat is not linked to a school topic
 * session. Never triggers auto-seeding.
 */
export function getSchoolPromptContextForChat(
	chatId: string,
	locale: "de" | "en" = "de",
): SchoolPromptContext | null {
	const state = schoolStore.readSchoolState();
	if (!state) return null;
	const link = state.sessionLinks[chatId];
	if (!link) return null;

	const student = state.students.find((s) => s.id === link.studentId);
	const topic = state.topics.find((t) => t.id === link.topicId);
	if (!student || !topic) return null;

	const subject = state.subjects.find((s) => s.id === (link.subjectId || topic.subjectId));
	const schoolClass = state.classes.find((c) => c.id === (student.classId || topic.classId));

	const override = student.topicOverrides[topic.id];
	const difficulty = override?.difficultyOverride ?? topic.difficulty;
	const baseHints = topic.teacherGuidance.pedagogicalHints.trim();
	const extraHint = override?.extraHint?.trim();
	const pedagogicalHints = [baseHints, extraHint ? `Individueller Zusatzhinweis: ${extraHint}` : ""]
		.filter(Boolean)
		.join("\n\n");

	const activeImpulses = student.impulses
		.filter((imp) => imp.topicId === topic.id)
		.map((imp) => ({ message: imp.message, createdAt: imp.createdAt }));

	return {
		locale,
		studentName: student.name,
		gradeLevel: schoolClass?.gradeLevel || topic.teacherGuidance.targetGrade,
		subjectName: subject?.name ?? topic.category,
		topicTitle: topic.title,
		topicDescription: topic.description,
		difficulty,
		learningObjectives: topic.teacherGuidance.learningObjectives,
		keyConcepts: topic.teacherGuidance.keyConcepts,
		commonMisconceptions: topic.teacherGuidance.commonMisconceptions,
		...(pedagogicalHints ? { pedagogicalHints } : {}),
		socraticStrictness: topic.teacherGuidance.socraticStrictness,
		...(student.teacherNote.trim() ? { studentProfileNote: student.teacherNote.trim() } : {}),
		teacherImpulses: activeImpulses,
	};
}

export { DEFAULT_ALERT_HOOK_CONFIG };

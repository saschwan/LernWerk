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
import {
	computeClassOverview,
	createEmptySchoolState,
	DEFAULT_ALERT_HOOK_CONFIG,
	type ClassOverview,
	type CurriculumTopic,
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
import type { SourceOrganization } from "../core/source-organization.ts";
import { schoolStore } from "../store/school.ts";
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
}

const VALID_DIFFICULTIES = new Set<TopicDifficulty>(["basis", "mittel", "erweitert"]);
const VALID_STRICTNESS = new Set<SocraticStrictness>(["sanft", "ausgewogen", "fordernd"]);
const VALID_RELEASES = new Set<TopicReleaseStatus>(["locked", "available", "recommended"]);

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
): { state: SchoolState; student: SchoolStudent } {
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
	emit("school-changed", {});
	return { state: next, student };
}

export interface StudentProfilePatch {
	teacherNote?: string;
	weeklyGoalMinutes?: number;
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

	const student: SchoolStudent = {
		...current,
		...(typeof patch.teacherNote === "string" ? { teacherNote: patch.teacherNote } : {}),
		...(typeof patch.weeklyGoalMinutes === "number" && Number.isFinite(patch.weeklyGoalMinutes)
			? { weeklyGoalMinutes: Math.max(10, Math.min(600, Math.round(patch.weeklyGoalMinutes))) }
			: {}),
		topicOverrides: nextOverrides,
	};

	const students = [...state.students];
	students[idx] = student;

	const next: SchoolState = { ...state, students, updatedAt: new Date().toISOString() };
	schoolStore.writeSchoolState(next);
	return { state: next, student };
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

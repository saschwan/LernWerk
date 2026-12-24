"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	ArrowRight,
	Award,
	BookOpen,
	Check,
	CheckCircle2,
	ChevronDown,
	Clock,
	Compass,
	Dumbbell,
	Flame,
	Loader2,
	Lock,
	Network,
	Play,
	RefreshCw,
	Sparkles,
	Target,
} from "lucide-react";
import {
	effectiveTopicReleaseStatus,
	formatMinutes,
	formatPercent,
	formatRelativeTime,
	type CurriculumTopic,
	type SchoolStudent,
	type SchoolSubject,
	type StudentTopicProgress,
	type StudentTopicProgressStatus,
	type TopicDifficulty,
} from "@/src/core";
import { TopBar } from "@/components/top-bar";
import { useSchool } from "@/components/school-context";
import { useI18n } from "@/components/i18n";
import {
	computeStudentInsights,
	type StudentMilestone,
} from "@/components/student/student-insights";
import { cn } from "@/lib/utils";

type LaunchMode = "teach" | "practice";

const DIFFICULTY_LABEL: Record<TopicDifficulty, string> = {
	basis: "Basis",
	mittel: "Mittel",
	erweitert: "Erweitert",
};

const STATUS_META: Record<
	StudentTopicProgressStatus,
	{ label: string; badgeClass: string; dotClass: string }
> = {
	completed: {
		label: "Abgeschlossen",
		badgeClass:
			"border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
		dotClass: "border-emerald-500 bg-emerald-500 text-background",
	},
	in_progress: {
		label: "In Bearbeitung",
		badgeClass: "border-sky-500/30 bg-sky-500/12 text-sky-600 dark:text-sky-400",
		dotClass: "border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400",
	},
	struggling: {
		label: "Übung empfohlen",
		badgeClass:
			"border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-400",
		dotClass: "border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400",
	},
	recommended: {
		label: "Empfohlen",
		badgeClass:
			"border-violet-500/30 bg-violet-500/12 text-violet-600 dark:text-violet-400",
		dotClass:
			"border-violet-500 bg-violet-500/15 text-violet-600 dark:text-violet-400",
	},
	available: {
		label: "Freigeschaltet",
		badgeClass: "border-border bg-accent/70 text-foreground",
		dotClass: "border-border bg-card text-muted-foreground",
	},
	locked: {
		label: "Noch gesperrt",
		badgeClass: "border-border/70 bg-muted text-muted-foreground",
		dotClass: "border-border/70 bg-muted text-muted-foreground",
	},
};

function subjectColor(hue: number): string {
	return `hsl(${hue}, 65%, 52%)`;
}

function subjectTint(hue: number, alpha = 0.14): string {
	return `hsla(${hue}, 65%, 52%, ${alpha})`;
}

function fallbackTopicProgress(
	student: SchoolStudent,
	topic: CurriculumTopic,
): StudentTopicProgress {
	return {
		topicId: topic.id,
		studentId: student.id,
		status: effectiveTopicReleaseStatus(student, topic),
		percentComplete: 0,
		completedSteps: 0,
		totalSteps: 0,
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
	};
}

function pickSpotlightTopic(
	topics: readonly CurriculumTopic[],
	progressByTopic: Readonly<Record<string, StudentTopicProgress>>,
): CurriculumTopic | null {
	if (topics.length === 0) return null;

	const active = topics.filter((topic) => {
		const status = progressByTopic[topic.id]?.status;
		return status === "in_progress" || status === "struggling";
	});
	if (active.length > 0) {
		return [...active].sort((a, b) => {
			const pa = progressByTopic[a.id];
			const pb = progressByTopic[b.id];
			const ta = pa?.lastActivityAt ?? "";
			const tb = pb?.lastActivityAt ?? "";
			if (ta !== tb) return tb.localeCompare(ta);
			if (pa?.status !== pb?.status) {
				return pa?.status === "struggling" ? -1 : 1;
			}
			return a.order - b.order;
		})[0]!;
	}

	const recommended = topics.filter(
		(topic) => progressByTopic[topic.id]?.status === "recommended",
	);
	if (recommended.length > 0) {
		return [...recommended].sort((a, b) => a.order - b.order)[0]!;
	}

	const available = topics.filter(
		(topic) => progressByTopic[topic.id]?.status === "available",
	);
	if (available.length > 0) {
		return [...available].sort((a, b) => a.order - b.order)[0]!;
	}

	const completed = topics.filter(
		(topic) => progressByTopic[topic.id]?.status === "completed",
	);
	if (completed.length > 0) {
		return [...completed].sort((a, b) => {
			const ta = progressByTopic[a.id]?.lastActivityAt ?? "";
			const tb = progressByTopic[b.id]?.lastActivityAt ?? "";
			if (ta !== tb) return tb.localeCompare(ta);
			return b.order - a.order;
		})[0]!;
	}

	return topics[0] ?? null;
}

function StudentSwitcher({
	students,
	activeStudent,
	onSelect,
}: {
	students: readonly SchoolStudent[];
	activeStudent: SchoolStudent;
	onSelect: (studentId: string) => void;
}) {
	const [open, setOpen] = useState(false);
	const rootRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!open) return;
		const onPointerDown = (event: MouseEvent) => {
			if (!rootRef.current?.contains(event.target as Node)) {
				setOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setOpen(false);
		};
		document.addEventListener("mousedown", onPointerDown);
		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("mousedown", onPointerDown);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [open]);

	if (students.length <= 1) {
		return (
			<div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-ui text-foreground">
				<span
					className="flex size-5 items-center justify-center rounded-full text-[10px] font-semibold text-white"
					style={{ backgroundColor: subjectColor(activeStudent.avatarHue) }}
				>
					{activeStudent.initials}
				</span>
				<span className="max-w-32 truncate">{activeStudent.name}</span>
			</div>
		);
	}

	return (
		<div ref={rootRef} className="relative">
			<button
				type="button"
				aria-haspopup="menu"
				aria-expanded={open}
				onClick={() => setOpen((prev) => !prev)}
				className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-ui text-foreground transition-colors hover:bg-accent"
			>
				<span
					className="flex size-5 items-center justify-center rounded-full text-[10px] font-semibold text-white"
					style={{ backgroundColor: subjectColor(activeStudent.avatarHue) }}
				>
					{activeStudent.initials}
				</span>
				<span className="max-w-32 truncate">{activeStudent.name}</span>
				<ChevronDown
					className={cn(
						"size-3.5 text-muted-foreground transition-transform",
						open && "rotate-180",
					)}
				/>
			</button>

			{open ? (
				<div
					role="menu"
					data-lh-menu-options=""
					className="absolute right-0 top-full z-40 mt-1.5 w-60 rounded-xl border border-border bg-popover p-1.5 shadow-xl"
				>
					<div className="px-2.5 py-1.5 text-[11px] font-ui text-muted-foreground">
						Schüleransicht wechseln
					</div>
					<div className="max-h-72 overflow-y-auto">
						{students.map((student) => {
							const selected = student.id === activeStudent.id;
							return (
								<button
									key={student.id}
									type="button"
									role="menuitem"
									onClick={() => {
										onSelect(student.id);
										setOpen(false);
									}}
									className={cn(
										"flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-ui",
										selected ? "bg-accent text-foreground" : "text-foreground",
									)}
								>
									<span
										className="flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
										style={{ backgroundColor: subjectColor(student.avatarHue) }}
									>
										{student.initials}
									</span>
									<span className="min-w-0 flex-1 truncate">{student.name}</span>
									{selected ? (
										<Check className="size-3.5 shrink-0 text-foreground" />
									) : null}
								</button>
							);
						})}
					</div>
				</div>
			) : null}
		</div>
	);
}

function SubjectPill({ subject }: { subject: SchoolSubject }) {
	return (
		<span
			className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-ui text-foreground"
			style={{
				borderColor: subjectTint(subject.hue, 0.35),
				backgroundColor: subjectTint(subject.hue, 0.14),
			}}
		>
			<span
				className="size-2 rounded-full"
				style={{ backgroundColor: subjectColor(subject.hue) }}
			/>
			<span>{subject.name}</span>
		</span>
	);
}

function KnowledgeGraphInvitation({
	subjects,
}: {
	subjects: readonly SchoolSubject[];
}) {
	const dots = subjects.slice(0, 4);
	const fallbackHues = [215, 195, 145, 35];

	return (
		<section className="rounded-xl border border-border bg-card p-6">
			<div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex items-start gap-4">
					<div
						aria-hidden="true"
						className="hidden shrink-0 rounded-xl border border-border bg-background/70 p-2.5 sm:block"
					>
						<svg
							width="76"
							height="52"
							viewBox="0 0 76 52"
							fill="none"
							className="block"
						>
							<line
								x1="14"
								y1="36"
								x2="34"
								y2="16"
								stroke="currentColor"
								strokeOpacity="0.28"
								strokeWidth="1.5"
							/>
							<line
								x1="34"
								y1="16"
								x2="62"
								y2="14"
								stroke="currentColor"
								strokeOpacity="0.28"
								strokeWidth="1.5"
							/>
							<line
								x1="34"
								y1="16"
								x2="52"
								y2="38"
								stroke="currentColor"
								strokeOpacity="0.28"
								strokeWidth="1.5"
							/>
							<line
								x1="14"
								y1="36"
								x2="52"
								y2="38"
								stroke="currentColor"
								strokeOpacity="0.2"
								strokeWidth="1.2"
							/>
							{[
								{ cx: 14, cy: 36, r: 5 },
								{ cx: 34, cy: 16, r: 6 },
								{ cx: 62, cy: 14, r: 4.5 },
								{ cx: 52, cy: 38, r: 5 },
							].map((pt, idx) => (
								<circle
									key={idx}
									cx={pt.cx}
									cy={pt.cy}
									r={pt.r}
									fill={subjectColor(dots[idx]?.hue ?? fallbackHues[idx]!)}
								/>
							))}
						</svg>
					</div>

					<div className="space-y-1">
						<div className="flex items-center gap-2 text-xs font-ui text-muted-foreground">
							<Network className="size-3.5" />
							<span>Fächerübergreifend vernetzen</span>
						</div>
						<h2 className="font-title text-xl tracking-tight text-foreground">
							Dein Wissensgraph
						</h2>
						<p className="max-w-xl font-prose text-base text-muted-foreground">
							Entdecke, wie Begriffe aus Mathematik, Physik, Biologie und Geschichte
							zusammenhängen — und welche Konzepte du bereits sicher beherrschst.
						</p>
					</div>
				</div>

				<Link
					href="/wissensgraph"
					className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-ui text-foreground transition-colors hover:bg-accent"
				>
					<span>Wissensgraph öffnen</span>
					<ArrowRight className="size-4" />
				</Link>
			</div>
		</section>
	);
}

export function StudentDashboard() {
	const router = useRouter();
	const { locale } = useI18n();
	const {
		state,
		overview,
		loading,
		error,
		activeClass,
		activeStudent,
		refresh,
		setActiveStudent,
		launchTopicSession,
	} = useSchool();

	const [selectedSubjectId, setSelectedSubjectId] = useState<string>("all");
	const [launchingKey, setLaunchingKey] = useState<string | null>(null);
	const [launchError, setLaunchError] = useState<string | null>(null);
	const [expandedConcepts, setExpandedConcepts] = useState<
		Record<string, boolean>
	>({});

	const classStudents = useMemo(() => {
		if (!state) return [];
		if (!activeClass) return state.students;
		return state.students.filter((s) => s.classId === activeClass.id);
	}, [state, activeClass]);

	const classTopics = useMemo(() => {
		if (!state) return [];
		const list = activeClass
			? state.topics.filter((t) => t.classId === activeClass.id)
			: state.topics;
		return [...list].sort((a, b) => a.order - b.order);
	}, [state, activeClass]);

	const subjectsById = useMemo(() => {
		const map = new Map<string, SchoolSubject>();
		for (const subject of state?.subjects ?? []) {
			map.set(subject.id, subject);
		}
		return map;
	}, [state]);

	const topicsById = useMemo(() => {
		const map = new Map<string, CurriculumTopic>();
		for (const topic of state?.topics ?? []) {
			map.set(topic.id, topic);
		}
		return map;
	}, [state]);

	const classSubjects = useMemo(() => {
		if (!state) return [];
		const usedIds = new Set<string>(activeClass?.subjectIds ?? []);
		for (const topic of classTopics) usedIds.add(topic.subjectId);
		const ordered: SchoolSubject[] = [];
		for (const subject of state.subjects) {
			if (usedIds.size === 0 || usedIds.has(subject.id)) {
				ordered.push(subject);
			}
		}
		return ordered;
	}, [state, activeClass, classTopics]);

	// Reset subject filter if active class changes and filter is no longer valid.
	const activeSubjectFilter = useMemo(() => {
		if (selectedSubjectId === "all") return "all";
		return classSubjects.some((s) => s.id === selectedSubjectId)
			? selectedSubjectId
			: "all";
	}, [selectedSubjectId, classSubjects]);

	const progressByTopic = useMemo(() => {
		const record: Record<string, StudentTopicProgress> = {};
		if (!activeStudent) return record;
		const matrixRow = overview?.matrix[activeStudent.id] ?? {};
		for (const topic of classTopics) {
			record[topic.id] =
				matrixRow[topic.id] ?? fallbackTopicProgress(activeStudent, topic);
		}
		return record;
	}, [activeStudent, overview, classTopics]);

	const studentSummary = useMemo(() => {
		if (!activeStudent) return null;
		return (
			overview?.students.find((s) => s.studentId === activeStudent.id) ?? null
		);
	}, [overview, activeStudent]);

	const spotlightTopic = useMemo(
		() => pickSpotlightTopic(classTopics, progressByTopic),
		[classTopics, progressByTopic],
	);

	const studentInsights = useMemo(() => {
		if (!activeStudent || !state) return null;
		return computeStudentInsights(activeStudent, state, overview);
	}, [activeStudent, state, overview]);

	const teacherHints = useMemo(() => {
		if (!activeStudent) return [];
		const items: Array<{
			id: string;
			topicTitle: string;
			subjectHue: number;
			message: string;
			createdAt?: string;
		}> = [];

		for (const [topicId, override] of Object.entries(
			activeStudent.topicOverrides,
		)) {
			if (!override.extraHint) continue;
			const topic = topicsById.get(topicId);
			const subject = topic ? subjectsById.get(topic.subjectId) : undefined;
			items.push({
				id: `hint-${topicId}`,
				topicTitle: topic?.title ?? "Aktuelles Thema",
				subjectHue: subject?.hue ?? 215,
				message: override.extraHint,
			});
		}

		const sortedImpulses = [...activeStudent.impulses].sort((a, b) =>
			b.createdAt.localeCompare(a.createdAt),
		);
		for (const impulse of sortedImpulses.slice(0, 2)) {
			const topic = topicsById.get(impulse.topicId);
			const subject = topic ? subjectsById.get(topic.subjectId) : undefined;
			items.push({
				id: impulse.id,
				topicTitle: topic?.title ?? "Aktuelles Thema",
				subjectHue: subject?.hue ?? 215,
				message: impulse.message,
				createdAt: impulse.createdAt,
			});
		}

		return items.slice(0, 2);
	}, [activeStudent, topicsById, subjectsById]);

	const groupedSubjects = useMemo(() => {
		const visibleSubjects =
			activeSubjectFilter === "all"
				? classSubjects
				: classSubjects.filter((s) => s.id === activeSubjectFilter);

		return visibleSubjects
			.map((subject) => {
				const topics = classTopics
					.filter((t) => t.subjectId === subject.id)
					.sort((a, b) => a.order - b.order);
				const completedCount = topics.filter(
					(t) => progressByTopic[t.id]?.status === "completed",
				).length;
				return { subject, topics, completedCount };
			})
			.filter((group) => group.topics.length > 0);
	}, [classSubjects, activeSubjectFilter, classTopics, progressByTopic]);

	const handleLaunch = useCallback(
		async (topicId: string, mode: LaunchMode) => {
			if (launchingKey) return;
			const key = `${topicId}:${mode}`;
			setLaunchingKey(key);
			setLaunchError(null);
			try {
				const result = await launchTopicSession({ topicId, mode });
				if (result?.chatId) {
					router.push(`/chat/${result.chatId}`);
				} else {
					setLaunchError(
						"Die Lernsitzung konnte gerade nicht geöffnet werden. Bitte versuche es gleich noch einmal.",
					);
				}
			} catch {
				setLaunchError(
					"Die Lernsitzung konnte gerade nicht geöffnet werden. Bitte versuche es gleich noch einmal.",
				);
			} finally {
				setLaunchingKey(null);
			}
		},
		[launchTopicSession, launchingKey, router],
	);

	// Header chrome shared across states.
	const header = (
		<TopBar>
			<div className="flex min-w-0 items-center gap-3">
				<h1 className="truncate font-title text-3xl tracking-tight text-foreground">
					Mein Lernplan
				</h1>
				{activeClass ? (
					<span className="hidden rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-ui text-muted-foreground sm:inline-flex">
						{activeClass.name}
					</span>
				) : null}
			</div>

			<div className="ml-auto flex items-center gap-2">
				{activeStudent ? (
					<StudentSwitcher
						students={classStudents}
						activeStudent={activeStudent}
						onSelect={(id) => {
							void setActiveStudent(id);
						}}
					/>
				) : null}
				<Link
					href="/wissensgraph"
					className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-ui text-foreground transition-colors hover:bg-accent"
				>
					<Network className="size-3.5 text-muted-foreground" />
					<span>Wissensgraph</span>
				</Link>
			</div>
		</TopBar>
	);

	if (loading && !state) {
		return (
			<div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground">
				{header}
				<main
					data-testid="student-dashboard"
					className="flex-1 overflow-y-auto"
				>
					<div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
						<div className="space-y-2">
							<div className="h-9 w-56 animate-pulse rounded-lg bg-card" />
							<div className="h-5 w-96 max-w-full animate-pulse rounded-lg bg-card" />
						</div>
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
							{[0, 1, 2].map((i) => (
								<div
									key={i}
									className="h-28 animate-pulse rounded-xl border border-border bg-card"
								/>
							))}
						</div>
						<div className="h-56 animate-pulse rounded-xl border border-border bg-card" />
					</div>
				</main>
			</div>
		);
	}

	if (error && !state) {
		return (
			<div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground">
				{header}
				<main
					data-testid="student-dashboard"
					className="flex-1 overflow-y-auto"
				>
					<div className="mx-auto max-w-2xl px-6 py-16">
						<div className="rounded-xl border border-border bg-card p-6 text-center space-y-4">
							<h2 className="font-title text-2xl text-foreground">
								Lernplan gerade nicht erreichbar
							</h2>
							<p className="font-prose text-base text-muted-foreground">
								Dein Lernstand konnte nicht geladen werden. Mit einem Klick kannst
								du es sofort erneut versuchen.
							</p>
							<button
								type="button"
								onClick={() => void refresh()}
								className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-ui text-primary-foreground transition-opacity hover:opacity-90"
							>
								<RefreshCw className="size-4" />
								<span>Erneut laden</span>
							</button>
						</div>
					</div>
				</main>
			</div>
		);
	}

	if (!activeStudent) {
		return (
			<div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground">
				{header}
				<main
					data-testid="student-dashboard"
					className="flex-1 overflow-y-auto"
				>
					<div className="mx-auto max-w-2xl px-6 py-16">
						<div className="rounded-xl border border-border bg-card p-8 text-center space-y-3">
							<Compass className="mx-auto size-8 text-muted-foreground" />
							<h2 className="font-title text-2xl text-foreground">
								Noch kein Lernprofil ausgewählt
							</h2>
							<p className="font-prose text-base text-muted-foreground">
								Sobald deine Klasse eingerichtet ist, findest du hier direkt deine
								Fächer und deinen nächsten Lernschritt.
							</p>
						</div>
					</div>
				</main>
			</div>
		);
	}

	const firstName = activeStudent.name.split(/\s+/)[0] || activeStudent.name;
	const activeMinutes = studentSummary?.activeMinutes ?? 0;
	const weeklyGoalMinutes = Math.max(1, activeStudent.weeklyGoalMinutes || 90);
	const weeklyGoalPercent = Math.min(
		100,
		Math.round((activeMinutes / weeklyGoalMinutes) * 100),
	);
	const totalTopicsCount = classTopics.length;
	const completedTopicsCount =
		studentSummary?.completedTopics ??
		classTopics.filter((t) => progressByTopic[t.id]?.status === "completed")
			.length;
	const averageProgressPercent = studentSummary?.averageProgressPercent ?? 0;
	const streakDays = activeStudent.streakDays;

	const spotlightProgress = spotlightTopic
		? progressByTopic[spotlightTopic.id]
		: null;
	const spotlightSubject = spotlightTopic
		? subjectsById.get(spotlightTopic.subjectId)
		: undefined;
	const spotlightStarted =
		spotlightProgress?.status === "in_progress" ||
		spotlightProgress?.status === "struggling" ||
		Boolean(spotlightProgress?.chatId);
	const spotlightCompleted = spotlightProgress?.status === "completed";
	const spotlightDifficulty = spotlightTopic
		? (activeStudent.topicOverrides[spotlightTopic.id]?.difficultyOverride ??
			spotlightTopic.difficulty)
		: "mittel";

	return (
		<div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground">
			{header}

			<main
				data-testid="student-dashboard"
				className="flex-1 overflow-y-auto"
			>
				<div className="mx-auto max-w-5xl space-y-8 px-6 py-8">
					{/* Welcome & Progress Hero */}
					<section className="space-y-5">
						<div className="space-y-1.5">
							<h2 className="font-title text-3xl tracking-tight text-foreground">
								Hallo {firstName}
							</h2>
							<p className="font-prose text-base text-muted-foreground">
								Keine Einrichtung nötig — wähle einfach deinen nächsten Lernschritt.
							</p>
						</div>

						{launchError ? (
							<div
								role="alert"
								className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm font-prose text-foreground"
							>
								{launchError}
							</div>
						) : null}

						<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
							{/* Tile 1: Weekly Goal */}
							<div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5">
								<div className="flex items-center justify-between text-xs font-ui text-muted-foreground">
									<span>Wochenziel</span>
									<Target className="size-4 text-muted-foreground" />
								</div>
								<div className="mt-3 space-y-2.5">
									<div className="flex items-baseline justify-between gap-2">
										<span className="font-title text-2xl text-foreground">
											{activeMinutes} / {weeklyGoalMinutes} Min.
										</span>
										<span className="text-xs font-ui text-muted-foreground">
											{formatPercent(weeklyGoalPercent, locale)}
										</span>
									</div>
									<div className="h-1.5 w-full overflow-hidden rounded-full bg-accent">
										<div
											className={cn(
												"h-full rounded-full transition-all duration-300",
												weeklyGoalPercent >= 100
													? "bg-emerald-500"
													: "bg-foreground/85",
											)}
											style={{ width: `${weeklyGoalPercent}%` }}
										/>
									</div>
								</div>
							</div>

							{/* Tile 2: Completed Topics */}
							<div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5">
								<div className="flex items-center justify-between text-xs font-ui text-muted-foreground">
									<span>Abgeschlossene Themen</span>
									<CheckCircle2 className="size-4 text-emerald-500" />
								</div>
								<div className="mt-3 space-y-2.5">
									<div className="flex items-baseline justify-between gap-2">
										<span className="font-title text-2xl text-foreground">
											{completedTopicsCount} von {totalTopicsCount}
										</span>
										<span className="text-xs font-ui text-muted-foreground">
											Ø {formatPercent(averageProgressPercent, locale)}
										</span>
									</div>
									<div className="h-1.5 w-full overflow-hidden rounded-full bg-accent">
										<div
											className="h-full rounded-full bg-emerald-500 transition-all duration-300"
											style={{
												width: `${totalTopicsCount > 0 ? Math.round((completedTopicsCount / totalTopicsCount) * 100) : 0}%`,
											}}
										/>
									</div>
								</div>
							</div>

							{/* Tile 3: Streak */}
							<div className="flex flex-col justify-between rounded-xl border border-border bg-card p-5">
								<div className="flex items-center justify-between text-xs font-ui text-muted-foreground">
									<span>Lernserie</span>
									<Flame className="size-4 text-warning" />
								</div>
								<div className="mt-3 space-y-1">
									<div className="flex items-baseline gap-2">
										<span className="font-title text-2xl text-foreground">
											{streakDays} {streakDays === 1 ? "Tag" : "Tage"}
										</span>
									</div>
									<p className="font-prose text-sm text-muted-foreground">
										{streakDays >= 5
											? "Starke Konstanz — bleib ruhig in deinem Rhythmus."
											: streakDays > 0
												? "Schön drangeblieben — jeder Schritt zählt."
												: "Starte heute mit einer kurzen Einheit."}
									</p>
								</div>
							</div>
						</div>

						{/* Deine Stärken & Meilensteine Strip */}
						{studentInsights ? (
							<div
								data-testid="student-insights-strip"
								className="rounded-xl border border-border bg-card/85 px-5 py-4 space-y-3.5"
							>
								<div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
									<div className="flex flex-wrap items-center gap-2.5">
										<span className="text-xs font-ui uppercase tracking-wider text-muted-foreground">
											Deine Stärken & Meilensteine
										</span>
										<span className="rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-ui text-muted-foreground">
											{studentInsights.earnedMilestonesCount} von{" "}
											{studentInsights.milestones.length} erreicht
										</span>
										{studentInsights.strongestSubject ? (
											<span
												className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-ui text-foreground"
												style={{
													borderColor: subjectTint(
														studentInsights.strongestSubject.hue,
														0.35,
													),
													backgroundColor: subjectTint(
														studentInsights.strongestSubject.hue,
														0.12,
													),
												}}
											>
												<span
													className="size-2 rounded-full"
													style={{
														backgroundColor: subjectColor(
															studentInsights.strongestSubject.hue,
														),
													}}
												/>
												<span>
													Stärke: {studentInsights.strongestSubject.name} (
													{formatPercent(
														studentInsights.strongestSubject.percent,
														locale,
													)}
													)
												</span>
											</span>
										) : null}
									</div>
									<p className="font-prose text-sm text-muted-foreground">
										{studentInsights.recommendedMicroGoal}
									</p>
								</div>

								<div className="flex flex-wrap items-center gap-2">
									{studentInsights.milestones.map((milestone: StudentMilestone) => {
										const Icon =
											milestone.icon === "sparkles"
												? Sparkles
												: milestone.icon === "flame"
													? Flame
													: milestone.icon === "award"
														? Award
														: Compass;
										return (
											<span
												key={milestone.id}
												title={milestone.description}
												className={cn(
													"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-ui transition-colors",
													milestone.earned
														? "border-emerald-500/30 bg-emerald-500/10 text-foreground"
														: "border-dashed border-border bg-background/50 text-muted-foreground/75",
												)}
											>
												<Icon
													className={cn(
														"size-3.5 shrink-0",
														milestone.earned
															? "text-emerald-600 dark:text-emerald-400"
															: "text-muted-foreground/60",
													)}
												/>
												<span>{milestone.title}</span>
												{milestone.earned ? (
													<Check className="size-3 text-emerald-600 dark:text-emerald-400" />
												) : null}
											</span>
										);
									})}
								</div>
							</div>
						) : null}
					</section>

					{/* Spotlight Card: Dein nächster Schritt */}
					{spotlightTopic && spotlightProgress ? (
						<section
							className="relative overflow-hidden rounded-xl border border-border bg-card p-6"
							style={{
								boxShadow: spotlightSubject
									? `inset 4px 0 0 0 ${subjectColor(spotlightSubject.hue)}`
									: undefined,
							}}
						>
							<div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
								<div className="min-w-0 flex-1 space-y-3.5">
									<div className="flex flex-wrap items-center gap-2">
										<span className="text-xs font-ui uppercase tracking-wider text-muted-foreground">
											Dein nächster Schritt
										</span>
										<span aria-hidden="true" className="text-muted-foreground/50">
											·
										</span>
										{spotlightSubject ? (
											<SubjectPill subject={spotlightSubject} />
										) : null}
										<span
											className={cn(
												"inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-ui",
												STATUS_META[spotlightProgress.status].badgeClass,
											)}
										>
											{STATUS_META[spotlightProgress.status].label}
										</span>
									</div>

									<div className="space-y-1.5">
										<h3 className="font-title text-2xl tracking-tight text-foreground">
											{spotlightTopic.title}
										</h3>
										{spotlightTopic.description ? (
											<p className="max-w-2xl font-prose text-base text-muted-foreground">
												{spotlightTopic.description}
											</p>
										) : null}
									</div>

									{/* Progress & metadata */}
									<div className="max-w-xl space-y-2 pt-1">
										<div className="flex flex-wrap items-center justify-between gap-2 text-xs font-ui text-muted-foreground">
											<span>
												{spotlightProgress.totalSteps > 0
													? `Schritt ${spotlightProgress.completedSteps} von ${spotlightProgress.totalSteps}`
													: spotlightProgress.percentComplete > 0
														? `${formatPercent(spotlightProgress.percentComplete, locale)} bearbeitet`
														: "Noch nicht gestartet"}
												{spotlightProgress.currentNodeTitle
													? ` · ${spotlightProgress.currentNodeTitle}`
													: ""}
											</span>
											<div className="flex items-center gap-3">
												<span>{DIFFICULTY_LABEL[spotlightDifficulty]}</span>
												<span className="inline-flex items-center gap-1">
													<Clock className="size-3.5" />
													{formatMinutes(spotlightTopic.estimatedMinutes, locale)}
												</span>
											</div>
										</div>
										<div className="h-2 w-full overflow-hidden rounded-full bg-accent">
											<div
												className="h-full rounded-full transition-all duration-300"
												style={{
													width: `${spotlightProgress.percentComplete}%`,
													backgroundColor: spotlightSubject
														? subjectColor(spotlightSubject.hue)
														: "var(--foreground)",
												}}
											/>
										</div>
									</div>
								</div>

								<div className="flex flex-wrap items-center gap-2.5 shrink-0">
									<button
										type="button"
										data-testid="student-next-step-cta"
										disabled={launchingKey !== null}
										onClick={() => void handleLaunch(spotlightTopic.id, "teach")}
										className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-ui font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
									>
										{launchingKey === `${spotlightTopic.id}:teach` ? (
											<>
												<Loader2 className="size-4 animate-spin" />
												<span>Wird geöffnet…</span>
											</>
										) : (
											<>
												<span>
													{spotlightCompleted
														? "Nochmals ansehen →"
														: spotlightStarted
															? "Weiterlernen →"
															: "Jetzt starten →"}
												</span>
											</>
										)}
									</button>

									{spotlightTopic.teacherGuidance.allowPracticeMode ? (
										<button
											type="button"
											disabled={launchingKey !== null}
											onClick={() =>
												void handleLaunch(spotlightTopic.id, "practice")
											}
											className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-ui text-foreground transition-colors hover:bg-accent disabled:opacity-50"
										>
											{launchingKey === `${spotlightTopic.id}:practice` ? (
												<>
													<Loader2 className="size-4 animate-spin" />
													<span>Öffnet…</span>
												</>
											) : (
												<>
													<Dumbbell className="size-4 text-muted-foreground" />
													<span>Gezielt üben</span>
												</>
											)}
										</button>
									) : null}
								</div>
							</div>
						</section>
					) : null}

					{/* Warm Teacher Tip / Encouragement Banner */}
					{teacherHints.length > 0 ? (
						<section className="rounded-xl border border-border bg-card/80 px-5 py-4">
							<div className="flex items-start gap-3.5">
								<div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/12 text-amber-600 dark:text-amber-400">
									<Sparkles className="size-4" />
								</div>
								<div className="min-w-0 flex-1 space-y-2.5">
									<div className="flex flex-wrap items-center justify-between gap-2">
										<h3 className="text-xs font-ui uppercase tracking-wider text-foreground">
											Hinweis deiner Lehrkraft
											{activeClass?.teacherName
												? ` · ${activeClass.teacherName}`
												: ""}
										</h3>
									</div>
									<div className="space-y-2">
										{teacherHints.map((hint) => (
											<div
												key={hint.id}
												className="rounded-lg border border-border/70 bg-background/60 px-3.5 py-2.5"
											>
												<div className="flex flex-wrap items-center justify-between gap-2 text-xs font-ui text-muted-foreground">
													<span className="inline-flex items-center gap-1.5 text-foreground">
														<span
															className="size-2 rounded-full"
															style={{
																backgroundColor: subjectColor(hint.subjectHue),
															}}
														/>
														<span>{hint.topicTitle}</span>
													</span>
													{hint.createdAt ? (
														<span>{formatRelativeTime(hint.createdAt, locale)}</span>
													) : null}
												</div>
												<p className="mt-1 font-prose text-base text-foreground/90">
													{hint.message}
												</p>
											</div>
										))}
									</div>
								</div>
							</div>
						</section>
					) : null}

					{/* Subject Filter Pills + Visual Learning Path */}
					<section className="space-y-5">
						<div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
							<div className="space-y-1">
								<h2 className="font-title text-2xl tracking-tight text-foreground">
									Dein Lernpfad
								</h2>
								<p className="font-prose text-sm text-muted-foreground">
									Alle freigeschalteten Themen deiner Klasse — Schritt für Schritt
									geordnet.
								</p>
							</div>
						</div>

						{/* Horizontal Subject Filter Bar */}
						<div
							role="tablist"
							aria-label="Fächer filtern"
							className="flex flex-wrap items-center gap-2"
						>
							<button
								type="button"
								role="tab"
								aria-selected={activeSubjectFilter === "all"}
								onClick={() => setSelectedSubjectId("all")}
								className={cn(
									"inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-ui transition-colors",
									activeSubjectFilter === "all"
										? "border-foreground/40 bg-accent text-foreground font-medium"
										: "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
								)}
							>
								<span>Alle Fächer</span>
								<span className="text-muted-foreground">
									{completedTopicsCount}/{totalTopicsCount}
								</span>
							</button>

							{classSubjects.map((subject) => {
								const subjectTopics = classTopics.filter(
									(t) => t.subjectId === subject.id,
								);
								const doneCount = subjectTopics.filter(
									(t) => progressByTopic[t.id]?.status === "completed",
								).length;
								const selected = activeSubjectFilter === subject.id;
								return (
									<button
										key={subject.id}
										type="button"
										role="tab"
										aria-selected={selected}
										onClick={() => setSelectedSubjectId(subject.id)}
										className={cn(
											"inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-ui transition-colors",
											selected
												? "border-foreground/40 bg-accent text-foreground font-medium"
												: "border-border bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
										)}
									>
										<span
											className="size-2 rounded-full"
											style={{ backgroundColor: subjectColor(subject.hue) }}
										/>
										<span>{subject.name}</span>
										<span className="text-muted-foreground">
											{doneCount}/{subjectTopics.length}
										</span>
									</button>
								);
							})}
						</div>

						{/* Grouped Learning Paths */}
						{groupedSubjects.length === 0 ? (
							<div className="rounded-xl border border-border bg-card p-8 text-center space-y-2">
								<BookOpen className="mx-auto size-7 text-muted-foreground" />
								<p className="font-title text-xl text-foreground">
									Noch keine Themen im Lernplan
								</p>
								<p className="font-prose text-base text-muted-foreground">
									Sobald deine Lehrkraft Themen freigibt, erscheinen sie hier in
									deinem Lernpfad.
								</p>
							</div>
						) : (
							<div className="space-y-8">
								{groupedSubjects.map(({ subject, topics, completedCount }) => (
									<div key={subject.id} className="space-y-4">
										{/* Subject Header */}
										<div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/70 pb-2.5">
											<div className="flex items-center gap-2.5">
												<span
													className="size-2.5 rounded-full"
													style={{ backgroundColor: subjectColor(subject.hue) }}
												/>
												<h3 className="font-title text-xl tracking-tight text-foreground">
													{subject.name}
												</h3>
												{subject.description ? (
													<span className="hidden font-prose text-sm text-muted-foreground md:inline">
														— {subject.description}
													</span>
												) : null}
											</div>
											<span className="text-xs font-ui text-muted-foreground">
												{completedCount} von {topics.length} abgeschlossen
											</span>
										</div>

										{/* Step-by-step connected topic cards */}
										<ol className="relative space-y-3.5">
											{topics.map((topic, index) => {
												const progress =
													progressByTopic[topic.id] ??
													fallbackTopicProgress(activeStudent, topic);
												const statusMeta = STATUS_META[progress.status];
												const isLocked = progress.status === "locked";
												const isStarted =
													progress.status === "in_progress" ||
													progress.status === "struggling" ||
													Boolean(progress.chatId);
												const isCompleted = progress.status === "completed";
												const difficulty =
													activeStudent.topicOverrides[topic.id]
														?.difficultyOverride ?? topic.difficulty;
												const prereqTitles = topic.prerequisites
													.map((id) => topicsById.get(id)?.title)
													.filter((title): title is string => Boolean(title));
												const isLast = index === topics.length - 1;
												const teachKey = `${topic.id}:teach`;
												const practiceKey = `${topic.id}:practice`;
												const keyConcepts = topic.teacherGuidance.keyConcepts;
												const conceptsOpen = Boolean(expandedConcepts[topic.id]);

												return (
													<li
														key={topic.id}
														className="relative flex items-stretch gap-4"
													>
														{/* Left Learning Path Step Rail */}
														<div className="relative flex w-7 shrink-0 flex-col items-center pt-5">
															<div
																className={cn(
																	"z-10 flex size-7 items-center justify-center rounded-full border text-xs font-ui font-medium",
																	statusMeta.dotClass,
																)}
															>
																{isCompleted ? (
																	<Check className="size-3.5" />
																) : isLocked ? (
																	<Lock className="size-3" />
																) : (
																	<span>{index + 1}</span>
																)}
															</div>
															{!isLast ? (
																<div
																	aria-hidden="true"
																	className="mt-1 w-px flex-1 bg-border"
																/>
															) : null}
														</div>

														{/* Topic Card */}
														<article
															data-testid={`student-topic-card-${topic.id}`}
															className={cn(
																"flex-1 rounded-xl border border-border bg-card p-5 transition-colors",
																isLocked
																	? "opacity-70"
																	: "hover:border-foreground/25",
															)}
														>
															<div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
																<div className="min-w-0 flex-1 space-y-2.5">
																	{/* Chips row */}
																	<div className="flex flex-wrap items-center gap-2 text-xs font-ui">
																		<span
																			className={cn(
																				"inline-flex items-center rounded-full border px-2.5 py-0.5",
																				statusMeta.badgeClass,
																			)}
																		>
																			{statusMeta.label}
																		</span>
																		<span className="rounded-full border border-border bg-background px-2.5 py-0.5 text-muted-foreground">
																			{DIFFICULTY_LABEL[difficulty]}
																		</span>
																		<span className="inline-flex items-center gap-1 text-muted-foreground">
																			<Clock className="size-3.5" />
																			{formatMinutes(topic.estimatedMinutes, locale)}
																		</span>
																	</div>

																	{/* Title & description */}
																	<div className="space-y-1">
																		<h4 className="font-title text-xl tracking-tight text-foreground">
																			{topic.title}
																		</h4>
																		{topic.description ? (
																			<p className="font-prose text-base text-muted-foreground">
																				{topic.description}
																			</p>
																		) : null}
																	</div>

																	{/* Locked prerequisite OR progress bar */}
																	{isLocked ? (
																		<p className="flex items-center gap-1.5 text-xs font-ui text-muted-foreground">
																			<Lock className="size-3.5 shrink-0" />
																			<span>
																				{prereqTitles.length > 0
																					? `Voraussetzung: ${prereqTitles.join(", ")}`
																					: "Wird von deiner Lehrkraft freigeschaltet"}
																			</span>
																		</p>
																	) : (
																		<div className="max-w-md space-y-1.5 pt-0.5">
																			<div className="flex items-center justify-between text-xs font-ui text-muted-foreground">
																				<span>
																					{progress.totalSteps > 0
																						? `Schritt ${progress.completedSteps} von ${progress.totalSteps}`
																						: progress.percentComplete > 0
																							? `${formatPercent(progress.percentComplete, locale)} bearbeitet`
																							: "Noch nicht gestartet"}
																				</span>
																				<span>
																					{formatPercent(
																						progress.percentComplete,
																						locale,
																					)}
																				</span>
																			</div>
																			<div className="h-1.5 w-full overflow-hidden rounded-full bg-accent">
																				<div
																					className="h-full rounded-full transition-all duration-300"
																					style={{
																						width: `${progress.percentComplete}%`,
																						backgroundColor: isCompleted
																							? "var(--lh-success)"
																							: subjectColor(subject.hue),
																					}}
																				/>
																			</div>
																		</div>
																	)}

																	{/* Quiet topic metadata: Kernbegriffe preview & Knowledge Graph link */}
																	<div className="space-y-2 pt-1">
																		<div className="flex flex-wrap items-center gap-2">
																			{keyConcepts.length > 0 ? (
																				<button
																					type="button"
																					aria-expanded={conceptsOpen}
																					onClick={() =>
																						setExpandedConcepts((prev) => ({
																							...prev,
																							[topic.id]: !prev[topic.id],
																						}))
																					}
																					className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-background/70 px-2.5 py-0.5 text-[11px] font-ui text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
																				>
																					<span>Kernbegriffe ansehen</span>
																					<ChevronDown
																						className={cn(
																							"size-3 transition-transform",
																							conceptsOpen && "rotate-180",
																						)}
																					/>
																				</button>
																			) : null}

																			<Link
																				href={`/wissensgraph?fach=${encodeURIComponent(topic.subjectId)}`}
																				className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-ui text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
																			>
																				<Network className="size-3" />
																				<span>Im Wissensgraph</span>
																			</Link>
																		</div>

																		{conceptsOpen && keyConcepts.length > 0 ? (
																			<div className="flex flex-wrap gap-1.5">
																				{keyConcepts.map((concept) => (
																					<span
																						key={concept}
																						className="inline-flex items-center rounded-md border border-border/70 bg-background px-2 py-0.5 text-xs font-ui text-foreground/85"
																					>
																						{concept}
																					</span>
																				))}
																			</div>
																		) : null}
																	</div>
																</div>

																{/* Actions */}
																{!isLocked ? (
																	<div className="flex flex-wrap items-center gap-2 shrink-0">
																		<button
																			type="button"
																			data-testid={`student-start-topic-${topic.id}`}
																			disabled={launchingKey !== null}
																			onClick={() =>
																				void handleLaunch(topic.id, "teach")
																			}
																			className={cn(
																				"inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-ui font-medium transition-colors disabled:opacity-50",
																				isStarted ||
																					progress.status === "recommended"
																					? "bg-primary text-primary-foreground hover:opacity-90"
																					: "border border-border bg-background text-foreground hover:bg-accent",
																			)}
																		>
																			{launchingKey === teachKey ? (
																				<>
																					<Loader2 className="size-3.5 animate-spin" />
																					<span>Öffnet…</span>
																				</>
																			) : (
																				<>
																					<Play className="size-3.5" />
																					<span>
																						{isCompleted
																							? "Ansehen"
																							: isStarted
																								? "Weiterlernen"
																								: "Thema starten"}
																					</span>
																				</>
																			)}
																		</button>

																		{topic.teacherGuidance.allowPracticeMode ? (
																			<button
																				type="button"
																				data-testid={`student-practice-topic-${topic.id}`}
																				disabled={launchingKey !== null}
																				onClick={() =>
																					void handleLaunch(
																						topic.id,
																						"practice",
																					)
																				}
																				className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3.5 py-2 text-xs font-ui text-foreground transition-colors hover:bg-accent disabled:opacity-50"
																			>
																				{launchingKey === practiceKey ? (
																					<>
																						<Loader2 className="size-3.5 animate-spin" />
																						<span>Öffnet…</span>
																					</>
																				) : (
																					<>
																						<Dumbbell className="size-3.5 text-muted-foreground" />
																						<span>Üben</span>
																					</>
																				)}
																			</button>
																		) : null}
																	</div>
																) : null}
															</div>
														</article>
													</li>
												);
											})}
										</ol>
									</div>
								))}
							</div>
						)}
					</section>

					{/* Knowledge Graph Invitation Footer Card */}
					<KnowledgeGraphInvitation subjects={classSubjects} />
				</div>
			</main>
		</div>
	);
}

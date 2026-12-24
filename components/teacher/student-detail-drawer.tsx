"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
	AlertTriangle,
	ArrowRight,
	Check,
	CheckCircle2,
	Circle,
	Clock,
	Flame,
	Lock,
	MessageSquare,
	Network,
	Send,
	Sparkles,
	Target,
	Unlock,
	X,
} from "lucide-react";
import { useI18n } from "@/components/i18n";
import type { SchoolContextValue } from "@/components/school-context";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
	deriveMasteredGoalIds,
	deriveTopicGoals,
	isTopicAssignedToStudent,
	resolveRequiredGoalsToPass,
	type ClassOverview,
	type SchoolState,
	type SchoolStudent,
	type StudentTopicProgressStatus,
	type TopicDifficulty,
} from "@/src/core";

export interface StudentDetailDrawerProps {
	student: SchoolStudent | null;
	state: SchoolState;
	overview: ClassOverview | null;
	onClose: () => void;
	onUpdateStudent: SchoolContextValue["updateStudent"];
	onSendImpulse: SchoolContextValue["sendImpulse"];
}

const STATUS_BADGE: Record<StudentTopicProgressStatus, { label: string; className: string }> = {
	completed: {
		label: "Abgeschlossen",
		className: "border-[#52b89a]/45 bg-[#ecf7f4] text-[#1c6b53]",
	},
	in_progress: {
		label: "In Arbeit",
		className: "border-[#3cb7ba]/45 bg-[#ecffff] text-[#1f5c5f]",
	},
	struggling: {
		label: "Hilfe nötig",
		className: "border-[#e4706e]/45 bg-[#fff3f3] text-[#a62d2b]",
	},
	recommended: {
		label: "Empfohlen",
		className: "border-[#ed9a62]/45 bg-[#fff1e8] text-[#9a4d17]",
	},
	available: {
		label: "Bereit",
		className: "border-border bg-card text-foreground",
	},
	locked: {
		label: "Gesperrt",
		className: "border-border bg-card/60 text-muted-foreground",
	},
};

function deriveLoginHint(name: string): string {
	const first = name
		.trim()
		.split(/\s+/)[0]
		?.toLowerCase()
		.replace(/ä/g, "ae")
		.replace(/ö/g, "oe")
		.replace(/ü/g, "ue")
		.replace(/ß/g, "ss")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]/g, "");
	return first || "schueler";
}

export function StudentDetailDrawer({
	student,
	state,
	overview,
	onClose,
	onUpdateStudent,
	onSendImpulse,
}: StudentDetailDrawerProps) {
	const { formatTimeAgo } = useI18n();
	const [noteDraft, setNoteDraft] = useState("");
	const [savingNote, setSavingNote] = useState(false);
	const [noteSaved, setNoteSaved] = useState(false);

	const classTopics = useMemo(() => {
		const cid = student?.classId;
		return state.topics
			.filter((t) => !cid || t.classId === cid)
			.sort((a, b) => a.order - b.order);
	}, [state.topics, student?.classId]);

	const [impulseTopicId, setImpulseTopicId] = useState<string>(
		() => classTopics[0]?.id ?? "",
	);
	const [impulseMessage, setImpulseMessage] = useState("");
	const [sendingImpulse, setSendingImpulse] = useState(false);
	const [impulseSent, setImpulseSent] = useState(false);
	const [updatingKey, setUpdatingKey] = useState<string | null>(null);

	useEffect(() => {
		if (!student) return;
		setNoteDraft(student.teacherNote ?? "");
		setNoteSaved(false);
		setImpulseSent(false);
		setImpulseTopicId(classTopics[0]?.id ?? "");
	}, [student, classTopics]);

	useEffect(() => {
		if (!student) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [student, onClose]);

	const subjectById = useMemo(
		() => new Map(state.subjects.map((s) => [s.id, s])),
		[state.subjects],
	);
	const topicById = useMemo(
		() => new Map(state.topics.map((t) => [t.id, t])),
		[state.topics],
	);

	if (!student) return null;

	const schoolClass = state.classes.find((c) => c.id === student.classId);
	const summary = overview?.students.find((s) => s.studentId === student.id);
	const topicMatrix = overview?.matrix[student.id] ?? {};

	// Compute per-topic goal mastery cleanly
	const topicGoalStates = classTopics.map((topic) => {
		const cell = topicMatrix[topic.id];
		const goals = deriveTopicGoals(topic);
		const required = resolveRequiredGoalsToPass(topic, goals);
		const override = student.topicOverrides[topic.id];
		const masteredGoalIds = cell
			? deriveMasteredGoalIds({ topic, goals, progress: cell, override })
			: (override?.completedGoalIds ?? []).filter((id) => goals.some((g) => g.id === id));
		const manualGoalIds = new Set(override?.completedGoalIds ?? []);
		return {
			topic,
			cell,
			goals,
			required,
			masteredGoalIds,
			masteredSet: new Set(masteredGoalIds),
			manualGoalIds,
			passed: masteredGoalIds.length >= required,
		};
	});

	const goalStateByTopicId = new Map(topicGoalStates.map((entry) => [entry.topic.id, entry]));
	const assignedGoalStates = topicGoalStates.filter((e) =>
		isTopicAssignedToStudent(student, e.topic.id),
	);
	const summaryGoalStates = assignedGoalStates.length > 0 ? assignedGoalStates : topicGoalStates;
	const totalGoals = summaryGoalStates.reduce((sum, e) => sum + e.goals.length, 0);
	const totalMasteredGoals = summaryGoalStates.reduce((sum, e) => sum + e.masteredGoalIds.length, 0);

	// Collect EVERY individual learning thread for this student (deduplicated by chatId)
	const openAlertCountByChat = new Map<string, number>();
	for (const alert of state.alerts) {
		if (alert.studentId === student.id && alert.status === "open") {
			openAlertCountByChat.set(
				alert.chatId,
				(openAlertCountByChat.get(alert.chatId) ?? 0) + 1,
			);
		}
	}

	const threadMap = new Map<
		string,
		{
			chatId: string;
			topicId: string;
			subjectId: string;
			mode: "teach" | "practice";
			startedAt: string | null;
			percentComplete: number;
			activeMinutes: number;
			status: StudentTopicProgressStatus;
			masteredCount: number;
			totalGoalsCount: number;
			openAlerts: number;
		}
	>();

	for (const link of Object.values(state.sessionLinks)) {
		if (link.studentId !== student.id) continue;
		const cell = topicMatrix[link.topicId];
		const gState = goalStateByTopicId.get(link.topicId);
		const topic = topicById.get(link.topicId);
		const fallbackGoals = topic ? deriveTopicGoals(topic) : [];
		threadMap.set(link.chatId, {
			chatId: link.chatId,
			topicId: link.topicId,
			subjectId: link.subjectId || topic?.subjectId || "",
			mode: link.mode,
			startedAt: link.startedAt,
			percentComplete: cell?.percentComplete ?? 0,
			activeMinutes: cell?.activeMinutes ?? 0,
			status: cell?.status ?? "in_progress",
			masteredCount: gState?.masteredGoalIds.length ?? 0,
			totalGoalsCount: gState?.goals.length ?? fallbackGoals.length,
			openAlerts: openAlertCountByChat.get(link.chatId) ?? 0,
		});
	}

	for (const [topicId, cell] of Object.entries(topicMatrix)) {
		if (!cell.chatId || threadMap.has(cell.chatId)) continue;
		const gState = goalStateByTopicId.get(topicId);
		const topic = topicById.get(topicId);
		threadMap.set(cell.chatId, {
			chatId: cell.chatId,
			topicId,
			subjectId: topic?.subjectId ?? "",
			mode: "teach",
			startedAt: cell.lastActivityAt,
			percentComplete: cell.percentComplete,
			activeMinutes: cell.activeMinutes,
			status: cell.status,
			masteredCount: gState?.masteredGoalIds.length ?? 0,
			totalGoalsCount: gState?.goals.length ?? 0,
			openAlerts: openAlertCountByChat.get(cell.chatId) ?? cell.openAlertCount,
		});
	}

	const studentThreads = [...threadMap.values()].sort((a, b) => {
		if (b.openAlerts !== a.openAlerts) return b.openAlerts - a.openAlerts;
		return (b.startedAt ?? "").localeCompare(a.startedAt ?? "");
	});

	const sortedImpulses = [...student.impulses].sort((a, b) =>
		b.createdAt.localeCompare(a.createdAt),
	);

	const handleSaveNote = async () => {
		setSavingNote(true);
		setNoteSaved(false);
		try {
			await onUpdateStudent(student.id, { teacherNote: noteDraft });
			setNoteSaved(true);
			window.setTimeout(() => setNoteSaved(false), 2500);
		} finally {
			setSavingNote(false);
		}
	};

	const handleSendImpulse = async (event: React.FormEvent) => {
		event.preventDefault();
		const targetTopic = impulseTopicId || classTopics[0]?.id;
		const trimmed = impulseMessage.trim();
		if (!targetTopic || !trimmed) return;
		setSendingImpulse(true);
		setImpulseSent(false);
		try {
			await onSendImpulse(student.id, targetTopic, trimmed);
			setImpulseMessage("");
			setImpulseSent(true);
			window.setTimeout(() => setImpulseSent(false), 3000);
		} finally {
			setSendingImpulse(false);
		}
	};

	const handleToggleGoal = async (topicId: string, goalId: string, currentlyChecked: boolean) => {
		const key = `${topicId}:${goalId}`;
		setUpdatingKey(key);
		try {
			const existing = student.topicOverrides[topicId] ?? {};
			const current = new Set(existing.completedGoalIds ?? []);
			if (currentlyChecked) {
				current.delete(goalId);
			} else {
				current.add(goalId);
			}
			await onUpdateStudent(student.id, {
				topicOverrides: {
					[topicId]: {
						...existing,
						completedGoalIds: [...current],
					},
				},
			});
		} finally {
			setUpdatingKey(null);
		}
	};

	const handleToggleUnlock = async (topicId: string, currentlyUnlocked: boolean) => {
		setUpdatingKey(`unlock:${topicId}`);
		try {
			const existing = student.topicOverrides[topicId] ?? {};
			await onUpdateStudent(student.id, {
				topicOverrides: {
					[topicId]: {
						...existing,
						unlocked: !currentlyUnlocked,
					},
				},
			});
		} finally {
			setUpdatingKey(null);
		}
	};

	const handleDifficultyOverride = async (topicId: string, rawValue: string) => {
		setUpdatingKey(`diff:${topicId}`);
		try {
			const existing = student.topicOverrides[topicId] ?? {};
			const nextOverride = { ...existing };
			if (rawValue === "default") {
				nextOverride.difficultyOverride = undefined;
			} else {
				nextOverride.difficultyOverride = rawValue as TopicDifficulty;
			}
			await onUpdateStudent(student.id, {
				topicOverrides: {
					[topicId]: nextOverride,
				},
			});
		} finally {
			setUpdatingKey(null);
		}
	};

	const handleToggleAssignedTopic = async (topicId: string) => {
		if (!student) return;
		const allClassTopicIds = classTopics.map((t) => t.id);
		const currentSet = new Set(student.assignedTopicIds ?? allClassTopicIds);
		if (currentSet.has(topicId)) {
			currentSet.delete(topicId);
		} else {
			currentSet.add(topicId);
		}
		setUpdatingKey(`assign:${topicId}`);
		try {
			await onUpdateStudent(student.id, {
				assignedTopicIds: Array.from(currentSet),
			});
		} finally {
			setUpdatingKey(null);
		}
	};

	const assignedCount = student
		? classTopics.filter((t) => isTopicAssignedToStudent(student, t.id)).length
		: 0;

	return (
		<div
			className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]"
			role="dialog"
			aria-modal="true"
			aria-label={`Lernprofil ${student.name}`}
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<div className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-background shadow-2xl">
				{/* Header */}
				<div className="flex items-start justify-between gap-4 border-b border-border bg-card px-6 py-5">
					<div className="flex min-w-0 items-center gap-3.5">
						<div
							className="flex size-12 shrink-0 items-center justify-center rounded-full font-ui text-base font-bold text-white"
							style={{ backgroundColor: `hsl(${student.avatarHue} 55% 42%)` }}
						>
							{student.initials}
						</div>
						<div className="min-w-0">
							<h2 className="truncate font-title text-2xl font-bold tracking-tight text-foreground">
								{student.name}
							</h2>
							<div className="mt-0.5 flex flex-wrap items-center gap-2 font-ui text-xs text-muted-foreground">
								{schoolClass ? <span className="font-medium text-foreground/80">{schoolClass.name}</span> : null}
								<span>·</span>
								<span>Login: {deriveLoginHint(student.name)} / 1234</span>
								<span>·</span>
								<span className="inline-flex items-center gap-1 text-[#9a4d17]">
									<Flame className="size-3.5 text-[#ed9a62]" />
									{student.streakDays}d
								</span>
								<span>·</span>
								<span className="inline-flex items-center gap-1">
									<Clock className="size-3.5" />
									{summary?.activeMinutes ?? 0} / {student.weeklyGoalMinutes} Min.
								</span>
							</div>
						</div>
					</div>

					<div className="flex shrink-0 items-center gap-2">
						<Link
							href={`/wissensgraph?studentId=${encodeURIComponent(student.id)}`}
							data-testid="drawer-student-graph-link"
							className="inline-flex items-center gap-1.5 rounded-full border border-[#3cb7ba]/50 bg-[#ecffff] px-3.5 py-2 text-xs font-semibold text-[#1f5c5f] transition-colors hover:bg-[#d8f7f7]"
						>
							<Network className="size-3.5" />
							<span>Wissensgraph</span>
						</Link>
						<button
							type="button"
							onClick={onClose}
							aria-label="Schließen"
							className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
						>
							<X className="size-4" />
						</button>
					</div>
				</div>

				{/* Scrollable content */}
				<div className="flex-1 space-y-6 overflow-y-auto p-6">
					{/* 3 calm summary numbers */}
					<div className="grid grid-cols-3 gap-3 rounded-3xl bg-card p-4">
						<div className="rounded-2xl border border-border bg-background p-3.5">
							<p className="font-ui text-[11px] text-muted-foreground">Fortschritt</p>
							<p className="mt-1 font-title text-2xl font-bold text-foreground">
								{summary?.averageProgressPercent ?? 0} %
							</p>
							<div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-card">
								<div
									className="h-full rounded-full bg-[#52b89a]"
									style={{
										width: `${Math.min(100, summary?.averageProgressPercent ?? 0)}%`,
									}}
								/>
							</div>
						</div>

						<div className="rounded-2xl border border-border bg-background p-3.5">
							<p className="font-ui text-[11px] text-muted-foreground">Lernziele</p>
							<p className="mt-1 font-title text-2xl font-bold text-foreground">
								{totalMasteredGoals} / {totalGoals}
							</p>
							<p className="mt-1 font-ui text-[11px] text-[#1c6b53]">
								{topicGoalStates.filter((t) => t.passed).length} Themen bestanden
							</p>
						</div>

						<div className="rounded-2xl border border-border bg-background p-3.5">
							<p className="font-ui text-[11px] text-muted-foreground">Hinweise</p>
							<p
								className={`mt-1 font-title text-2xl font-bold ${
									(summary?.openAlertCount ?? 0) > 0
										? "text-[#a62d2b]"
										: "text-[#1c6b53]"
								}`}
							>
								{summary?.openAlertCount ?? 0}
							</p>
							<p className="mt-1 font-ui text-[11px] text-muted-foreground">
								{studentThreads.length}{" "}
								{studentThreads.length === 1 ? "Lern-Thread" : "Lern-Threads"}
							</p>
						</div>
					</div>

					{/* Zugewiesene Themen aus dem Lehrplan */}
					{classTopics.length > 0 ? (
						<section
							data-testid="drawer-topic-assignments"
							className="space-y-3 rounded-3xl bg-card p-5"
						>
							<div className="flex items-center justify-between gap-2">
								<div>
									<h3 className="font-title text-lg font-bold text-foreground">
										Zugewiesene Themen aus dem Lehrplan
									</h3>
									<p className="text-xs text-muted-foreground">
										Wähle gezielt aus, welche Lehrplan-Themen {student.name} bearbeitet ({assignedCount} von {classTopics.length} aktiv).
									</p>
								</div>
								<span className="shrink-0 rounded-full bg-[#ecffff] px-2.5 py-0.5 text-xs font-semibold text-[#1f5c5f]">
									{assignedCount}/{classTopics.length}
								</span>
							</div>

							<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
								{classTopics.map((topic) => {
									const assigned = isTopicAssignedToStudent(student, topic.id);
									const subject = subjectById.get(topic.subjectId);
									const progress = overview?.matrix[student.id]?.[topic.id];
									const pct = progress?.percentComplete ?? 0;
									return (
										<label
											key={topic.id}
											className={`flex cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-xs transition-colors ${
												assigned
													? "border-[#3cb7ba]/55 bg-background shadow-xs"
													: "border-border/70 bg-background/50 text-muted-foreground"
											}`}
										>
											<span className="flex min-w-0 items-center gap-2">
												<input
													type="checkbox"
													checked={assigned}
													disabled={updatingKey === `assign:${topic.id}`}
													onChange={() => void handleToggleAssignedTopic(topic.id)}
													className="size-4 shrink-0 rounded accent-[#297679]"
												/>
												<span className="min-w-0">
													<span className="block truncate font-semibold text-foreground">
														{topic.title}
													</span>
													<span className="block truncate text-[11px] text-muted-foreground">
														{subject?.shortCode ?? ""} · {pct}%
													</span>
												</span>
											</span>
										</label>
									);
								})}
							</div>
						</section>
					) : null}

					{/* Prominent: Individuelle Lern-Threads */}
					<section className="space-y-3 rounded-3xl bg-card p-5">
						<div className="flex items-center justify-between gap-2">
							<h3 className="flex items-center gap-2 font-title text-lg font-bold text-foreground">
								<MessageSquare className="size-4 text-[#297679]" />
								Individuelle Lern-Threads
							</h3>
							<span className="rounded-full bg-background px-2.5 py-0.5 font-ui text-xs font-medium text-muted-foreground">
								{studentThreads.length}
							</span>
						</div>

						{studentThreads.length === 0 ? (
							<div className="rounded-2xl border border-dashed border-border bg-background/70 px-4 py-6 text-center">
								<p className="font-prose text-sm text-muted-foreground">
									{student.name} hat noch keine Lernsitzung gestartet.
								</p>
							</div>
						) : (
							<div className="space-y-2.5">
								{studentThreads.map((thread) => {
									const topic = topicById.get(thread.topicId);
									const subject = subjectById.get(thread.subjectId);
									return (
										<div
											key={thread.chatId}
											className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-background p-4 shadow-xs"
										>
											<div className="min-w-0 flex-1 space-y-1.5">
												<div className="flex flex-wrap items-center gap-2">
													<span
														className="size-2.5 shrink-0 rounded-full"
														style={{
															backgroundColor: `hsl(${subject?.hue ?? 200} 58% 46%)`,
														}}
													/>
													<span className="truncate font-prose text-sm font-semibold text-foreground">
														{topic?.title ?? thread.topicId}
													</span>
													<span className="rounded-full bg-card px-2 py-0.5 font-ui text-[10px] text-muted-foreground">
														{thread.mode === "practice" ? "Übung" : "Lektion"}
													</span>
													{thread.openAlerts > 0 ? (
														<span className="inline-flex items-center gap-1 rounded-full border border-[#e4706e]/40 bg-[#fff3f3] px-2 py-0.5 font-ui text-[10px] font-semibold text-[#a62d2b]">
															<AlertTriangle className="size-2.5" />
															{thread.openAlerts}
														</span>
													) : null}
												</div>

												<div className="flex flex-wrap items-center gap-3 pl-4.5 font-ui text-xs text-muted-foreground">
													<span className="font-medium text-foreground">
														{thread.percentComplete} %
													</span>
													<span>·</span>
													<span className="inline-flex items-center gap-1 text-[#1c6b53]">
														<Target className="size-3" />
														{thread.masteredCount}/{thread.totalGoalsCount} Ziele
													</span>
													{thread.activeMinutes > 0 ? (
														<>
															<span>·</span>
															<span>{thread.activeMinutes} Min.</span>
														</>
													) : null}
												</div>
											</div>

											<Link
												href={`/chat/${thread.chatId}`}
												className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#297679] px-4 py-2 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f]"
											>
												<span>Thread öffnen</span>
												<ArrowRight className="size-3.5" />
											</Link>
										</div>
									);
								})}
							</div>
						)}
					</section>

					{/* Lernziele (Abhaken / Sign-Off) & Differenzierung */}
					<section className="space-y-3">
						<div>
							<h3 className="font-title text-lg font-bold text-foreground">
								Lernziele & Individuelle Steuerung
							</h3>
							<p className="font-prose text-xs text-muted-foreground">
								Hake einzelne Lernziele direkt als erreicht ab, schalte gesperrte Themen frei oder passe das Niveau an.
							</p>
						</div>

						{topicGoalStates.length === 0 ? (
							<div className="rounded-2xl border border-dashed border-border bg-card/50 px-4 py-6 text-center font-prose text-sm text-muted-foreground">
								In dieser Klasse sind noch keine Lehrplan-Themen hinterlegt.
							</div>
						) : (
							<div className="space-y-3">
								{topicGoalStates.map(
									({
										topic,
										cell,
										goals,
										required,
										masteredGoalIds,
										masteredSet,
										manualGoalIds,
									}) => {
										const subject = subjectById.get(topic.subjectId);
										const status: StudentTopicProgressStatus =
											cell?.status ?? topic.releaseStatus;
										const badge = STATUS_BADGE[status];
										const override = student.topicOverrides[topic.id];
										const isUnlockedOverride = override?.unlocked === true;
										const difficultyValue = override?.difficultyOverride ?? "default";

										return (
											<div
												key={topic.id}
												className="space-y-3 rounded-2xl border border-border bg-background p-4 shadow-xs"
											>
												<div className="flex flex-wrap items-start justify-between gap-2">
													<div className="min-w-0">
														<div className="flex items-center gap-2">
															<span
																className="size-2.5 shrink-0 rounded-full"
																style={{
																	backgroundColor: `hsl(${subject?.hue ?? 200} 58% 46%)`,
																}}
															/>
															<span className="font-prose text-sm font-semibold text-foreground">
																{topic.title}
															</span>
														</div>
														<p className="mt-0.5 pl-4.5 font-ui text-xs text-muted-foreground">
															{masteredGoalIds.length}/{goals.length} Ziele ({required} benötigt)
															{" · "}
															{cell?.percentComplete ?? 0} %
														</p>
													</div>

													<span
														className={`rounded-full border px-2.5 py-0.5 font-ui text-[11px] font-medium ${badge.className}`}
													>
														{badge.label}
													</span>
												</div>

												{/* Interactive goal checkboxes (teacher sign-off) */}
												{goals.length > 0 ? (
													<div className="space-y-1.5 rounded-xl bg-card/80 p-2.5">
														{goals.map((goal) => {
															const isManual = manualGoalIds.has(goal.id);
															const isMastered = masteredSet.has(goal.id);
															const busy = updatingKey === `${topic.id}:${goal.id}`;

															return (
																<button
																	key={goal.id}
																	type="button"
																	disabled={busy}
																	onClick={() =>
																		handleToggleGoal(topic.id, goal.id, isManual)
																	}
																	className="flex w-full items-start gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-background disabled:opacity-60"
																>
																	{isMastered ? (
																		<CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#52b89a]" />
																	) : (
																		<Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" />
																	)}
																	<div className="min-w-0 flex-1">
																		<p
																			className={`font-prose text-xs leading-snug ${
																				isMastered
																					? "font-medium text-foreground"
																					: "text-muted-foreground"
																			}`}
																		>
																			{goal.title}
																		</p>
																	</div>
																	{isManual ? (
																		<span className="shrink-0 rounded-full bg-[#ecf7f4] px-2 py-0.5 font-ui text-[10px] font-medium text-[#1c6b53]">
																			Bestätigt
																		</span>
																	) : null}
																</button>
															);
														})}
													</div>
												) : null}

												{/* Differentiation controls + direct thread link */}
												<div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
													<div className="flex flex-wrap items-center gap-2">
														<button
															type="button"
															disabled={updatingKey === `unlock:${topic.id}`}
															onClick={() =>
																handleToggleUnlock(topic.id, isUnlockedOverride)
															}
															className={[
																"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-ui text-xs transition-colors",
																isUnlockedOverride
																	? "border-[#52b89a]/50 bg-[#ecf7f4] font-medium text-[#1c6b53]"
																	: "border-border bg-card text-muted-foreground hover:text-foreground",
															].join(" ")}
														>
															{isUnlockedOverride ? (
																<Unlock className="size-3" />
															) : (
																<Lock className="size-3" />
															)}
															{isUnlockedOverride ? "Freigeschaltet" : "Freischalten"}
														</button>

														<label className="inline-flex items-center gap-1.5 font-ui text-xs text-muted-foreground">
															<span>Niveau:</span>
															<select
																disabled={updatingKey === `diff:${topic.id}`}
																value={difficultyValue}
																onChange={(e) =>
																	handleDifficultyOverride(topic.id, e.target.value)
																}
																className="h-7 rounded-full border border-border bg-card px-2.5 font-ui text-xs text-foreground"
															>
																<option value="default">Standard</option>
																<option value="basis">Basis</option>
																<option value="mittel">Mittel</option>
																<option value="erweitert">Erweitert</option>
															</select>
														</label>
													</div>

													{cell?.chatId ? (
														<Link
															href={`/chat/${cell.chatId}`}
															className="inline-flex items-center gap-1 font-ui text-xs font-semibold text-[#297679] hover:underline"
														>
															<span>Thread öffnen</span>
															<ArrowRight className="size-3" />
														</Link>
													) : null}
												</div>
											</div>
										);
									},
								)}
							</div>
						)}
					</section>

					{/* Direkten Hintergrund-Impuls senden */}
					<section className="space-y-3 rounded-3xl bg-card p-5">
						<div className="flex items-center gap-2 font-title text-base font-bold text-foreground">
							<Sparkles className="size-4 text-[#ed9a62]" />
							Direkter Tutor-Impuls im Hintergrund
						</div>

						<form onSubmit={handleSendImpulse} className="space-y-2.5">
							{classTopics.length > 0 ? (
								<select
									value={impulseTopicId}
									onChange={(e) => setImpulseTopicId(e.target.value)}
									aria-label="Thema für Tutor-Impuls"
									className="h-9 w-full rounded-xl border border-input bg-background px-3 font-prose text-sm text-foreground"
								>
									{classTopics.map((topic) => (
										<option key={topic.id} value={topic.id}>
											{subjectById.get(topic.subjectId)?.shortCode ?? "—"} · {topic.title}
										</option>
									))}
								</select>
							) : null}

							<Textarea
								rows={2}
								value={impulseMessage}
								onChange={(e) => setImpulseMessage(e.target.value)}
								placeholder="Vertraulicher Hinweis für die nächste Antwort des KI-Tutors…"
								className="rounded-xl bg-background font-prose text-sm"
							/>

							<div className="flex items-center justify-between gap-2">
								{impulseSent ? (
									<span className="inline-flex items-center gap-1 font-ui text-xs font-medium text-[#1c6b53]">
										<Check className="size-3.5" />
										Impuls gesendet
									</span>
								) : (
									<span className="font-prose text-xs text-muted-foreground">
										Für die Schülerin / den Schüler unsichtbar.
									</span>
								)}
								<button
									type="submit"
									disabled={
										sendingImpulse ||
										!impulseMessage.trim() ||
										classTopics.length === 0
									}
									className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-4 py-1.5 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f] disabled:opacity-50"
								>
									<Send className="size-3.5" />
									{sendingImpulse ? "Sende…" : "Impuls senden"}
								</button>
							</div>
						</form>

						{sortedImpulses.length > 0 ? (
							<div className="space-y-1.5 border-t border-border/70 pt-3">
								<p className="font-ui text-[11px] font-medium text-muted-foreground">
									Zuletzt gesendete Impulse ({sortedImpulses.length})
								</p>
								<div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
									{sortedImpulses.map((imp) => (
										<div
											key={imp.id}
											className="rounded-xl border border-border bg-background px-3 py-2"
										>
											<div className="flex items-center justify-between gap-2">
												<span className="truncate font-ui text-xs font-medium text-foreground">
													{topicById.get(imp.topicId)?.title ?? imp.topicId}
												</span>
												<span className="shrink-0 font-ui text-[11px] text-muted-foreground">
													{formatTimeAgo(imp.createdAt)}
												</span>
											</div>
											<p className="mt-1 font-prose text-xs text-muted-foreground">
												{imp.message}
											</p>
										</div>
									))}
								</div>
							</div>
						) : null}
					</section>

					{/* Private Lehrkraft-Notiz */}
					<section className="space-y-2.5 rounded-3xl border border-border bg-background p-5">
						<div className="flex items-center justify-between gap-2">
							<label
								htmlFor="student-profile-note"
								className="font-title text-base font-bold text-foreground"
							>
								Private Lehrkraft-Notiz
							</label>
							<span className="font-ui text-[11px] text-muted-foreground">
								Fließt vertraulich in den KI-Tutor ein
							</span>
						</div>
						<Textarea
							id="student-profile-note"
							rows={3}
							value={noteDraft}
							onChange={(e) => setNoteDraft(e.target.value)}
							placeholder="z. B. Arbeitet sehr gründlich, profitiert von visuellen Zwischenschritten…"
							className="rounded-xl bg-card/50 font-prose text-sm"
						/>
						<div className="flex items-center justify-end gap-2">
							{noteSaved ? (
								<span className="inline-flex items-center gap-1 font-ui text-xs font-medium text-[#1c6b53]">
									<Check className="size-3.5" />
									Notiz gespeichert
								</span>
							) : null}
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={savingNote}
								onClick={handleSaveNote}
								className="rounded-full font-ui text-xs"
							>
								{savingNote ? "Speichere…" : "Notiz speichern"}
							</Button>
						</div>
					</section>
				</div>
			</div>
		</div>
	);
}

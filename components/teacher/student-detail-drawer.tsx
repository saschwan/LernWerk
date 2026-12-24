"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
	AlertTriangle,
	Check,
	Clock,
	ExternalLink,
	Flame,
	Lock,
	Send,
	Sparkles,
	Unlock,
	X,
} from "lucide-react";
import { useI18n } from "@/components/i18n";
import type { SchoolContextValue } from "@/components/school-context";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type {
	ClassOverview,
	SchoolState,
	SchoolStudent,
	StudentTopicProgressStatus,
	TopicDifficulty,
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
		className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-400",
	},
	in_progress: {
		label: "In Bearbeitung",
		className: "border-sky-500/40 bg-sky-500/15 text-sky-400",
	},
	struggling: {
		label: "Unterstützung nötig",
		className: "border-rose-500/40 bg-rose-500/15 text-rose-400",
	},
	recommended: {
		label: "Empfohlen",
		className: "border-amber-500/35 bg-amber-500/12 text-amber-400",
	},
	available: {
		label: "Freigeschaltet",
		className: "border-border bg-background text-foreground",
	},
	locked: {
		label: "Gesperrt",
		className: "border-border/60 bg-background/50 text-muted-foreground",
	},
};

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

	const orderedTopics = useMemo(
		() => [...state.topics].sort((a, b) => a.order - b.order),
		[state.topics],
	);
	const [impulseTopicId, setImpulseTopicId] = useState<string>(
		() => orderedTopics[0]?.id ?? "",
	);
	const [impulseMessage, setImpulseMessage] = useState("");
	const [sendingImpulse, setSendingImpulse] = useState(false);
	const [impulseSent, setImpulseSent] = useState(false);
	const [updatingTopicId, setUpdatingTopicId] = useState<string | null>(null);

	useEffect(() => {
		if (!student) return;
		setNoteDraft(student.teacherNote ?? "");
		setNoteSaved(false);
		setImpulseSent(false);
		if (!impulseTopicId && orderedTopics[0]) {
			setImpulseTopicId(orderedTopics[0].id);
		}
	}, [student, orderedTopics, impulseTopicId]);

	// Close on Escape key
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

	// Aggregate quiz accuracy & confidence across all topics for this student
	const progressEntries = Object.values(topicMatrix);
	const accuracyEntries = progressEntries.filter((p) => p.accuracy !== null);
	const avgAccuracy =
		accuracyEntries.length > 0
			? Math.round(
					(accuracyEntries.reduce((sum, p) => sum + (p.accuracy ?? 0), 0) /
						accuracyEntries.length) *
						100,
				)
			: null;
	const confEntries = progressEntries.filter((p) => p.avgConfidence !== null);
	const avgConfidence =
		confEntries.length > 0
			? (
					confEntries.reduce((sum, p) => sum + (p.avgConfidence ?? 0), 0) /
					confEntries.length
				)
					.toFixed(1)
					.replace(".", ",")
			: null;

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
		const targetTopic = impulseTopicId || orderedTopics[0]?.id;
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

	const handleToggleUnlock = async (topicId: string, currentlyUnlocked: boolean) => {
		setUpdatingTopicId(topicId);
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
			setUpdatingTopicId(null);
		}
	};

	const handleDifficultyOverride = async (topicId: string, rawValue: string) => {
		setUpdatingTopicId(topicId);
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
			setUpdatingTopicId(null);
		}
	};

	return (
		<div
			className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[1px]"
			role="dialog"
			aria-modal="true"
			aria-label={`Lernprofil ${student.name}`}
			onClick={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<div className="flex h-full w-full max-w-2xl flex-col border-l border-border bg-background shadow-2xl">
				{/* Drawer header */}
				<div className="flex items-start justify-between gap-4 border-b border-border bg-card px-5 py-4">
					<div className="flex items-center gap-3.5 min-w-0">
						<div
							className="flex size-12 shrink-0 items-center justify-center rounded-full font-ui text-base font-bold text-white"
							style={{ backgroundColor: `hsl(${student.avatarHue} 62% 42%)` }}
						>
							{student.initials}
						</div>
						<div className="min-w-0">
							<h2 className="truncate font-title text-2xl tracking-tight text-foreground">
								{student.name}
							</h2>
							<div className="mt-0.5 flex flex-wrap items-center gap-2 font-ui text-xs text-muted-foreground">
								{schoolClass ? <span>{schoolClass.name}</span> : null}
								<span>·</span>
								<span className="inline-flex items-center gap-1 text-amber-400">
									<Flame className="size-3.5" />
									{student.streakDays} Tage Serie
								</span>
								<span>·</span>
								<span className="inline-flex items-center gap-1">
									<Clock className="size-3.5" />
									{summary?.activeMinutes ?? 0} / {student.weeklyGoalMinutes} Min. Wochenziel
								</span>
							</div>
						</div>
					</div>

					<Button
						type="button"
						variant="ghost"
						size="icon-sm"
						onClick={onClose}
						aria-label="Schließen"
					>
						<X className="size-4" />
					</Button>
				</div>

				{/* Scrollable content */}
				<div className="flex-1 space-y-5 overflow-y-auto p-5">
					{/* Summary stat row */}
					<div className="grid grid-cols-3 gap-3">
						<div className="rounded-lg border border-border bg-card p-3">
							<p className="font-ui text-xs text-muted-foreground">Gesamtfortschritt</p>
							<p className="mt-1 font-ui text-xl font-semibold text-foreground">
								{summary?.averageProgressPercent ?? 0} %
							</p>
							<div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-background">
								<div
									className="h-full rounded-full bg-emerald-500"
									style={{
										width: `${Math.min(100, summary?.averageProgressPercent ?? 0)}%`,
									}}
								/>
							</div>
						</div>

						<div className="rounded-lg border border-border bg-card p-3">
							<p className="font-ui text-xs text-muted-foreground">Ø Quiz-Genauigkeit</p>
							<p className="mt-1 font-ui text-xl font-semibold text-foreground">
								{avgAccuracy !== null ? `${avgAccuracy} %` : "—"}
							</p>
							<p className="mt-1 font-ui text-[11px] text-muted-foreground">
								{summary?.completedTopics ?? 0} abgeschlossen
							</p>
						</div>

						<div className="rounded-lg border border-border bg-card p-3">
							<p className="font-ui text-xs text-muted-foreground">Ø Sicherheit (1–5)</p>
							<p className="mt-1 font-ui text-xl font-semibold text-foreground">
								{avgConfidence !== null ? `${avgConfidence} / 5` : "—"}
							</p>
							<p className="mt-1 font-ui text-[11px] text-muted-foreground">
								{summary?.openAlertCount
									? `${summary.openAlertCount} offene Hinweise`
									: "Keine offenen Hinweise"}
							</p>
						</div>
					</div>

					{/* Lehrkraft-Notiz zum Lernprofil */}
					<section className="space-y-2 rounded-lg border border-border bg-card p-4">
						<div className="flex items-center justify-between gap-2">
							<label
								htmlFor="student-profile-note"
								className="font-ui text-xs font-semibold uppercase tracking-wider text-muted-foreground"
							>
								Lehrkraft-Notiz zum Lernprofil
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
							placeholder="z. B. Arbeitet sehr gründlich, braucht bei Termumformungen visuelle Zwischenschritte…"
							className="bg-background font-prose text-sm"
						/>
						<div className="flex items-center justify-end gap-2">
							{noteSaved ? (
								<span className="inline-flex items-center gap-1 font-ui text-xs text-emerald-400">
									<Check className="size-3.5" />
									Gespeichert
								</span>
							) : null}
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={savingNote}
								onClick={handleSaveNote}
								className="font-ui text-xs"
							>
								{savingNote ? "Speichere…" : "Notiz speichern"}
							</Button>
						</div>
					</section>

					{/* Direkten Tutor-Impuls senden */}
					<section className="space-y-3 rounded-lg border border-border bg-card p-4">
						<div className="flex items-center gap-1.5 font-ui text-xs font-semibold uppercase tracking-wider text-muted-foreground">
							<Sparkles className="size-3.5 text-amber-400" />
							Direkten Tutor-Impuls senden
						</div>

						<form onSubmit={handleSendImpulse} className="space-y-2.5">
							<select
								value={impulseTopicId}
								onChange={(e) => setImpulseTopicId(e.target.value)}
								aria-label="Thema für Tutor-Impuls"
								className="h-9 w-full rounded-md border border-input bg-background px-3 font-prose text-sm text-foreground"
							>
								{orderedTopics.map((topic) => (
									<option key={topic.id} value={topic.id}>
										{subjectById.get(topic.subjectId)?.shortCode ?? "—"} · {topic.title}
									</option>
								))}
							</select>

							<Textarea
								rows={2}
								value={impulseMessage}
								onChange={(e) => setImpulseMessage(e.target.value)}
								placeholder="Pädagogischer Hinweis für die nächste Antwort des KI-Tutors…"
								className="bg-background font-prose text-sm"
							/>

							<div className="flex items-center justify-between gap-2">
								{impulseSent ? (
									<span className="inline-flex items-center gap-1 font-ui text-xs text-emerald-400">
										<Check className="size-3.5" />
										Impuls an KI-Tutor übermittelt
									</span>
								) : (
									<span className="font-prose text-xs text-muted-foreground">
										Steuert die nächste KI-Antwort unauffällig im Hintergrund.
									</span>
								)}
								<Button
									type="submit"
									size="sm"
									disabled={sendingImpulse || !impulseMessage.trim()}
									className="font-ui text-xs"
								>
									<Send className="size-3.5" />
									{sendingImpulse ? "Sende…" : "Impuls an KI-Tutor senden"}
								</Button>
							</div>
						</form>

						{sortedImpulses.length > 0 ? (
							<div className="space-y-2 border-t border-border/70 pt-3">
								<p className="font-ui text-[11px] uppercase tracking-wider text-muted-foreground">
									Gesendete Impulse ({sortedImpulses.length})
								</p>
								<div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
									{sortedImpulses.map((imp) => (
										<div
											key={imp.id}
											className="rounded-md border border-border/70 bg-background/70 px-3 py-2"
										>
											<div className="flex items-center justify-between gap-2">
												<span className="truncate font-ui text-xs font-medium text-foreground">
													{topicById.get(imp.topicId)?.title ?? imp.topicId}
												</span>
												<span className="shrink-0 font-ui text-[11px] text-muted-foreground">
													{formatTimeAgo(imp.createdAt)}
												</span>
											</div>
											<p className="mt-1 font-prose text-xs leading-relaxed text-muted-foreground">
												{imp.message}
											</p>
										</div>
									))}
								</div>
							</div>
						) : null}
					</section>

					{/* Fortschritt pro Thema & Differenzierung */}
					<section className="space-y-3">
						<h3 className="font-ui text-xs font-semibold uppercase tracking-wider text-muted-foreground">
							Fortschritt pro Thema & Individuelle Differenzierung
						</h3>
						<div className="space-y-2.5">
							{orderedTopics.map((topic) => {
								const cell = topicMatrix[topic.id];
								const subject = subjectById.get(topic.subjectId);
								const status: StudentTopicProgressStatus =
									cell?.status ?? topic.releaseStatus;
								const badge = STATUS_BADGE[status];
								const override = student.topicOverrides[topic.id];
								const isUnlockedOverride = override?.unlocked === true;
								const difficultyValue = override?.difficultyOverride ?? "default";
								const isBusy = updatingTopicId === topic.id;

								return (
									<div
										key={topic.id}
										className="space-y-2.5 rounded-lg border border-border bg-card p-3.5"
									>
										<div className="flex flex-wrap items-start justify-between gap-2">
											<div className="min-w-0">
												<div className="flex items-center gap-2">
													<span
														className="size-2.5 shrink-0 rounded-full"
														style={{
															backgroundColor: `hsl(${subject?.hue ?? 215} 70% 55%)`,
														}}
													/>
													<span className="font-prose text-sm font-semibold text-foreground">
														{topic.title}
													</span>
												</div>
												<div className="mt-1 flex flex-wrap items-center gap-2.5 pl-4.5 font-ui text-xs text-muted-foreground">
													<span>{cell?.percentComplete ?? 0} %</span>
													<span>·</span>
													<span>
														Schritte: {cell?.completedSteps ?? 0}/{cell?.totalSteps ?? 0}
													</span>
													{cell?.accuracy !== null && cell?.accuracy !== undefined ? (
														<>
															<span>·</span>
															<span>Treffer: {Math.round(cell.accuracy * 100)} %</span>
														</>
													) : null}
													{cell?.avgConfidence !== null && cell?.avgConfidence !== undefined ? (
														<>
															<span>·</span>
															<span>
																Sicherheit: {cell.avgConfidence.toFixed(1).replace(".", ",")}/5
															</span>
														</>
													) : null}
													<span>·</span>
													<span>{cell?.activeMinutes ?? 0} Min.</span>
												</div>
											</div>

											<div className="flex items-center gap-1.5">
												{cell && cell.openAlertCount > 0 ? (
													<span className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-ui text-[11px] text-rose-400">
														<AlertTriangle className="size-3" />
														{cell.openAlertCount}
													</span>
												) : null}
												<span
													className={`rounded-full border px-2 py-0.5 font-ui text-[11px] ${badge.className}`}
												>
													{badge.label}
												</span>
											</div>
										</div>

										{/* Differentiation controls + session link */}
										<div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
											<div className="flex flex-wrap items-center gap-3">
												<button
													type="button"
													disabled={isBusy}
													onClick={() => handleToggleUnlock(topic.id, isUnlockedOverride)}
													className={[
														"inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-ui text-xs transition-colors",
														isUnlockedOverride
															? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
															: "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
													].join(" ")}
												>
													{isUnlockedOverride ? (
														<Unlock className="size-3" />
													) : (
														<Lock className="size-3" />
													)}
													{isUnlockedOverride ? "Individuell freigeschaltet" : "Freischalten"}
												</button>

												<label className="inline-flex items-center gap-1.5 font-ui text-xs text-muted-foreground">
													<span>Niveau:</span>
													<select
														disabled={isBusy}
														value={difficultyValue}
														onChange={(e) =>
															handleDifficultyOverride(topic.id, e.target.value)
														}
														className="h-7 rounded border border-input bg-background px-2 font-ui text-xs text-foreground"
													>
														<option value="default">Standard</option>
														<option value="basis">Basis</option>
														<option value="mittel">Mittel</option>
														<option value="erweitert">Erweitert</option>
													</select>
												</label>
											</div>

											{cell?.chatId ? (
												<Button asChild variant="outline" size="xs" className="font-ui text-xs">
													<Link href={`/chat/${cell.chatId}`}>
														<ExternalLink className="size-3" />
														Sitzung ansehen
													</Link>
												</Button>
											) : null}
										</div>
									</div>
								);
							})}
						</div>
					</section>
				</div>
			</div>
		</div>
	);
}

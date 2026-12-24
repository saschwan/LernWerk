"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
	ArrowLeft,
	Check,
	CheckCircle2,
	Clock,
	Coffee,
	HandHelping,
	Loader2,
	Pause,
	Play,
	Send,
	Target,
	X,
} from "lucide-react";
import { formatPercent } from "@/src/core";
import { useSchool } from "@/components/school-context";
import { useI18n } from "@/components/i18n";
import { cn } from "@/lib/utils";

export function StudentLessonBar({ chatId }: { chatId: string }) {
	const { state, overview, role, activeStudent, requestHelp } = useSchool();
	const { locale } = useI18n();

	const [popoverOpen, setPopoverOpen] = useState(false);
	const [goalsOpen, setGoalsOpen] = useState(false);
	const [elapsedMinutes, setElapsedMinutes] = useState(0);
	const [timerPaused, setTimerPaused] = useState(false);
	const [breakReminderDismissed, setBreakReminderDismissed] = useState(false);
	const [message, setMessage] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [sentConfirmation, setSentConfirmation] = useState(false);
	const [submitError, setSubmitError] = useState<string | null>(null);
	const popoverRef = useRef<HTMLDivElement>(null);
	const goalsPopoverRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setElapsedMinutes(0);
		setTimerPaused(false);
		setBreakReminderDismissed(false);
		setGoalsOpen(false);
		setPopoverOpen(false);
	}, [chatId]);

	useEffect(() => {
		if (timerPaused) return;
		const id = window.setInterval(() => {
			setElapsedMinutes((prev) => prev + 1);
		}, 60_000);
		return () => window.clearInterval(id);
	}, [timerPaused, chatId]);

	useEffect(() => {
		if (!popoverOpen && !goalsOpen) return;
		const onPointerDown = (event: MouseEvent) => {
			const target = event.target as Node;
			if (popoverOpen && !popoverRef.current?.contains(target)) {
				setPopoverOpen(false);
			}
			if (goalsOpen && !goalsPopoverRef.current?.contains(target)) {
				setGoalsOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setPopoverOpen(false);
				setGoalsOpen(false);
			}
		};
		document.addEventListener("mousedown", onPointerDown);
		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("mousedown", onPointerDown);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [popoverOpen, goalsOpen]);

	const link = state?.sessionLinks[chatId] ?? null;

	const topic = useMemo(() => {
		if (!state || !link) return null;
		return state.topics.find((t) => t.id === link.topicId) ?? null;
	}, [state, link]);

	const subject = useMemo(() => {
		if (!state || !link) return null;
		const subjectId = link.subjectId || topic?.subjectId;
		return state.subjects.find((s) => s.id === subjectId) ?? null;
	}, [state, link, topic]);

	const progress = useMemo(() => {
		if (!overview || !link) return null;
		return (
			overview.matrix[link.studentId]?.[link.topicId] ??
			(activeStudent
				? overview.matrix[activeStudent.id]?.[link.topicId]
				: undefined) ??
			null
		);
	}, [overview, link, activeStudent]);

	// Only render for student role on school-linked sessions.
	if (!state || role !== "student" || !link) {
		return null;
	}

	const subjectHue = subject?.hue ?? 215;
	const modeLabel = link.mode === "practice" ? "Übung" : "Lektion";
	const hasLearningGoals = Boolean(
		topic &&
			(topic.description ||
				topic.teacherGuidance.keyConcepts.length > 0 ||
				topic.teacherGuidance.learningObjectives.length > 0),
	);
	const showBreakReminder = elapsedMinutes >= 25 && !breakReminderDismissed;

	async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!link || submitting) return;
		setSubmitting(true);
		setSubmitError(null);
		try {
			const trimmed = message.trim();
			const alert = await requestHelp({
				studentId: link.studentId,
				topicId: link.topicId,
				chatId,
				message: trimmed || "Ich brauche Hilfe bei diesem Lernschritt.",
			});
			if (alert) {
				setSentConfirmation(true);
				setMessage("");
			} else {
				setSubmitError(
					"Die Nachricht konnte nicht gesendet werden. Bitte versuche es erneut.",
				);
			}
		} catch {
			setSubmitError(
				"Die Nachricht konnte nicht gesendet werden. Bitte versuche es erneut.",
			);
		} finally {
			setSubmitting(false);
		}
	}

	return (
		<div
			data-testid="student-lesson-bar"
			className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-card/80 px-4 py-2 text-xs font-ui text-foreground"
		>
			{/* Left: Back link + Subject & Topic identity */}
			<div className="flex min-w-0 items-center gap-2.5">
				<Link
					href="/lernen"
					className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
				>
					<ArrowLeft className="size-3.5" />
					<span>Zum Lernplan</span>
				</Link>

				<span
					aria-hidden="true"
					className="h-3.5 w-px shrink-0 bg-border"
				/>

				<div className="flex min-w-0 items-center gap-2">
					<span
						className="size-2 shrink-0 rounded-full"
						style={{ backgroundColor: `hsl(${subjectHue}, 65%, 52%)` }}
					/>
					{subject ? (
						<span className="hidden shrink-0 text-muted-foreground sm:inline">
							{subject.name}
						</span>
					) : null}
					{subject && topic ? (
						<span
							aria-hidden="true"
							className="hidden text-muted-foreground/50 sm:inline"
						>
							·
						</span>
					) : null}
					<span className="truncate font-medium text-foreground">
						{topic?.title ?? "Lernsitzung"}
					</span>
					<span className="shrink-0 rounded-full border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
						{modeLabel}
					</span>
				</div>
			</div>

			{/* Right: Focus Timer, Live Progress, Learning Goals & Request Help */}
			<div className="flex shrink-0 items-center gap-2.5">
				{/* Calm Lernzeit-Fokus-Timer */}
				<div className="flex items-center gap-1.5">
					<button
						type="button"
						data-testid="student-focus-timer"
						aria-pressed={timerPaused}
						title={
							timerPaused
								? "Lernzeit-Fokus-Timer fortsetzen"
								: "Lernzeit-Fokus-Timer pausieren"
						}
						onClick={() => setTimerPaused((prev) => !prev)}
						className={cn(
							"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-ui transition-colors",
							timerPaused
								? "border-border/70 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground"
								: "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
						)}
					>
						<Clock className="size-3.5 shrink-0" />
						<span className="tabular-nums">{elapsedMinutes} Min.</span>
						{timerPaused ? (
							<Play className="size-3 shrink-0" />
						) : (
							<Pause className="size-3 shrink-0 opacity-60" />
						)}
					</button>

					{showBreakReminder ? (
						<span
							data-testid="student-break-reminder"
							className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[11px] font-ui text-amber-700 dark:text-amber-300"
						>
							<Coffee className="size-3 shrink-0" />
							<span>Kurze Pause empfohlen</span>
							<button
								type="button"
								aria-label="Pausenhinweis ausblenden"
								onClick={() => setBreakReminderDismissed(true)}
								className="ml-0.5 rounded-full p-0.5 transition-colors hover:bg-amber-500/15"
							>
								<X className="size-3" />
							</button>
						</span>
					) : null}
				</div>

				{progress ? (
					<div className="hidden items-center gap-2 text-muted-foreground md:flex">
						<span>
							{progress.totalSteps > 0
								? `Schritt ${progress.completedSteps} von ${progress.totalSteps}`
								: formatPercent(progress.percentComplete, locale)}
						</span>
						<div className="h-1.5 w-20 overflow-hidden rounded-full bg-accent">
							<div
								className="h-full rounded-full transition-all duration-300"
								style={{
									width: `${progress.percentComplete}%`,
									backgroundColor:
										progress.status === "completed"
											? "var(--lh-success)"
											: `hsl(${subjectHue}, 65%, 52%)`,
								}}
							/>
						</div>
					</div>
				) : null}

				{/* Lernziele Quick-Popover (strictly student-facing fields only) */}
				{topic && hasLearningGoals ? (
					<div ref={goalsPopoverRef} className="relative">
						<button
							type="button"
							data-testid="student-learning-goals-button"
							aria-expanded={goalsOpen}
							onClick={() => {
								setGoalsOpen((prev) => !prev);
								setPopoverOpen(false);
							}}
							className={cn(
								"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-ui transition-colors",
								goalsOpen
									? "border-foreground/30 bg-accent text-foreground"
									: "border-border bg-background text-foreground hover:bg-accent",
							)}
						>
							<Target className="size-3.5 text-muted-foreground" />
							<span>Lernziele</span>
						</button>

						{goalsOpen ? (
							<div
								data-testid="student-learning-goals-popover"
								className="absolute right-0 top-full z-40 mt-2 w-88 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-4 shadow-xl space-y-3.5"
							>
								<div className="flex items-start justify-between gap-2">
									<div className="space-y-0.5">
										<p className="text-[11px] font-ui uppercase tracking-wider text-muted-foreground">
											Lernziele
										</p>
										<p className="font-title text-base tracking-tight text-foreground">
											{topic.title}
										</p>
									</div>
									<button
										type="button"
										aria-label="Lernziele schließen"
										onClick={() => setGoalsOpen(false)}
										className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
									>
										<X className="size-3.5" />
									</button>
								</div>

								{topic.description ? (
									<p className="font-prose text-sm text-muted-foreground">
										{topic.description}
									</p>
								) : null}

								{topic.teacherGuidance.keyConcepts.length > 0 ? (
									<div className="space-y-1.5">
										<p className="text-[11px] font-ui uppercase tracking-wider text-muted-foreground">
											Kernbegriffe
										</p>
										<div className="flex flex-wrap gap-1.5">
											{topic.teacherGuidance.keyConcepts.map((concept) => (
												<span
													key={concept}
													className="inline-flex items-center rounded-md border border-border/80 bg-background px-2 py-0.5 text-xs font-ui text-foreground/90"
												>
													{concept}
												</span>
											))}
										</div>
									</div>
								) : null}

								{topic.teacherGuidance.learningObjectives.length > 0 ? (
									<div className="space-y-1.5">
										<p className="text-[11px] font-ui uppercase tracking-wider text-muted-foreground">
											Woran du arbeitest
										</p>
										<ul className="space-y-1.5">
											{topic.teacherGuidance.learningObjectives.map((objective) => (
												<li
													key={objective}
													className="flex items-start gap-2 font-prose text-sm text-foreground/90"
												>
													<CheckCircle2
														className="mt-0.5 size-3.5 shrink-0"
														style={{ color: `hsl(${subjectHue}, 65%, 52%)` }}
													/>
													<span>{objective}</span>
												</li>
											))}
										</ul>
									</div>
								) : null}
							</div>
						) : null}
					</div>
				) : null}

				<div ref={popoverRef} className="relative">
					<button
						type="button"
						data-testid="student-request-help"
						aria-expanded={popoverOpen}
						onClick={() => {
							setPopoverOpen((prev) => !prev);
							setGoalsOpen(false);
							setSubmitError(null);
						}}
						className={cn(
							"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-ui transition-colors",
							sentConfirmation && !popoverOpen
								? "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/18"
								: "border-border bg-background text-foreground hover:bg-accent",
						)}
					>
						{sentConfirmation && !popoverOpen ? (
							<>
								<Check className="size-3.5" />
								<span>Lehrkraft benachrichtigt</span>
							</>
						) : (
							<>
								<HandHelping className="size-3.5 text-muted-foreground" />
								<span>Lehrkraft um Hilfe bitten</span>
							</>
						)}
					</button>

					{popoverOpen ? (
						<div className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-popover p-4 shadow-xl">
							<div className="flex items-start justify-between gap-2">
								<div className="space-y-0.5">
									<p className="text-xs font-ui font-medium text-foreground">
										Lehrkraft um Hilfe bitten
									</p>
									<p className="font-prose text-sm text-muted-foreground">
										Deine Lehrkraft sieht das Thema und kann dir direkt einen
										Hinweis schicken.
									</p>
								</div>
								<button
									type="button"
									aria-label="Schließen"
									onClick={() => setPopoverOpen(false)}
									className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
								>
									<X className="size-3.5" />
								</button>
							</div>

							{sentConfirmation ? (
								<div className="mt-3 space-y-3">
									<div className="rounded-lg border border-emerald-500/30 bg-emerald-500/12 px-3 py-2.5 text-sm font-prose text-emerald-700 dark:text-emerald-300">
										Deine Lehrkraft wurde benachrichtigt ✓
									</div>
									<div className="flex items-center justify-between gap-2">
										<button
											type="button"
											onClick={() => setSentConfirmation(false)}
											className="text-xs font-ui text-muted-foreground hover:text-foreground"
										>
											Weitere Nachricht senden
										</button>
										<button
											type="button"
											onClick={() => setPopoverOpen(false)}
											className="rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-ui text-foreground hover:bg-accent"
										>
											Schließen
										</button>
									</div>
								</div>
							) : (
								<form onSubmit={handleSubmit} className="mt-3 space-y-3">
									<textarea
										rows={3}
										value={message}
										onChange={(e) => setMessage(e.target.value)}
										placeholder="Wobei hängst du fest?"
										className="w-full resize-none rounded-lg border border-input bg-background px-3 py-2 font-prose text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground/40"
									/>
									{submitError ? (
										<p className="font-prose text-xs text-error">
											{submitError}
										</p>
									) : null}
									<div className="flex items-center justify-end gap-2">
										<button
											type="button"
											onClick={() => setPopoverOpen(false)}
											className="rounded-lg px-3 py-1.5 text-xs font-ui text-muted-foreground hover:bg-accent hover:text-foreground"
										>
											Abbrechen
										</button>
										<button
											type="submit"
											disabled={submitting}
											className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-ui font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
										>
											{submitting ? (
												<>
													<Loader2 className="size-3.5 animate-spin" />
													<span>Sendet…</span>
												</>
											) : (
												<>
													<Send className="size-3.5" />
													<span>Hilfe anfordern</span>
												</>
											)}
										</button>
									</div>
								</form>
							)}
						</div>
					) : null}
				</div>
			</div>
		</div>
	);
}

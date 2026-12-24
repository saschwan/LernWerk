"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
	ArrowLeft,
	Check,
	CheckCircle2,
	Circle,
	Clock,
	Eye,
	FlaskConical,
	HandHelping,
	Loader2,
	MessageCircleQuestion,
	Send,
	Sparkles,
	Target,
	X,
} from "lucide-react";
import {
	deriveMasteredGoalIds,
	deriveTopicGoals,
	matchCuratedVisuals,
	resolveRequiredGoalsToPass,
} from "@/src/core";
import { useSchool } from "@/components/school-context";
import { TopicVisualPanel } from "@/components/visuals/topic-visual-panel";
import { cn } from "@/lib/utils";

export function StudentLessonBar({ chatId }: { chatId: string }) {
	const { state, overview, role, activeStudent, requestHelp, sendImpulse } =
		useSchool();

	const [visualDrawerOpen, setVisualDrawerOpen] = useState(false);
	const [questionsDrawerOpen, setQuestionsDrawerOpen] = useState(true);
	const [goalsOpen, setGoalsOpen] = useState(false);
	const [helpOpen, setHelpOpen] = useState(false);
	const [impulseOpen, setImpulseOpen] = useState(false);
	const [elapsedMinutes, setElapsedMinutes] = useState(0);

	const [helpMessage, setHelpMessage] = useState("");
	const [helpSubmitting, setHelpSubmitting] = useState(false);
	const [helpSent, setHelpSent] = useState(false);
	const [helpError, setHelpError] = useState<string | null>(null);

	const [impulseMessage, setImpulseMessage] = useState("");
	const [impulseSubmitting, setImpulseSubmitting] = useState(false);
	const [impulseSent, setImpulseSent] = useState(false);
	const [impulseError, setImpulseError] = useState<string | null>(null);

	const goalsPopoverRef = useRef<HTMLDivElement>(null);
	const helpPopoverRef = useRef<HTMLDivElement>(null);
	const impulsePopoverRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setVisualDrawerOpen(false);
		setQuestionsDrawerOpen(true);
		setGoalsOpen(false);
		setHelpOpen(false);
		setImpulseOpen(false);
		setElapsedMinutes(0);
		setHelpSent(false);
		setHelpError(null);
		setImpulseSent(false);
		setImpulseError(null);
	}, [chatId]);

	useEffect(() => {
		if (role !== "student") return;
		const id = window.setInterval(() => {
			setElapsedMinutes((prev) => prev + 1);
		}, 60_000);
		return () => window.clearInterval(id);
	}, [role, chatId]);

	useEffect(() => {
		if (!goalsOpen && !helpOpen && !impulseOpen) return;
		const onPointerDown = (event: MouseEvent) => {
			const target = event.target as Node;
			if (goalsOpen && !goalsPopoverRef.current?.contains(target)) {
				setGoalsOpen(false);
			}
			if (helpOpen && !helpPopoverRef.current?.contains(target)) {
				setHelpOpen(false);
			}
			if (impulseOpen && !impulsePopoverRef.current?.contains(target)) {
				setImpulseOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setGoalsOpen(false);
				setHelpOpen(false);
				setImpulseOpen(false);
			}
		};
		document.addEventListener("mousedown", onPointerDown);
		document.addEventListener("keydown", onKeyDown);
		return () => {
			document.removeEventListener("mousedown", onPointerDown);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [goalsOpen, helpOpen, impulseOpen]);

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

	const sessionStudent = useMemo(() => {
		if (!state || !link) return activeStudent;
		return (
			state.students.find((s) => s.id === link.studentId) ??
			activeStudent ??
			null
		);
	}, [state, link, activeStudent]);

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

	const goalsSummary = useMemo(() => {
		if (!topic) return null;
		const goals = deriveTopicGoals(topic);
		const required = resolveRequiredGoalsToPass(topic, goals);
		const override = sessionStudent?.topicOverrides[topic.id];
		const masteredIds = progress
			? deriveMasteredGoalIds({ topic, goals, progress, override })
			: (override?.completedGoalIds ?? []).filter((id) =>
					goals.some((goal) => goal.id === id),
				);
		const masteredSet = new Set(masteredIds);
		return {
			goals,
			masteredSet,
			masteredCount: masteredIds.length,
			totalCount: goals.length,
			passed: masteredIds.length >= required,
		};
	}, [topic, sessionStudent, progress]);

	const matchedVisuals = useMemo(() => {
		if (!topic) return [];
		return matchCuratedVisuals({
			visualIds: topic.visualIds,
			subjectId: topic.subjectId,
			query: topic.title,
		});
	}, [topic]);

	if (!state || !link) {
		return null;
	}

	const subjectHue = subject?.hue ?? 182;
	const hasVisuals = Boolean(topic && matchedVisuals.length > 0);
	const openQuestions = topic?.openQuestions ?? [];
	const hasOpenQuestions = openQuestions.length > 0;
	const hasLearningGoals = Boolean(
		topic &&
			(topic.description ||
				topic.teacherGuidance.keyConcepts.length > 0 ||
				(goalsSummary && goalsSummary.goals.length > 0)),
	);

	async function handleHelpSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!link || helpSubmitting) return;
		setHelpSubmitting(true);
		setHelpError(null);
		try {
			const trimmed = helpMessage.trim();
			const alert = await requestHelp({
				studentId: link.studentId,
				topicId: link.topicId,
				chatId,
				message: trimmed || "Ich brauche Hilfe bei diesem Lernschritt.",
			});
			if (alert) {
				setHelpSent(true);
				setHelpMessage("");
			} else {
				setHelpError(
					"Die Nachricht konnte nicht gesendet werden. Bitte versuche es erneut.",
				);
			}
		} catch {
			setHelpError(
				"Die Nachricht konnte nicht gesendet werden. Bitte versuche es erneut.",
			);
		} finally {
			setHelpSubmitting(false);
		}
	}

	async function handleImpulseSubmit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!link || impulseSubmitting) return;
		const trimmed = impulseMessage.trim();
		if (!trimmed) return;
		setImpulseSubmitting(true);
		setImpulseError(null);
		try {
			const ok = await sendImpulse(link.studentId, link.topicId, trimmed);
			if (ok) {
				setImpulseSent(true);
				setImpulseMessage("");
			} else {
				setImpulseError(
					"Der Tutor-Impuls konnte nicht gesendet werden. Bitte erneut versuchen.",
				);
			}
		} catch {
			setImpulseError(
				"Der Tutor-Impuls konnte nicht gesendet werden. Bitte erneut versuchen.",
			);
		} finally {
			setImpulseSubmitting(false);
		}
	}

	// Teacher read-only inspection strip when viewing a student's thread
	if (role === "teacher") {
		return (
			<div
				data-testid="teacher-lesson-bar"
				className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-card/80 px-4 py-2.5 text-xs font-ui text-foreground"
			>
				<div className="flex min-w-0 flex-wrap items-center gap-2.5">
					<Link
						href="/lehrer"
						className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					>
						<ArrowLeft className="size-3.5" />
						<span>Zurück zum Lehrer-Cockpit</span>
					</Link>

					<span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-border" />

					<span className="inline-flex items-center gap-1.5 rounded-full border border-[#ed9a62]/45 bg-[#ed9a62]/12 px-2.5 py-0.5 text-[11px] font-medium text-foreground">
						<Eye className="size-3 text-[#c96f32]" />
						<span>
							Lehrkraft-Ansicht: Sitzung von{" "}
							{sessionStudent?.name ?? "Schüler:in"}
						</span>
					</span>

					{topic ? (
						<span className="inline-flex min-w-0 items-center gap-1.5 text-muted-foreground">
							<span
								className="size-2 shrink-0 rounded-full"
								style={{ backgroundColor: `hsl(${subjectHue}, 58%, 46%)` }}
							/>
							<span className="truncate font-medium text-foreground">
								{topic.title}
							</span>
						</span>
					) : null}

					{goalsSummary ? (
						<span
							className={cn(
								"shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
								goalsSummary.passed
									? "border-[#52b89a]/40 bg-[#52b89a]/14 text-[#1c6b53]"
									: "border-border bg-background text-muted-foreground",
							)}
						>
							{goalsSummary.masteredCount}/{goalsSummary.totalCount} Ziele
						</span>
					) : null}
				</div>

				<div ref={impulsePopoverRef} className="relative shrink-0">
					<button
						type="button"
						data-testid="teacher-send-impulse-button"
						aria-expanded={impulseOpen}
						onClick={() => {
							setImpulseOpen((prev) => !prev);
							setImpulseError(null);
						}}
						className={cn(
							"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
							impulseSent && !impulseOpen
								? "border-[#52b89a]/45 bg-[#52b89a]/14 text-[#1c6b53]"
								: "border-[#3cb7ba] bg-[#3cb7ba] text-[#09090b] hover:bg-[#60d7da]",
						)}
					>
						{impulseSent && !impulseOpen ? (
							<>
								<Check className="size-3.5" />
								<span>Impuls gesendet</span>
							</>
						) : (
							<>
								<Sparkles className="size-3.5" />
								<span>Tutor-Impuls senden</span>
							</>
						)}
					</button>

					{impulseOpen ? (
						<div
							data-testid="teacher-send-impulse-popover"
							className="absolute right-0 top-full z-40 mt-2 w-84 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover p-4 shadow-xl"
						>
							<div className="flex items-start justify-between gap-2">
								<div className="space-y-0.5">
									<p className="text-xs font-semibold text-foreground">
										Tutor-Impuls senden
									</p>
									<p className="text-xs text-muted-foreground">
										Erscheint als persönlicher Hinweis für{" "}
										{sessionStudent?.name ?? "die Schülerin / den Schüler"} und
										steuert den nächsten Lernschritt.
									</p>
								</div>
								<button
									type="button"
									aria-label="Schließen"
									onClick={() => setImpulseOpen(false)}
									className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
								>
									<X className="size-3.5" />
								</button>
							</div>

							{impulseSent ? (
								<div className="mt-3 space-y-3">
									<div className="rounded-xl border border-[#52b89a]/40 bg-[#52b89a]/12 px-3 py-2 text-xs text-[#1c6b53]">
										Tutor-Impuls wurde gespeichert ✓
									</div>
									<div className="flex items-center justify-between gap-2">
										<button
											type="button"
											onClick={() => setImpulseSent(false)}
											className="text-xs text-muted-foreground hover:text-foreground"
										>
											Weiteren Impuls senden
										</button>
										<button
											type="button"
											onClick={() => setImpulseOpen(false)}
											className="rounded-full border border-border bg-background px-3 py-1 text-xs text-foreground hover:bg-accent"
										>
											Schließen
										</button>
									</div>
								</div>
							) : (
								<form onSubmit={handleImpulseSubmit} className="mt-3 space-y-3">
									<textarea
										rows={3}
										value={impulseMessage}
										onChange={(e) => setImpulseMessage(e.target.value)}
										placeholder="Z. B. Bitte zuerst den Vorzeichenwechsel am Scheitelpunkt gemeinsam mit einem einfachen Beispiel klären."
										className="w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#3cb7ba]"
									/>
									{impulseError ? (
										<p className="text-xs text-destructive">{impulseError}</p>
									) : null}
									<div className="flex items-center justify-end gap-2">
										<button
											type="button"
											onClick={() => setImpulseOpen(false)}
											className="rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
										>
											Abbrechen
										</button>
										<button
											type="submit"
											disabled={impulseSubmitting || !impulseMessage.trim()}
											className="inline-flex items-center gap-1.5 rounded-full bg-[#3cb7ba] px-3.5 py-1.5 text-xs font-medium text-[#09090b] transition-colors hover:bg-[#60d7da] disabled:opacity-50"
										>
											{impulseSubmitting ? (
												<>
													<Loader2 className="size-3.5 animate-spin" />
													<span>Sendet…</span>
												</>
											) : (
												<>
													<Send className="size-3.5" />
													<span>Senden</span>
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
		);
	}

	// Calm Student Lesson Bar
	return (
		<div className="shrink-0">
			<div
				data-testid="student-lesson-bar"
				className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-card/80 px-4 py-2.5 text-xs font-ui text-foreground"
			>
				{/* Left: Back to Lernplan · Subject dot + Topic title · Goal pill + quiet focus timer */}
				<div className="flex min-w-0 flex-wrap items-center gap-2.5">
					<Link
						href="/lernen"
						className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					>
						<ArrowLeft className="size-3.5" />
						<span>Lernplan</span>
					</Link>

					<span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-border" />

					<div className="flex min-w-0 items-center gap-2">
						<span
							className="size-2 shrink-0 rounded-full"
							style={{ backgroundColor: `hsl(${subjectHue}, 58%, 46%)` }}
						/>
						<span className="truncate font-medium text-foreground">
							{topic?.title ?? "Lernsitzung"}
						</span>
					</div>

					{goalsSummary ? (
						<span
							className={cn(
								"shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
								goalsSummary.passed
									? "border-[#52b89a]/40 bg-[#52b89a]/14 text-[#1c6b53]"
									: "border-border bg-background text-muted-foreground",
							)}
						>
							{goalsSummary.masteredCount}/{goalsSummary.totalCount} Ziele
						</span>
					) : null}

					<span
						data-testid="student-focus-timer"
						className="inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums text-muted-foreground"
					>
						<Clock className="size-3 shrink-0" />
						<span>{elapsedMinutes} Min.</span>
					</span>
				</div>

				{/* Right: Quiet guided pills (Offene Fragen, Grafik / Labor, Lernziele, Hilfe) */}
				<div className="flex shrink-0 items-center gap-2">
					{hasOpenQuestions ? (
						<button
							type="button"
							data-testid="student-open-questions-toggle"
							aria-expanded={questionsDrawerOpen}
							onClick={() => {
								setQuestionsDrawerOpen((prev) => !prev);
								setGoalsOpen(false);
								setHelpOpen(false);
							}}
							className={cn(
								"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
								questionsDrawerOpen
									? "border-[#297679]/45 bg-[#ecffff] text-[#1f5c5f]"
									: "border-border bg-background text-foreground hover:border-[#3cb7ba]/60 hover:bg-accent",
							)}
						>
							<MessageCircleQuestion className="size-3.5 text-[#297679]" />
							<span>Offene Fragen</span>
						</button>
					) : null}

					{hasVisuals ? (
						<button
							type="button"
							data-testid="student-visual-toggle"
							aria-expanded={visualDrawerOpen}
							onClick={() => {
								setVisualDrawerOpen((prev) => !prev);
								setGoalsOpen(false);
								setHelpOpen(false);
							}}
							className={cn(
								"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
								visualDrawerOpen
									? "border-[#3cb7ba] bg-[#3cb7ba]/18 text-[#116568]"
									: "border-border bg-background text-foreground hover:border-[#3cb7ba]/60 hover:bg-accent",
							)}
						>
							<FlaskConical className="size-3.5 text-[#297679]" />
							<span>Grafik / Labor</span>
						</button>
					) : null}

					{topic && hasLearningGoals ? (
						<div ref={goalsPopoverRef} className="relative">
							<button
								type="button"
								data-testid="student-learning-goals-button"
								aria-expanded={goalsOpen}
								onClick={() => {
									setGoalsOpen((prev) => !prev);
									setHelpOpen(false);
								}}
								className={cn(
									"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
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
									className="absolute right-0 top-full z-40 mt-2 w-88 max-w-[calc(100vw-2rem)] space-y-3.5 rounded-2xl border border-border bg-popover p-4 shadow-xl"
								>
									<div className="flex items-start justify-between gap-2">
										<div className="space-y-0.5">
											<p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
												Lernziele
											</p>
											<p className="font-title text-base font-bold tracking-tight text-foreground">
												{topic.title}
											</p>
										</div>
										<button
											type="button"
											aria-label="Lernziele schließen"
											onClick={() => setGoalsOpen(false)}
											className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
										>
											<X className="size-3.5" />
										</button>
									</div>

									{topic.description ? (
										<p className="text-sm leading-relaxed text-muted-foreground">
											{topic.description}
										</p>
									) : null}

									{topic.teacherGuidance.keyConcepts.length > 0 ? (
										<div className="space-y-1.5">
											<p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
												Kernbegriffe
											</p>
											<div className="flex flex-wrap gap-1.5">
												{topic.teacherGuidance.keyConcepts.map((concept) => (
													<span
														key={concept}
														className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs text-foreground/90"
													>
														{concept}
													</span>
												))}
											</div>
										</div>
									) : null}

									{goalsSummary && goalsSummary.goals.length > 0 ? (
										<div className="space-y-1.5">
											<p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
												Woran du arbeitest
											</p>
											<ul className="space-y-2">
												{goalsSummary.goals.map((goal) => {
													const isMastered = goalsSummary.masteredSet.has(
														goal.id,
													);
													return (
														<li
															key={goal.id}
															className="flex items-start gap-2 text-sm leading-snug text-foreground/90"
														>
															{isMastered ? (
																<CheckCircle2
																	className="mt-0.5 size-3.5 shrink-0 text-[#52b89a]"
																	aria-label="Erreicht"
																/>
															) : (
																<Circle
																	className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/60"
																	aria-label="Offen"
																/>
															)}
															<span
																className={cn(
																	isMastered
																		? "font-medium text-foreground"
																		: "text-muted-foreground",
																)}
															>
																{goal.title}
															</span>
														</li>
													);
												})}
											</ul>
										</div>
									) : null}
								</div>
							) : null}
						</div>
					) : null}

					<div ref={helpPopoverRef} className="relative">
						<button
							type="button"
							data-testid="student-request-help"
							aria-expanded={helpOpen}
							onClick={() => {
								setHelpOpen((prev) => !prev);
								setGoalsOpen(false);
								setHelpError(null);
							}}
							className={cn(
								"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
								helpSent && !helpOpen
									? "border-[#52b89a]/45 bg-[#52b89a]/14 text-[#1c6b53]"
									: "border-[#ed9a62]/70 bg-background text-[#9a4d1a] hover:bg-[#ed9a62]/12",
							)}
						>
							{helpSent && !helpOpen ? (
								<>
									<Check className="size-3.5" />
									<span>Hilfe gesendet</span>
								</>
							) : (
								<>
									<HandHelping className="size-3.5" />
									<span>Hilfe anfordern</span>
								</>
							)}
						</button>

						{helpOpen ? (
							<div className="absolute right-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-popover p-4 shadow-xl">
								<div className="flex items-start justify-between gap-2">
									<div className="space-y-0.5">
										<p className="text-xs font-semibold text-foreground">
											Hilfe anfordern
										</p>
										<p className="text-xs leading-relaxed text-muted-foreground">
											Deine Lehrkraft sieht sofort dein Thema und kann dir
											direkt helfen.
										</p>
									</div>
									<button
										type="button"
										aria-label="Schließen"
										onClick={() => setHelpOpen(false)}
										className="rounded-full p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
									>
										<X className="size-3.5" />
									</button>
								</div>

								{helpSent ? (
									<div className="mt-3 space-y-3">
										<div className="rounded-xl border border-[#52b89a]/40 bg-[#52b89a]/12 px-3 py-2.5 text-xs text-[#1c6b53]">
											Deine Lehrkraft wurde benachrichtigt ✓
										</div>
										<div className="flex items-center justify-between gap-2">
											<button
												type="button"
												onClick={() => setHelpSent(false)}
												className="text-xs text-muted-foreground hover:text-foreground"
											>
												Weitere Nachricht senden
											</button>
											<button
												type="button"
												onClick={() => setHelpOpen(false)}
												className="rounded-full border border-border bg-background px-3 py-1 text-xs text-foreground hover:bg-accent"
											>
												Schließen
											</button>
										</div>
									</div>
								) : (
									<form onSubmit={handleHelpSubmit} className="mt-3 space-y-3">
										<textarea
											rows={3}
											value={helpMessage}
											onChange={(e) => setHelpMessage(e.target.value)}
											placeholder="Wobei hängst du fest?"
											className="w-full resize-none rounded-xl border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-[#ed9a62]"
										/>
										{helpError ? (
											<p className="text-xs text-destructive">{helpError}</p>
										) : null}
										<div className="flex items-center justify-end gap-2">
											<button
												type="button"
												onClick={() => setHelpOpen(false)}
												className="rounded-full px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
											>
												Abbrechen
											</button>
											<button
												type="submit"
												disabled={helpSubmitting}
												className="inline-flex items-center gap-1.5 rounded-full bg-[#3cb7ba] px-3.5 py-1.5 text-xs font-medium text-[#09090b] transition-colors hover:bg-[#60d7da] disabled:opacity-50"
											>
												{helpSubmitting ? (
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

			{/* Guided Open Questions Strip — click any question to ask the AI directly */}
			{questionsDrawerOpen && hasOpenQuestions ? (
				<div
					data-testid="student-lesson-open-questions"
					className="border-b border-[#d9efef] bg-[#f4fbfb] px-4 py-2.5"
				>
					<div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2">
						<span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1f5c5f]">
							<MessageCircleQuestion className="size-3.5 text-[#297679]" />
							Frag die KI:
						</span>
						{openQuestions.map((q) => (
							<button
								key={q}
								type="button"
								onClick={() => {
									window.dispatchEvent(
										new CustomEvent("lw:ask-question", {
											detail: { chatId, question: q },
										}),
									);
									setQuestionsDrawerOpen(false);
								}}
								className="rounded-full border border-[#c7e4e5] bg-white px-3 py-1 text-left text-xs font-medium text-[#18181b] transition-colors hover:border-[#297679] hover:bg-[#ecffff]"
							>
								„{q}“
							</button>
						))}
					</div>
				</div>
			) : null}

			{/* Embedded Interactive Visual / Lab Drawer */}
			{visualDrawerOpen && hasVisuals && topic ? (
				<div
					data-testid="student-lesson-visual-drawer"
					className="border-b border-border bg-card/60 px-4 py-3"
				>
					<div className="mx-auto max-w-4xl">
						<TopicVisualPanel
							visualIds={topic.visualIds}
							subjectId={topic.subjectId}
							topicTitle={topic.title}
							defaultExpanded
							compact
						/>
					</div>
				</div>
			) : null}
		</div>
	);
}

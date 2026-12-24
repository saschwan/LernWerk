"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
	Award,
	BookOpen,
	Check,
	Compass,
	Flame,
	Loader2,
	MessageCircleQuestion,
	Network,
	RefreshCw,
	Sparkles,
} from "lucide-react";
import {
	buildSubjectCurriculumTrees,
	getSyllabusPreset,
	isTopicAssignedToStudent,
	type CurriculumTopic,
	type CurriculumTreeNode,
	type SchoolSubject,
} from "@/src/core";
import { TopBar } from "@/components/top-bar";
import { useSchool } from "@/components/school-context";
import { CurriculumTreeView } from "@/components/student/curriculum-tree-view";
import { StudentVisualModal } from "@/components/student/student-visual-modal";
import {
	computeStudentInsights,
	type StudentMilestone,
} from "@/components/student/student-insights";
import { cn } from "@/lib/utils";

type LaunchMode = "teach" | "practice";

function pickNextUnlockedNode(
	nodes: readonly CurriculumTreeNode[],
): CurriculumTreeNode | null {
	const unlocked = nodes.filter((node) => node.unlocked);
	if (unlocked.length === 0) return null;

	const active = unlocked.find(
		(node) =>
			!node.passed &&
			(node.status === "struggling" || node.status === "in_progress"),
	);
	if (active) return active;

	const recommended = unlocked.find(
		(node) => !node.passed && node.status === "recommended",
	);
	if (recommended) return recommended;

	const open = unlocked.find((node) => !node.passed);
	if (open) return open;

	return unlocked[0] ?? null;
}

export function StudentDashboard() {
	const router = useRouter();
	const {
		state,
		overview,
		loading,
		error,
		activeClass,
		activeStudent,
		refresh,
		launchTopicSession,
	} = useSchool();

	const [selectedSubjectId, setSelectedSubjectId] = useState<string>("all");
	const [scopeMode, setScopeMode] = useState<"assigned" | "all">("assigned");
	const [launchingTopicId, setLaunchingTopicId] = useState<string | null>(null);
	const [launchError, setLaunchError] = useState<string | null>(null);
	const [visualModalTopic, setVisualModalTopic] =
		useState<CurriculumTopic | null>(null);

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

	const curriculumTrees = useMemo(() => {
		if (!state || !activeStudent) return [];
		return buildSubjectCurriculumTrees({
			state,
			student: activeStudent,
			matrixRow: overview?.matrix[activeStudent.id],
		});
	}, [state, activeStudent, overview]);

	const allTreeNodes = useMemo(
		() => curriculumTrees.flatMap((tree) => tree.levels.flat()),
		[curriculumTrees],
	);

	const assignedTopicIdSet = useMemo(() => {
		if (!activeStudent) return new Set<string>();
		return new Set(
			allTreeNodes
				.filter((node) => isTopicAssignedToStudent(activeStudent, node.topic.id))
				.map((node) => node.topic.id),
		);
	}, [activeStudent, allTreeNodes]);

	const assignedNodes = useMemo(
		() => allTreeNodes.filter((n) => assignedTopicIdSet.has(n.topic.id)),
		[allTreeNodes, assignedTopicIdSet],
	);

	const activeSyllabus = useMemo(
		() => (activeClass?.syllabusId ? getSyllabusPreset(activeClass.syllabusId) ?? null : null),
		[activeClass?.syllabusId],
	);

	const nextNode = useMemo(
		() =>
			pickNextUnlockedNode(assignedNodes.length > 0 ? assignedNodes : allTreeNodes),
		[assignedNodes, allTreeNodes],
	);

	const studentSummary = useMemo(() => {
		if (!activeStudent) return null;
		return (
			overview?.students.find((s) => s.studentId === activeStudent.id) ?? null
		);
	}, [overview, activeStudent]);

	const studentInsights = useMemo(() => {
		if (!activeStudent || !state) return null;
		return computeStudentInsights(activeStudent, state, overview);
	}, [activeStudent, state, overview]);

	const latestTeacherTip = useMemo(() => {
		if (!activeStudent || activeStudent.impulses.length === 0) return null;
		const sorted = [...activeStudent.impulses].sort((a, b) =>
			b.createdAt.localeCompare(a.createdAt),
		);
		const latest = sorted[0];
		if (!latest) return null;
		const topic = topicsById.get(latest.topicId);
		return {
			id: latest.id,
			message: latest.message,
			topicTitle: topic?.title ?? null,
		};
	}, [activeStudent, topicsById]);

	const handleLaunch = useCallback(
		async (topicId: string, mode: LaunchMode, initialQuestion?: string) => {
			if (launchingTopicId) return;
			setLaunchingTopicId(topicId);
			setLaunchError(null);
			try {
				const result = await launchTopicSession({ topicId, mode });
				if (result?.chatId) {
					if (initialQuestion?.trim()) {
						const q = encodeURIComponent(initialQuestion.trim());
						const param = result.reused ? `ask=${q}` : `prompt=${q}`;
						router.push(`/chat/${result.chatId}?${param}`);
					} else {
						router.push(`/chat/${result.chatId}`);
					}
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
				setLaunchingTopicId(null);
			}
		},
		[launchTopicSession, launchingTopicId, router],
	);

	const header = (
		<TopBar>
			<div className="flex min-w-0 items-center gap-3">
				<h1 className="truncate font-title text-2xl font-bold tracking-tight text-foreground md:text-3xl">
					Mein Lernplan
				</h1>
				{activeClass ? (
					<span className="hidden rounded-full border border-border bg-card px-3 py-0.5 text-xs font-medium text-muted-foreground sm:inline-flex">
						{activeClass.name}
					</span>
				) : null}
			</div>

			<div className="ml-auto flex items-center">
				<Link
					href="/wissensgraph"
					className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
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
					<div className="mx-auto max-w-5xl space-y-8 px-6 py-8">
						<div className="h-52 animate-pulse rounded-3xl border border-border bg-card" />
						<div className="h-80 animate-pulse rounded-3xl border border-border bg-card" />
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
						<div className="space-y-4 rounded-3xl border border-border bg-card p-8 text-center">
							<h2 className="font-title text-2xl font-bold text-foreground">
								Lernplan gerade nicht erreichbar
							</h2>
							<p className="text-sm text-muted-foreground">
								Dein Lernstand konnte nicht geladen werden. Versuche es mit
								einem Klick erneut.
							</p>
							<button
								type="button"
								onClick={() => void refresh()}
								className="inline-flex items-center gap-2 rounded-full bg-[#3cb7ba] px-5 py-2.5 text-sm font-medium text-[#09090b] transition-colors hover:bg-[#60d7da]"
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
						<div className="space-y-3 rounded-3xl border border-border bg-card p-8 text-center">
							<Compass className="mx-auto size-8 text-[#297679]" />
							<h2 className="font-title text-2xl font-bold text-foreground">
								Noch kein Lernprofil aktiv
							</h2>
							<p className="text-sm text-muted-foreground">
								Sobald deine Klasse eingerichtet ist, erscheint hier dein
								persönlicher Lehrplan-Baum.
							</p>
						</div>
					</div>
				</main>
			</div>
		);
	}

	const firstName = activeStudent.name.split(/\s+/)[0] || activeStudent.name;
	const progressNodes = assignedNodes.length > 0 ? assignedNodes : allTreeNodes;
	const masteredGoals = progressNodes.reduce(
		(sum, node) => sum + node.masteredCount,
		0,
	);
	const totalGoals = progressNodes.reduce(
		(sum, node) => sum + node.goals.length,
		0,
	);
	const activeMinutes = studentSummary?.activeMinutes ?? 0;
	const weeklyGoal = Math.max(1, activeStudent.weeklyGoalMinutes || 90);
	const goalProgressPct =
		totalGoals > 0 ? Math.min(100, Math.round((masteredGoals / totalGoals) * 100)) : 0;
	const allGoalsDone = totalGoals > 0 && masteredGoals >= totalGoals;

	const isBrandNewStudent =
		masteredGoals === 0 &&
		activeMinutes === 0 &&
		!allTreeNodes.some(
			(node) =>
				node.status === "in_progress" ||
				node.status === "struggling" ||
				node.passed ||
				Boolean(node.chatId),
		);

	const heroSubtitle = isBrandNewStudent
		? activeClass
			? `Willkommen in ${activeClass.name} — deine Lehrkraft hat dir ${assignedNodes.length} Themen zugewiesen. Wähle eine offene Frage oder starte dein erstes Thema!`
			: "Willkommen — wähle dein erstes Thema oder stelle der KI eine offene Frage."
		: `Dir sind ${assignedNodes.length} von ${allTreeNodes.length} Lehrplan-Themen zugewiesen — dein nächster Schritt steht bereit.`;

	const nextIsResumable = Boolean(
		nextNode &&
			(nextNode.status === "in_progress" ||
				nextNode.status === "struggling" ||
				nextNode.passed ||
				nextNode.chatId),
	);

	const nextCtaLabel = nextNode
		? nextIsResumable
			? `Weiterlernen: ${nextNode.topic.title} →`
			: `Jetzt starten: ${nextNode.topic.title} →`
		: null;

	const visualModalSubject = visualModalTopic
		? (subjectsById.get(visualModalTopic.subjectId) ?? null)
		: null;

	return (
		<div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground">
			{header}

			<main
				data-testid="student-dashboard"
				className="flex-1 overflow-y-auto"
			>
				<div className="mx-auto max-w-5xl space-y-8 px-6 py-8">
					{/* Calm Zebis Hero Block */}
					<section className="rounded-3xl border border-border bg-card p-7 md:p-9">
						<div className="space-y-6">
							<div className="space-y-2">
								<h2 className="font-title text-3xl font-bold tracking-tight text-foreground md:text-4xl">
									Hallo {firstName}
								</h2>
								<p className="text-base text-muted-foreground">
									{heroSubtitle}
								</p>
							</div>

							{/* Compact single-row progress summary + thin sage/teal bar */}
							<div className="max-w-xl space-y-2.5">
								<div className="flex flex-wrap items-center justify-between gap-2 text-sm text-foreground/85">
									<span>
										<strong className="font-semibold text-foreground">
											{masteredGoals}
										</strong>{" "}
										von {totalGoals} Lernzielen erreicht · {activeMinutes} /{" "}
										{weeklyGoal} Min. diese Woche
									</span>
									<span className="text-xs font-medium text-muted-foreground">
										{goalProgressPct}%
									</span>
								</div>
								<div className="h-2 w-full overflow-hidden rounded-full bg-background/80">
									<div
										className="h-full rounded-full transition-all duration-300"
										style={{
											width: `${goalProgressPct}%`,
											backgroundColor: allGoalsDone ? "#52b89a" : "#3cb7ba",
										}}
									/>
								</div>
							</div>

							{/* ONE primary Zebis teal pill CTA + optional quiet visual link */}
							{nextNode && nextCtaLabel ? (
								<div className="flex flex-wrap items-center gap-4 pt-1">
									<button
										type="button"
										data-testid="student-next-step-cta"
										disabled={launchingTopicId !== null}
										onClick={() =>
											void handleLaunch(nextNode.topic.id, "teach")
										}
										className="inline-flex items-center gap-2 rounded-full bg-[#3cb7ba] px-6 py-2.5 text-sm font-medium text-[#09090b] shadow-sm transition-colors hover:bg-[#60d7da] disabled:opacity-60"
									>
										{launchingTopicId === nextNode.topic.id ? (
											<>
												<Loader2 className="size-4 animate-spin" />
												<span>Wird geöffnet…</span>
											</>
										) : (
											<span>{nextCtaLabel}</span>
										)}
									</button>

									{nextNode.visualIds.length > 0 ? (
										<button
											type="button"
											onClick={() => setVisualModalTopic(nextNode.topic)}
											className="text-sm font-medium text-[#297679] underline-offset-4 transition-colors hover:underline"
										>
											Grafik ansehen
										</button>
									) : null}
								</div>
							) : null}

							{/* Guided open questions for the student's next step */}
							{nextNode && (nextNode.topic.openQuestions?.length ?? 0) > 0 ? (
								<div
									data-testid="hero-open-questions"
									className="space-y-2 rounded-2xl border border-[#d9efef] bg-[#f4fbfb] p-4"
								>
									<p className="flex items-center gap-1.5 text-xs font-semibold text-[#1f5c5f]">
										<MessageCircleQuestion className="size-4 text-[#297679]" />
										Stelle der KI direkt eine Frage zu „{nextNode.topic.title}“:
									</p>
									<div className="flex flex-wrap gap-2">
										{nextNode.topic.openQuestions!.slice(0, 3).map((q) => (
											<button
												key={q}
												type="button"
												disabled={launchingTopicId !== null}
												onClick={() =>
													void handleLaunch(nextNode.topic.id, "teach", q)
												}
												className="rounded-xl border border-[#cde5e6] bg-white px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-[#297679] hover:bg-[#ecffff] disabled:opacity-50"
											>
												„{q}“
											</button>
										))}
									</div>
								</div>
							) : null}

							{/* Subtle warm terracotta tip pill ONLY when teacher sent an impulse */}
							{latestTeacherTip ? (
								<div
									data-testid="student-teacher-tip"
									className="inline-flex max-w-2xl items-start gap-2.5 rounded-2xl border border-[#ed9a62]/45 bg-[#ed9a62]/12 px-4 py-2.5 text-sm text-foreground"
								>
									<Sparkles className="mt-0.5 size-4 shrink-0 text-[#c96f32]" />
									<p className="leading-relaxed">
										<span className="font-semibold text-foreground">
											Tipp
											{activeClass?.teacherName
												? ` von ${activeClass.teacherName}`
												: " deiner Lehrkraft"}
											{latestTeacherTip.topicTitle
												? ` (${latestTeacherTip.topicTitle})`
												: ""}
											:{" "}
										</span>
										<span className="text-foreground/90">
											{latestTeacherTip.message}
										</span>
									</p>
								</div>
							) : null}

							{launchError ? (
								<div
									role="alert"
									className="rounded-2xl border border-[#ed9a62]/50 bg-[#ed9a62]/12 px-4 py-2.5 text-sm text-foreground"
								>
									{launchError}
								</div>
							) : null}
						</div>
					</section>

					{/* Syllabus scope switcher: My Assigned Topics vs Whole Syllabus */}
					<div className="flex flex-wrap items-center justify-between gap-3">
						<div
							role="tablist"
							aria-label="Lehrplan-Ansicht"
							className="inline-flex rounded-full border border-border bg-card p-1"
						>
							<button
								type="button"
								role="tab"
								data-testid="student-scope-assigned"
								aria-selected={scopeMode === "assigned"}
								onClick={() => setScopeMode("assigned")}
								className={cn(
									"inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
									scopeMode === "assigned"
										? "bg-[#297679] text-white"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								<span>Meine zugewiesenen Themen</span>
								<span
									className={cn(
										"rounded-full px-1.5 py-0.5 text-[11px]",
										scopeMode === "assigned"
											? "bg-white/20 text-white"
											: "bg-background text-muted-foreground",
									)}
								>
									{assignedNodes.length}
								</span>
							</button>
							<button
								type="button"
								role="tab"
								data-testid="student-scope-all"
								aria-selected={scopeMode === "all"}
								onClick={() => setScopeMode("all")}
								className={cn(
									"inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
									scopeMode === "all"
										? "bg-[#297679] text-white"
										: "text-muted-foreground hover:text-foreground",
								)}
							>
								<BookOpen className="size-3.5" />
								<span>
									Gesamter Lehrplan
									{activeSyllabus ? ` (${activeSyllabus.gradeLevel})` : ""}
								</span>
								<span
									className={cn(
										"rounded-full px-1.5 py-0.5 text-[11px]",
										scopeMode === "all"
											? "bg-white/20 text-white"
											: "bg-background text-muted-foreground",
									)}
								>
									{allTreeNodes.length}
								</span>
							</button>
						</div>

						{activeSyllabus ? (
							<span className="inline-flex items-center gap-1.5 rounded-full border border-[#3cb7ba]/35 bg-[#ecffff] px-3 py-1 text-xs font-medium text-[#1f5c5f]">
								{activeSyllabus.name}
							</span>
						) : null}
					</div>

					{/* Interactive Curriculum Tree */}
					<CurriculumTreeView
						trees={curriculumTrees}
						selectedSubjectId={selectedSubjectId}
						onSelectSubject={setSelectedSubjectId}
						onLaunchTopic={(topicId, mode) => void handleLaunch(topicId, mode)}
						onAskQuestion={(topicId, question) =>
							void handleLaunch(topicId, "teach", question)
						}
						onOpenVisual={(topic) => setVisualModalTopic(topic)}
						assignedTopicIds={assignedTopicIdSet}
						scopeMode={scopeMode}
						launchingTopicId={launchingTopicId}
					/>

					{/* Compact Strengths & Milestones Footer */}
					{studentInsights ? (
						<footer
							data-testid="student-insights-strip"
							className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border bg-card px-6 py-4"
						>
							<div className="flex flex-wrap items-center gap-2.5">
								<span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
									Meilensteine
								</span>
								<span className="rounded-full bg-background px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
									{studentInsights.earnedMilestonesCount}/
									{studentInsights.milestones.length}
								</span>
								{studentInsights.strongestSubject ? (
									<span className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1 text-xs font-medium text-foreground">
										<span
											className="size-2 rounded-full"
											style={{
												backgroundColor: `hsl(${studentInsights.strongestSubject.hue}, 58%, 46%)`,
											}}
										/>
										Stärke: {studentInsights.strongestSubject.name}
									</span>
								) : null}
							</div>

							<div className="flex flex-wrap items-center gap-2">
								{studentInsights.milestones.map(
									(milestone: StudentMilestone) => {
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
													"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
													milestone.earned
														? "border-[#52b89a]/40 bg-[#52b89a]/14 text-foreground"
														: "border-dashed border-border bg-background/60 text-muted-foreground",
												)}
											>
												<Icon
													className={cn(
														"size-3.5 shrink-0",
														milestone.earned
															? "text-[#2f8c70]"
															: "text-muted-foreground/60",
													)}
												/>
												<span>{milestone.title}</span>
												{milestone.earned ? (
													<Check className="size-3 text-[#2f8c70]" />
												) : null}
											</span>
										);
									},
								)}
							</div>
						</footer>
					) : null}
				</div>
			</main>

			<StudentVisualModal
				topic={visualModalTopic}
				subject={visualModalSubject}
				onClose={() => setVisualModalTopic(null)}
			/>
		</div>
	);
}

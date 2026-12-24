"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
	Activity,
	AlertTriangle,
	BarChart3,
	BookOpen,
	Check,
	CheckCircle2,
	Clock,
	Download,
	Flame,
	GraduationCap,
	Lightbulb,
	Network,
	RefreshCw,
	RotateCcw,
	Save,
	Search,
	ShieldAlert,
	Sliders,
	Target,
	UserPlus,
	Users,
	Webhook,
	X,
} from "lucide-react";
import { useI18n } from "@/components/i18n";
import { useSchool } from "@/components/school-context";
import { AlertAnalysisPanel } from "@/components/teacher/alert-analysis-panel";
import { CurriculumStudio } from "@/components/teacher/curriculum-studio";
import { StudentDetailDrawer } from "@/components/teacher/student-detail-drawer";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	ALERT_SEVERITY_RANK,
	buildLessonBriefingMarkdown,
	computeClassMisconceptionRadar,
	computeTopicClassMetrics,
	DEFAULT_ALERT_HOOK_CONFIG,
	type AlertHookConfig,
	type AlertSeverity,
	type StudentTopicProgress,
} from "@/src/core";

type TeacherTab = "overview" | "curriculum" | "students" | "hooks";
type StudentSort = "alerts" | "progress_asc" | "progress_desc" | "name" | "minutes";

const SEVERITY_PILL_CLASSES: Record<AlertSeverity, string> = {
	kritisch: "border-rose-500/45 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25",
	hoch: "border-orange-500/45 bg-orange-500/15 text-orange-400 hover:bg-orange-500/25",
	mittel: "border-amber-500/45 bg-amber-500/15 text-amber-400 hover:bg-amber-500/25",
	hinweis: "border-sky-500/45 bg-sky-500/15 text-sky-400 hover:bg-sky-500/25",
};

function formatMatrixCell(cell?: StudentTopicProgress): {
	text: string;
	className: string;
} {
	if (!cell) {
		return {
			text: "—",
			className: "border-border/40 bg-background/40 text-muted-foreground",
		};
	}
	if (cell.status === "completed") {
		return {
			text: "100% ✓",
			className:
				"border-emerald-500/35 bg-emerald-500/15 text-emerald-400 font-semibold hover:bg-emerald-500/25",
		};
	}
	if (cell.status === "struggling") {
		return {
			text: `⚠ ${cell.percentComplete}%`,
			className:
				"border-rose-500/40 bg-rose-500/15 text-rose-400 font-semibold hover:bg-rose-500/25",
		};
	}
	if (cell.status === "in_progress") {
		return {
			text: `${cell.percentComplete}%`,
			className:
				"border-sky-500/35 bg-sky-500/15 text-sky-400 font-medium hover:bg-sky-500/25",
		};
	}
	if (cell.status === "locked") {
		return {
			text: "—",
			className:
				"border-border/30 bg-background/25 text-muted-foreground/50 hover:bg-accent/40",
		};
	}
	return {
		text: "—",
		className:
			"border-border/50 bg-background/50 text-muted-foreground hover:bg-accent/50",
	};
}

export function TeacherDashboard() {
	const router = useRouter();
	const { t } = useI18n();
	const {
		state,
		overview,
		loading,
		error,
		activeClass,
		openAlerts,
		refresh,
		setRole,
		updateAlert,
		saveTopic,
		deleteTopic,
		updateStudent,
		sendImpulse,
		updateHookConfig,
		scanClass,
		resetDemo,
	} = useSchool();

	const [activeTab, setActiveTab] = useState<TeacherTab>("overview");
	const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
	const [scanning, setScanning] = useState(false);
	const [bannerMessage, setBannerMessage] = useState<string | null>(null);
	const [switchingToStudent, setSwitchingToStudent] = useState(false);

	// Overview heatmap subject filter
	const [heatmapSubjectId, setHeatmapSubjectId] = useState<string>("all");

	// Student tab controls & inline add-student form
	const [studentQuery, setStudentQuery] = useState("");
	const [studentSort, setStudentSort] = useState<StudentSort>("alerts");
	const [addStudentOpen, setAddStudentOpen] = useState(false);
	const [newStudentName, setNewStudentName] = useState("");
	const [newStudentNote, setNewStudentNote] = useState("");
	const [newStudentGoal, setNewStudentGoal] = useState("90");
	const [addingStudent, setAddingStudent] = useState(false);
	const [addStudentError, setAddStudentError] = useState<string | null>(null);

	// Hook rules draft
	const [hookDraft, setHookDraft] = useState<AlertHookConfig>(
		() => state?.hookConfig ?? DEFAULT_ALERT_HOOK_CONFIG,
	);
	const [savingHooks, setSavingHooks] = useState(false);
	const [hooksSaved, setHooksSaved] = useState(false);
	const [confirmReset, setConfirmReset] = useState(false);
	const [resetting, setResetting] = useState(false);

	useEffect(() => {
		if (state?.hookConfig) {
			setHookDraft(state.hookConfig);
		}
	}, [state?.hookConfig]);

	const classTopics = useMemo(() => {
		if (!state) return [];
		const cid = activeClass?.id ?? state.activeClassId;
		return state.topics
			.filter((topic) => !cid || topic.classId === cid)
			.sort((a, b) => a.order - b.order);
	}, [state, activeClass]);

	const subjectById = useMemo(
		() => new Map((state?.subjects ?? []).map((s) => [s.id, s])),
		[state?.subjects],
	);

	const visibleMatrixTopics = useMemo(() => {
		if (heatmapSubjectId === "all") return classTopics;
		return classTopics.filter((topic) => topic.subjectId === heatmapSubjectId);
	}, [classTopics, heatmapSubjectId]);

	const misconceptionClusters = useMemo(
		() => (state && overview ? computeClassMisconceptionRadar(state, overview) : []),
		[state, overview],
	);

	const topicMetrics = useMemo(
		() => (state && overview ? computeTopicClassMetrics(state, overview) : []),
		[state, overview],
	);

	const selectedStudent = useMemo(
		() => state?.students.find((s) => s.id === selectedStudentId) ?? null,
		[state?.students, selectedStudentId],
	);

	const filteredStudents = useMemo(() => {
		if (!state) return [];
		const cid = activeClass?.id ?? state.activeClassId;
		const summaryById = new Map(
			(overview?.students ?? []).map((s) => [s.studentId, s]),
		);
		const q = studentQuery.trim().toLowerCase();

		return state.students
			.filter((s) => (!cid || s.classId === cid) && (!q || s.name.toLowerCase().includes(q)))
			.map((student) => {
				const summary = summaryById.get(student.id);
				const matrixRow = overview?.matrix[student.id] ?? {};
				const cells = Object.values(matrixRow);
				const accCells = cells.filter((c) => c.accuracy !== null);
				const avgAccuracy =
					accCells.length > 0
						? Math.round(
								(accCells.reduce((sum, c) => sum + (c.accuracy ?? 0), 0) /
									accCells.length) *
									100,
							)
						: null;
				const confCells = cells.filter((c) => c.avgConfidence !== null);
				const avgConfidence =
					confCells.length > 0
						? confCells.reduce((sum, c) => sum + (c.avgConfidence ?? 0), 0) /
							confCells.length
						: null;
				return { student, summary, avgAccuracy, avgConfidence };
			})
			.sort((a, b) => {
				if (studentSort === "alerts") {
					const sevA = a.summary?.highestAlertSeverity
						? ALERT_SEVERITY_RANK[a.summary.highestAlertSeverity]
						: 0;
					const sevB = b.summary?.highestAlertSeverity
						? ALERT_SEVERITY_RANK[b.summary.highestAlertSeverity]
						: 0;
					if (sevB !== sevA) return sevB - sevA;
					const countDiff = (b.summary?.openAlertCount ?? 0) - (a.summary?.openAlertCount ?? 0);
					if (countDiff !== 0) return countDiff;
					return (a.summary?.averageProgressPercent ?? 0) - (b.summary?.averageProgressPercent ?? 0);
				}
				if (studentSort === "progress_asc") {
					return (a.summary?.averageProgressPercent ?? 0) - (b.summary?.averageProgressPercent ?? 0);
				}
				if (studentSort === "progress_desc") {
					return (b.summary?.averageProgressPercent ?? 0) - (a.summary?.averageProgressPercent ?? 0);
				}
				if (studentSort === "minutes") {
					return (b.summary?.activeMinutes ?? 0) - (a.summary?.activeMinutes ?? 0);
				}
				return a.student.name.localeCompare(b.student.name, "de");
			});
	}, [state, activeClass, overview, studentQuery, studentSort]);

	const handleScanClass = async () => {
		setScanning(true);
		setBannerMessage(null);
		try {
			const result = await scanClass();
			if (result) {
				setBannerMessage(
					`Analyse abgeschlossen: ${result.scanned} Sitzungen geprüft, ${result.alertsCreatedOrUpdated} Diagnose-Hinweise aktuell.`,
				);
			} else {
				setBannerMessage("Klassenanalyse abgeschlossen — Frühwarnungen aktualisiert.");
			}
		} finally {
			setScanning(false);
		}
	};

	const handleDownloadBriefing = () => {
		if (!state || !overview) return;
		const markdown = buildLessonBriefingMarkdown(state, overview, new Date());
		const classSlug = (overview.classId || state.activeClassId || "klasse").replace(
			/[^a-zA-Z0-9_-]+/g,
			"-",
		);
		const filename = `klassenbericht-${classSlug}.md`;
		const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = filename;
		document.body.appendChild(anchor);
		anchor.click();
		anchor.remove();
		URL.revokeObjectURL(url);
		setBannerMessage(`Klassenbericht „${filename}“ wurde heruntergeladen.`);
	};

	const handleAddStudent = async (event: React.FormEvent) => {
		event.preventDefault();
		const trimmedName = newStudentName.trim();
		if (!trimmedName) {
			setAddStudentError("Bitte gib einen Namen ein.");
			return;
		}
		const parsedGoal = Number(newStudentGoal);
		setAddingStudent(true);
		setAddStudentError(null);
		try {
			const res = await fetch("/api/school/students", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					name: trimmedName,
					classId: activeClass?.id ?? state?.activeClassId,
					teacherNote: newStudentNote.trim(),
					weeklyGoalMinutes: Number.isFinite(parsedGoal) && parsedGoal > 0 ? parsedGoal : 90,
				}),
			});
			const data = (await res.json().catch(() => null)) as {
				student?: { name: string };
				error?: string;
			} | null;
			if (!res.ok) {
				setAddStudentError(data?.error ?? "Schülerin/Schüler konnte nicht hinzugefügt werden.");
				return;
			}
			await refresh();
			setNewStudentName("");
			setNewStudentNote("");
			setNewStudentGoal("90");
			setAddStudentOpen(false);
			setBannerMessage(`„${data?.student?.name ?? trimmedName}“ wurde erfolgreich zur Klasse hinzugefügt.`);
		} catch (err) {
			setAddStudentError(
				err instanceof Error ? err.message : "Netzwerkfehler beim Hinzufügen.",
			);
		} finally {
			setAddingStudent(false);
		}
	};

	const handleSwitchToStudentView = async () => {
		setSwitchingToStudent(true);
		try {
			await setRole("student");
			router.push("/lernen");
		} finally {
			setSwitchingToStudent(false);
		}
	};

	const handleSaveHooks = async (event: React.FormEvent) => {
		event.preventDefault();
		setSavingHooks(true);
		setHooksSaved(false);
		try {
			await updateHookConfig(hookDraft);
			setHooksSaved(true);
			window.setTimeout(() => setHooksSaved(false), 3000);
		} finally {
			setSavingHooks(false);
		}
	};

	const handleResetDemo = async () => {
		setResetting(true);
		try {
			await resetDemo();
			setConfirmReset(false);
			setSelectedStudentId(null);
			setBannerMessage("Demo-Klasse wurde erfolgreich auf den Ausgangszustand zurückgesetzt.");
		} finally {
			setResetting(false);
		}
	};

	const kpis = overview?.kpis ?? {
		totalStudents: state?.students.length ?? 0,
		activeStudents: 0,
		averageProgressPercent: 0,
		openAlertsCount: openAlerts.length,
		criticalAlertsCount: openAlerts.filter((a) => a.severity === "kritisch").length,
		completedModulesCount: 0,
	};

	return (
		<div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground">
			<TopBar>
				<div className="flex min-w-0 items-center gap-2.5">
					<h1 className="shrink-0 whitespace-nowrap font-title text-2xl tracking-tight text-foreground xl:text-3xl">
						{t("teacher.cockpit")}
					</h1>
					{activeClass ? (
						<span className="hidden shrink-0 whitespace-nowrap rounded-full border border-border bg-card px-2.5 py-0.5 font-ui text-xs text-muted-foreground md:inline-flex">
							{activeClass.name}
							{activeClass.teacherName ? (
								<span className="hidden 2xl:inline"> · {activeClass.teacherName}</span>
							) : null}
						</span>
					) : null}
				</div>

				<div className="ml-auto flex shrink-0 items-center gap-1.5">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!state || !overview}
						onClick={handleDownloadBriefing}
						data-testid="download-briefing-btn"
						title="Klassen- & Unterrichtsbericht als Markdown herunterladen"
						className="font-ui text-xs"
					>
						<Download className="size-3.5" />
						<span className="hidden lg:inline">Bericht (.md)</span>
					</Button>

					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={scanning || loading}
						onClick={handleScanClass}
						title="Alle Lernsitzungen der Klasse jetzt auf Schwierigkeiten analysieren"
						className="font-ui text-xs"
					>
						<RefreshCw className={`size-3.5 ${scanning ? "animate-spin" : ""}`} />
						<span className="hidden md:inline">Analysieren</span>
					</Button>

					<Button asChild variant="outline" size="sm" className="font-ui text-xs">
						<Link href="/wissensgraph">
							<Network className="size-3.5" />
							<span className="hidden sm:inline">Wissensgraph</span>
						</Link>
					</Button>

					<Button
						type="button"
						size="sm"
						disabled={switchingToStudent}
						onClick={handleSwitchToStudentView}
						className="font-ui text-xs"
					>
						<GraduationCap className="size-3.5" />
						<span className="hidden sm:inline">Schüler-Ansicht</span>
					</Button>
				</div>
			</TopBar>

			{/* Navigation tabs */}
			<nav
				aria-label="Lehrer-Cockpit Bereiche"
				className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-card/40 px-5"
			>
				<TabButton
					testId="teacher-tab-overview"
					active={activeTab === "overview"}
					onClick={() => setActiveTab("overview")}
					icon={<ShieldAlert className="size-3.5" />}
					label="Übersicht & Frühwarnung"
					badge={kpis.openAlertsCount > 0 ? String(kpis.openAlertsCount) : undefined}
					badgeTone={kpis.criticalAlertsCount > 0 ? "danger" : "default"}
				/>
				<TabButton
					testId="teacher-tab-curriculum"
					active={activeTab === "curriculum"}
					onClick={() => setActiveTab("curriculum")}
					icon={<BookOpen className="size-3.5" />}
					label="Lernpläne & Themen"
					badge={state ? String(classTopics.length) : undefined}
				/>
				<TabButton
					testId="teacher-tab-students"
					active={activeTab === "students"}
					onClick={() => setActiveTab("students")}
					icon={<Users className="size-3.5" />}
					label="Schüler:innen"
					badge={state ? String(kpis.totalStudents) : undefined}
				/>
				<TabButton
					testId="teacher-tab-hooks"
					active={activeTab === "hooks"}
					onClick={() => setActiveTab("hooks")}
					icon={<Sliders className="size-3.5" />}
					label="Frühwarn-Regeln"
				/>
			</nav>

			{/* Main scrollable body */}
			<main className="flex-1 overflow-y-auto px-5 py-6">
				<div className="mx-auto max-w-7xl space-y-6">
					{bannerMessage ? (
						<div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 font-prose text-sm text-emerald-400">
							<span className="inline-flex items-center gap-2">
								<CheckCircle2 className="size-4 shrink-0" />
								{bannerMessage}
							</span>
							<button
								type="button"
								onClick={() => setBannerMessage(null)}
								className="font-ui text-xs hover:underline"
							>
								Schließen
							</button>
						</div>
					) : null}

					{error ? (
						<div className="rounded-lg border border-rose-500/40 bg-rose-500/12 px-4 py-3 font-prose text-sm text-rose-400">
							Fehler beim Laden der Klassendaten: {error}
						</div>
					) : null}

					{loading && !state ? (
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
							{[1, 2, 3, 4].map((n) => (
								<div
									key={n}
									className="h-24 animate-pulse rounded-lg border border-border bg-card"
								/>
							))}
						</div>
					) : null}

					{state && activeTab === "overview" ? (
						<>
							{/* 4 KPI cards */}
							<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
								<KpiCard
									icon={<Users className="size-4 text-sky-400" />}
									label="Aktive Schüler:innen"
									value={`${kpis.activeStudents} / ${kpis.totalStudents}`}
									sublabel="Mit Lernaktivität im Kurs"
								/>
								<KpiCard
									icon={<Activity className="size-4 text-emerald-400" />}
									label="Ø Klassenfortschritt"
									value={`${kpis.averageProgressPercent} %`}
									progress={kpis.averageProgressPercent}
								/>
								<KpiCard
									icon={
										<AlertTriangle
											className={`size-4 ${
												kpis.criticalAlertsCount > 0 ? "text-rose-400" : "text-amber-400"
											}`}
										/>
									}
									label="Offene Warnungen"
									value={String(kpis.openAlertsCount)}
									highlight={
										kpis.criticalAlertsCount > 0
											? `${kpis.criticalAlertsCount} kritisch`
											: kpis.openAlertsCount === 0
												? "Alles im grünen Bereich"
												: "Zur Prüfung bereit"
									}
									highlightDanger={kpis.criticalAlertsCount > 0}
								/>
								<KpiCard
									icon={<CheckCircle2 className="size-4 text-emerald-400" />}
									label="Abgeschlossene Module"
									value={String(kpis.completedModulesCount)}
									sublabel={`Über ${classTopics.length} Themen hinweg`}
								/>
							</div>

							{/* Class Progress Matrix (Heatmap) */}
							<section className="space-y-3 rounded-lg border border-border bg-card p-4">
								<div className="flex flex-wrap items-center justify-between gap-2">
									<div>
										<h2 className="font-prose text-base font-semibold text-foreground">
											Klassen-Fortschrittsmatrix
										</h2>
										<p className="font-prose text-xs text-muted-foreground">
											Klicke auf eine Zelle, um Lernprofil, Differenzierung und Tutor-Impulse zu öffnen.
										</p>
									</div>
									<div className="flex flex-wrap items-center gap-3 font-ui text-[11px] text-muted-foreground">
										<span className="inline-flex items-center gap-1">
											<span className="size-2 rounded-sm bg-emerald-500" />
											Abgeschlossen
										</span>
										<span className="inline-flex items-center gap-1">
											<span className="size-2 rounded-sm bg-sky-500" />
											In Arbeit
										</span>
										<span className="inline-flex items-center gap-1">
											<span className="size-2 rounded-sm bg-rose-500" />
											Unterstützung nötig
										</span>
									</div>
								</div>

								{/* Subject filter pills */}
								<div
									className="flex flex-wrap items-center gap-1.5"
									role="group"
									aria-label="Fächer-Filter für Fortschrittsmatrix"
								>
									<button
										type="button"
										aria-pressed={heatmapSubjectId === "all"}
										onClick={() => setHeatmapSubjectId("all")}
										className={[
											"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-ui text-xs transition-colors",
											heatmapSubjectId === "all"
												? "border-foreground/40 bg-accent font-medium text-foreground"
												: "border-border/70 bg-background/60 text-muted-foreground hover:bg-accent/60 hover:text-foreground",
										].join(" ")}
									>
										Alle Fächer
									</button>
									{state.subjects.map((subject) => {
										const active = heatmapSubjectId === subject.id;
										return (
											<button
												key={subject.id}
												type="button"
												aria-pressed={active}
												onClick={() => setHeatmapSubjectId(subject.id)}
												className={[
													"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-ui text-xs transition-colors",
													active
														? "border-foreground/40 bg-accent font-medium text-foreground"
														: "border-border/70 bg-background/60 text-muted-foreground hover:bg-accent/60 hover:text-foreground",
												].join(" ")}
											>
												<span
													className="size-2 shrink-0 rounded-full"
													style={{ backgroundColor: `hsl(${subject.hue} 70% 55%)` }}
												/>
												<span>{subject.name}</span>
											</button>
										);
									})}
								</div>

								<div className="overflow-x-auto">
									<table className="w-full border-collapse text-left">
										<thead>
											<tr className="border-b border-border">
												<th className="sticky left-0 z-10 min-w-[164px] max-w-[180px] bg-card py-2.5 pr-3 font-ui text-xs font-medium text-muted-foreground">
													Schüler:in
												</th>
												{visibleMatrixTopics.map((topic) => {
													const subject = subjectById.get(topic.subjectId);
													return (
														<th
															key={topic.id}
															className="max-w-[116px] px-1.5 py-2.5 align-bottom font-ui text-xs font-normal text-muted-foreground"
														>
															<div className="flex items-center gap-1.5">
																<span
																	className="size-2 shrink-0 rounded-full"
																	style={{
																		backgroundColor: `hsl(${subject?.hue ?? 215} 70% 55%)`,
																	}}
																/>
																<span className="truncate font-medium text-foreground/90">
																	{subject?.shortCode ?? "—"}
																</span>
															</div>
															<div
																className="mt-0.5 max-w-[116px] truncate font-prose text-xs leading-tight text-muted-foreground"
																title={topic.title}
															>
																{topic.title}
															</div>
														</th>
													);
												})}
											</tr>
										</thead>
										<tbody className="divide-y divide-border/50">
											{(overview?.students ?? []).map((stu) => (
												<tr key={stu.studentId} className="hover:bg-accent/25">
													<td className="sticky left-0 z-10 bg-card py-2.5 pr-3">
														<button
															type="button"
															onClick={() => setSelectedStudentId(stu.studentId)}
															className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-accent"
														>
															<span
																className="flex size-7 shrink-0 items-center justify-center rounded-full font-ui text-xs font-semibold text-white"
																style={{
																	backgroundColor: `hsl(${stu.avatarHue} 62% 42%)`,
																}}
															>
																{stu.initials}
															</span>
															<div className="min-w-0">
																<p className="truncate font-prose text-sm font-medium text-foreground">
																	{stu.name}
																</p>
																<p className="font-ui text-[11px] text-muted-foreground">
																	Ø {stu.averageProgressPercent}% · {stu.activeMinutes} Min.
																</p>
															</div>
														</button>
													</td>
													{visibleMatrixTopics.map((topic) => {
														const cell = overview?.matrix[stu.studentId]?.[topic.id];
														const formatted = formatMatrixCell(cell);
														return (
															<td key={topic.id} className="max-w-[116px] px-1.5 py-2">
																<button
																	type="button"
																	onClick={() => setSelectedStudentId(stu.studentId)}
																	title={`${stu.name} — ${topic.title}`}
																	className={`flex h-9 w-full items-center justify-center rounded-md border font-ui text-xs transition-colors ${formatted.className}`}
																>
																	{formatted.text}
																</button>
															</td>
														);
													})}
												</tr>
											))}
										</tbody>
									</table>
								</div>
							</section>

							{/* Fehlvorstellungs-Radar & Themen-Puls */}
							<div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
								<section
									data-testid="misconception-radar-card"
									className="space-y-3 rounded-lg border border-border bg-card p-4 xl:col-span-7"
								>
									<div className="flex items-start justify-between gap-2">
										<div>
											<h2 className="flex items-center gap-2 font-prose text-base font-semibold text-foreground">
												<Target className="size-4 text-amber-400" />
												Fehlvorstellungs-Radar
											</h2>
											<p className="font-prose text-xs text-muted-foreground">
												Häufigste Stolpersteine aus offenen und gesehenen Hinweisen — direkt nutzbar für den nächsten Tafel-Einstieg.
											</p>
										</div>
										<span className="shrink-0 rounded-full border border-border bg-background px-2.5 py-0.5 font-ui text-xs text-muted-foreground">
											{misconceptionClusters.length}{" "}
											{misconceptionClusters.length === 1 ? "Cluster" : "Cluster"}
										</span>
									</div>

									{misconceptionClusters.length === 0 ? (
										<div className="flex items-center gap-2.5 rounded-md border border-dashed border-border bg-background/40 px-4 py-6 text-sm text-muted-foreground">
											<CheckCircle2 className="size-4 shrink-0 text-emerald-400" />
											<span className="font-prose">
												Aktuell keine gehäuften Fehlvorstellungen oder Engpässe in der Klasse erkannt.
											</span>
										</div>
									) : (
										<div className="space-y-2.5">
											{misconceptionClusters.slice(0, 5).map((cluster) => (
												<div
													key={cluster.id}
													className="space-y-2 rounded-md border border-border/80 bg-background/60 p-3"
												>
													<div className="flex flex-wrap items-start justify-between gap-2">
														<div className="min-w-0">
															<div className="flex items-center gap-1.5 font-ui text-[11px] text-muted-foreground">
																<span
																	className="size-2 shrink-0 rounded-full"
																	style={{
																		backgroundColor: `hsl(${cluster.subjectHue} 70% 55%)`,
																	}}
																/>
																<span className="font-medium text-foreground/85">
																	{cluster.subjectName}
																</span>
																<span>/</span>
																<span className="truncate">{cluster.topicTitle}</span>
															</div>
															<p className="mt-0.5 font-prose text-sm font-semibold text-foreground">
																{cluster.patternTitle}
															</p>
														</div>
														<span className="shrink-0 rounded bg-card px-2 py-0.5 font-ui text-[11px] font-semibold text-foreground">
															Ø Risiko {cluster.averageRiskScore}/100
														</span>
													</div>

													<div className="flex flex-wrap items-center gap-1.5">
														{cluster.affectedStudents.map((stu) => (
															<button
																key={stu.id}
																type="button"
																onClick={() => setSelectedStudentId(stu.id)}
																className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-ui text-[11px] font-medium transition-colors ${SEVERITY_PILL_CLASSES[stu.severity]}`}
															>
																<span>{stu.name}</span>
																<span className="opacity-75">· {stu.riskScore}</span>
															</button>
														))}
													</div>

													<div className="flex items-start gap-2 rounded-md border border-border/60 bg-card/80 px-2.5 py-2">
														<Lightbulb className="mt-0.5 size-3.5 shrink-0 text-amber-400" />
														<p className="font-prose text-xs leading-relaxed text-foreground/90">
															{cluster.recommendedBoardAction}
														</p>
													</div>
												</div>
											))}
										</div>
									)}
								</section>

								<section
									data-testid="topic-pulse-card"
									className="space-y-3 rounded-lg border border-border bg-card p-4 xl:col-span-5"
								>
									<div>
										<h2 className="flex items-center gap-2 font-prose text-base font-semibold text-foreground">
											<BarChart3 className="size-4 text-sky-400" />
											Themen-Puls
										</h2>
										<p className="font-prose text-xs text-muted-foreground">
											Fortschritt, Trefferquote und aktive Zeit im Vergleich zum Zeitrichtwert.
										</p>
									</div>

									{topicMetrics.length === 0 ? (
										<p className="font-prose text-xs text-muted-foreground">
											Noch keine Themen im Lernplan hinterlegt.
										</p>
									) : (
										<div className="space-y-2">
											{topicMetrics.map((metric) => {
												const overBudget =
													metric.averageActiveMinutes >
													Math.round(metric.estimatedMinutes * 1.25);
												return (
													<div
														key={metric.topicId}
														className="space-y-1.5 rounded-md border border-border/70 bg-background/60 px-3 py-2"
													>
														<div className="flex items-center justify-between gap-2">
															<div className="flex min-w-0 items-center gap-1.5">
																<span
																	className="size-2 shrink-0 rounded-full"
																	style={{
																		backgroundColor: `hsl(${metric.subjectHue} 70% 55%)`,
																	}}
																/>
																<span
																	className="truncate font-prose text-xs font-medium text-foreground"
																	title={`${metric.subjectName}: ${metric.topicTitle}`}
																>
																	{metric.topicTitle}
																</span>
															</div>
															<span className="shrink-0 font-ui text-xs font-semibold text-foreground">
																{metric.averageProgressPercent}%
															</span>
														</div>

														<div className="h-1.5 w-full overflow-hidden rounded-full bg-card">
															<div
																className="h-full rounded-full bg-emerald-500"
																style={{
																	width: `${Math.max(0, Math.min(100, metric.averageProgressPercent))}%`,
																}}
															/>
														</div>

														<div className="flex flex-wrap items-center justify-between gap-2 font-ui text-[11px] text-muted-foreground">
															<span>
																{metric.completedCount}/{metric.startedCount} fertig
																{metric.strugglingCount > 0 ? (
																	<span className="ml-1.5 text-rose-400">
																		· {metric.strugglingCount} Hilfe nötig
																	</span>
																) : null}
															</span>
															<div className="flex items-center gap-2">
																{metric.averageAccuracy !== null ? (
																	<span>
																		Treffer: {Math.round(metric.averageAccuracy * 100)}%
																	</span>
																) : null}
																<span className={overBudget ? "font-medium text-amber-400" : ""}>
																	{metric.averageActiveMinutes}/{metric.estimatedMinutes} Min.
																</span>
															</div>
														</div>
													</div>
												);
											})}
										</div>
									)}
								</section>
							</div>

							{/* Early Warning System */}
							<section className="space-y-3">
								<div>
									<h2 className="font-prose text-lg font-semibold text-foreground">
										Frühwarnsystem: Schwierigkeiten & langsamer Fortschritt
									</h2>
									<p className="font-prose text-sm text-muted-foreground">
										Automatische Diagnose aus Quiz-Antworten, Sicherheitseinschätzungen, Stagnation und Rückfragen.
									</p>
								</div>
								<AlertAnalysisPanel
									alerts={state.alerts}
									students={state.students}
									topics={state.topics}
									subjects={state.subjects}
									onInspectStudent={(id) => setSelectedStudentId(id)}
									onUpdateAlert={updateAlert}
								/>
							</section>
						</>
					) : null}

					{state && activeTab === "curriculum" ? (
						<CurriculumStudio
							state={state}
							onSaveTopic={saveTopic}
							onDeleteTopic={deleteTopic}
						/>
					) : null}

					{state && activeTab === "students" ? (
						<section className="space-y-4">
							<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
								<div className="relative w-full max-w-xs">
									<Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
									<Input
										value={studentQuery}
										onChange={(e) => setStudentQuery(e.target.value)}
										placeholder="Schüler:in suchen…"
										className="bg-background pl-9 font-prose text-sm"
									/>
								</div>

								<div className="flex flex-wrap items-center gap-2">
									<label className="inline-flex items-center gap-2 font-ui text-xs text-muted-foreground">
										<span>Sortieren:</span>
										<select
											value={studentSort}
											onChange={(e) => setStudentSort(e.target.value as StudentSort)}
											className="h-9 rounded-md border border-input bg-background px-3 font-ui text-xs text-foreground"
										>
											<option value="alerts">Warnungen zuerst</option>
											<option value="progress_asc">Fortschritt aufsteigend</option>
											<option value="progress_desc">Fortschritt absteigend</option>
											<option value="minutes">Aktive Lernzeit</option>
											<option value="name">Name (A–Z)</option>
										</select>
									</label>

									<Button
										type="button"
										size="sm"
										data-testid="toggle-add-student-btn"
										onClick={() => {
											setAddStudentOpen((prev) => !prev);
											setAddStudentError(null);
										}}
										className="font-ui text-xs"
									>
										<UserPlus className="size-3.5" />
										+ Schüler:in hinzufügen
									</Button>
								</div>
							</div>

							{addStudentOpen ? (
								<form
									onSubmit={handleAddStudent}
									data-testid="add-student-form"
									className="space-y-3 rounded-lg border border-border bg-card p-4"
								>
									<div className="flex items-center justify-between gap-2">
										<div>
											<h3 className="font-prose text-sm font-semibold text-foreground">
												Neue Schülerin / Neuen Schüler zur Klasse hinzufügen
											</h3>
											<p className="font-prose text-xs text-muted-foreground">
												Erscheint sofort in der Fortschrittsmatrix, im Klassenbericht und in der Schüler-Auswahl.
											</p>
										</div>
										<button
											type="button"
											onClick={() => setAddStudentOpen(false)}
											aria-label="Formular schließen"
											className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
										>
											<X className="size-4" />
										</button>
									</div>

									<div className="grid grid-cols-1 gap-3 md:grid-cols-12">
										<div className="space-y-1 md:col-span-4">
											<label
												htmlFor="new-student-name"
												className="block font-ui text-xs font-medium text-foreground"
											>
												Name *
											</label>
											<Input
												id="new-student-name"
												value={newStudentName}
												onChange={(e) => setNewStudentName(e.target.value)}
												placeholder="z. B. Lukas Bergmann"
												required
												className="bg-background font-prose text-sm"
											/>
										</div>

										<div className="space-y-1 md:col-span-6">
											<label
												htmlFor="new-student-note"
												className="block font-ui text-xs font-medium text-foreground"
											>
												Lernprofil / Lehrkraft-Hinweis (optional)
											</label>
											<Input
												id="new-student-note"
												value={newStudentNote}
												onChange={(e) => setNewStudentNote(e.target.value)}
												placeholder="z. B. Stärken in Geometrie, braucht mehr Zeit bei Textaufgaben"
												className="bg-background font-prose text-sm"
											/>
										</div>

										<div className="space-y-1 md:col-span-2">
											<label
												htmlFor="new-student-goal"
												className="block font-ui text-xs font-medium text-foreground"
											>
												Wochenziel (Min.)
											</label>
											<Input
												id="new-student-goal"
												type="number"
												min={10}
												max={600}
												step={5}
												value={newStudentGoal}
												onChange={(e) => setNewStudentGoal(e.target.value)}
												className="bg-background font-ui text-xs"
											/>
										</div>
									</div>

									{addStudentError ? (
										<p className="font-prose text-xs text-rose-400">{addStudentError}</p>
									) : null}

									<div className="flex items-center justify-end gap-2">
										<Button
											type="button"
											variant="ghost"
											size="sm"
											onClick={() => setAddStudentOpen(false)}
											className="font-ui text-xs"
										>
											Abbrechen
										</Button>
										<Button
											type="submit"
											size="sm"
											disabled={addingStudent || !newStudentName.trim()}
											className="font-ui text-xs"
										>
											<UserPlus className="size-3.5" />
											{addingStudent ? "Füge hinzu…" : "Zur Klasse hinzufügen"}
										</Button>
									</div>
								</form>
							) : null}

							<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
								{filteredStudents.map(({ student, summary, avgAccuracy, avgConfidence }) => (
									<div
										key={student.id}
										className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-4"
									>
										<div className="space-y-3">
											<div className="flex items-start justify-between gap-3">
												<div className="flex items-center gap-3 min-w-0">
													<div
														className="flex size-10 shrink-0 items-center justify-center rounded-full font-ui text-sm font-bold text-white"
														style={{
															backgroundColor: `hsl(${student.avatarHue} 62% 42%)`,
														}}
													>
														{student.initials}
													</div>
													<div className="min-w-0">
														<p className="truncate font-prose text-base font-semibold text-foreground">
															{student.name}
														</p>
														<p className="flex items-center gap-2 font-ui text-xs text-muted-foreground">
															<span className="inline-flex items-center gap-1 text-amber-400">
																<Flame className="size-3" />
																{student.streakDays}d
															</span>
															<span>·</span>
															<span className="inline-flex items-center gap-1">
																<Clock className="size-3" />
																{summary?.activeMinutes ?? 0} / {student.weeklyGoalMinutes} Min.
															</span>
														</p>
													</div>
												</div>

												{summary && summary.openAlertCount > 0 ? (
													<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 font-ui text-xs font-medium text-rose-400">
														<AlertTriangle className="size-3" />
														{summary.openAlertCount}
													</span>
												) : (
													<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-ui text-xs text-emerald-400">
														Stabil
													</span>
												)}
											</div>

											{/* Progress bar */}
											<div className="space-y-1">
												<div className="flex items-center justify-between font-ui text-xs">
													<span className="text-muted-foreground">Lernplan-Fortschritt</span>
													<span className="font-semibold text-foreground">
														{summary?.averageProgressPercent ?? 0} %
													</span>
												</div>
												<div className="h-2 w-full overflow-hidden rounded-full bg-background">
													<div
														className="h-full rounded-full bg-emerald-500"
														style={{
															width: `${Math.min(100, summary?.averageProgressPercent ?? 0)}%`,
														}}
													/>
												</div>
											</div>

											{/* Metrics grid */}
											<div className="grid grid-cols-3 gap-2 rounded-md border border-border/70 bg-background/60 p-2.5 text-center">
												<div>
													<p className="font-ui text-[10px] text-muted-foreground">Trefferquote</p>
													<p className="mt-0.5 font-ui text-xs font-semibold text-foreground">
														{avgAccuracy !== null ? `${avgAccuracy} %` : "—"}
													</p>
												</div>
												<div>
													<p className="font-ui text-[10px] text-muted-foreground">Sicherheit</p>
													<p className="mt-0.5 font-ui text-xs font-semibold text-foreground">
														{avgConfidence !== null
															? `${avgConfidence.toFixed(1).replace(".", ",")}/5`
															: "—"}
													</p>
												</div>
												<div>
													<p className="font-ui text-[10px] text-muted-foreground">Module</p>
													<p className="mt-0.5 font-ui text-xs font-semibold text-foreground">
														{summary?.completedTopics ?? 0}/{classTopics.length}
													</p>
												</div>
											</div>

											{student.teacherNote ? (
												<p className="line-clamp-2 font-prose text-xs text-muted-foreground">
													Notiz: {student.teacherNote}
												</p>
											) : null}
										</div>

										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() => setSelectedStudentId(student.id)}
											className="w-full font-ui text-xs"
										>
											Details & Steuerung
										</Button>
									</div>
								))}
							</div>
						</section>
					) : null}

					{state && activeTab === "hooks" ? (
						<form
							onSubmit={handleSaveHooks}
							className="space-y-6 rounded-lg border border-border bg-card p-5"
						>
							<div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
								<div>
									<h2 className="font-prose text-lg font-semibold text-foreground">
										Frühwarn-Regeln (Hook-Konfiguration)
									</h2>
									<p className="font-prose text-sm text-muted-foreground">
										Lege fest, ab welchen Lernsignalen der Diagnose-Hook automatisch eine Warnung für dich auslöst.
									</p>
								</div>

								<button
									type="button"
									role="switch"
									aria-checked={hookDraft.enabled}
									onClick={() =>
										setHookDraft((prev) => ({ ...prev, enabled: !prev.enabled }))
									}
									className="inline-flex items-center gap-3 rounded-lg border border-border bg-background px-3.5 py-2"
								>
									<span className="font-prose text-sm font-medium text-foreground">
										Automatische Analyse nach jeder Lernsitzung aktiv
									</span>
									<span
										className={[
											"relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
											hookDraft.enabled
												? "border-emerald-500/60 bg-emerald-500/30"
												: "border-border bg-card",
										].join(" ")}
									>
										<span
											className={[
												"inline-block size-4 rounded-full bg-foreground transition-transform",
												hookDraft.enabled ? "translate-x-5.5" : "translate-x-1",
											].join(" ")}
										/>
									</span>
								</button>
							</div>

							<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
								<RuleSliderCard
									id="hook-wrong-streak"
									label="Fehler-Serie"
									description="Anzahl falscher Antworten in Folge bis zum Auslösen."
									value={hookDraft.wrongAnswerStreakThreshold}
									displayValue={`${hookDraft.wrongAnswerStreakThreshold}× in Folge`}
									min={1}
									max={10}
									step={1}
									onChange={(val) =>
										setHookDraft((prev) => ({
											...prev,
											wrongAnswerStreakThreshold: Math.round(val),
										}))
									}
								/>

								<RuleSliderCard
									id="hook-accuracy"
									label="Genauigkeitsschwelle %"
									description="Unterhalb dieser Trefferquote (ab 3 Aufgaben) wird gewarnt."
									value={Math.round(hookDraft.lowAccuracyThreshold * 100)}
									displayValue={`${Math.round(hookDraft.lowAccuracyThreshold * 100)} %`}
									min={5}
									max={95}
									step={5}
									onChange={(val) =>
										setHookDraft((prev) => ({
											...prev,
											lowAccuracyThreshold: Math.round(val) / 100,
										}))
									}
								/>

								<RuleSliderCard
									id="hook-confidence"
									label="Konfidenzschwelle (1–5)"
									description="Warnung bei dauerhaft geringer Selbsteinschätzung."
									value={hookDraft.lowConfidenceThreshold}
									displayValue={`${hookDraft.lowConfidenceThreshold.toFixed(1).replace(".", ",")} / 5`}
									min={1}
									max={5}
									step={0.1}
									onChange={(val) =>
										setHookDraft((prev) => ({
											...prev,
											lowConfidenceThreshold: Math.round(val * 10) / 10,
										}))
									}
								/>

								<RuleSliderCard
									id="hook-stagnation"
									label="Stagnation auf Lernknoten"
									description="Anzahl der Prüfungen am selben Lernschritt ohne Abschluss."
									value={hookDraft.nodeStagnationChecks}
									displayValue={`${hookDraft.nodeStagnationChecks} Checks`}
									min={2}
									max={15}
									step={1}
									onChange={(val) =>
										setHookDraft((prev) => ({
											...prev,
											nodeStagnationChecks: Math.round(val),
										}))
									}
								/>

								<RuleSliderCard
									id="hook-slow-progress"
									label="Zeitfaktor langsamer Fortschritt"
									description="Multiplikator auf die geschätzte Themenzeit bei geringem Fortschritt."
									value={hookDraft.slowProgressMinutesMultiplier}
									displayValue={`${hookDraft.slowProgressMinutesMultiplier.toFixed(1).replace(".", ",")}×`}
									min={1}
									max={5}
									step={0.1}
									onChange={(val) =>
										setHookDraft((prev) => ({
											...prev,
											slowProgressMinutesMultiplier: Math.round(val * 10) / 10,
										}))
									}
								/>

								<RuleSliderCard
									id="hook-side-questions"
									label="Rückfrage-Häufung"
									description="Anzahl von Klärungsfragen in Neben-Threads pro Sitzung."
									value={hookDraft.sideQuestionBurstThreshold}
									displayValue={`${hookDraft.sideQuestionBurstThreshold} Rückfragen`}
									min={1}
									max={20}
									step={1}
									onChange={(val) =>
										setHookDraft((prev) => ({
											...prev,
											sideQuestionBurstThreshold: Math.round(val),
										}))
									}
								/>

								<RuleSliderCard
									id="hook-dismissed"
									label="Übersprungene Fragen"
									description="Anzahl abgebrochener oder übersprungener Verständnisfragen."
									value={hookDraft.dismissedQuestionsThreshold}
									displayValue={`${hookDraft.dismissedQuestionsThreshold}×`}
									min={1}
									max={10}
									step={1}
									onChange={(val) =>
										setHookDraft((prev) => ({
											...prev,
											dismissedQuestionsThreshold: Math.round(val),
										}))
									}
								/>

								<div className="space-y-2 rounded-lg border border-border bg-background/60 p-4">
									<label
										htmlFor="hook-webhook"
										className="flex items-center gap-1.5 font-ui text-xs font-medium text-foreground"
									>
										<Webhook className="size-3.5 text-muted-foreground" />
										Externer Webhook (URL, optional)
									</label>
									<Input
										id="hook-webhook"
										type="url"
										value={hookDraft.webhookUrl}
										onChange={(e) =>
											setHookDraft((prev) => ({
												...prev,
												webhookUrl: e.target.value,
											}))
										}
										placeholder="https://lms.schule.de/api/hooks/lernwerk"
										className="bg-card font-ui text-xs"
									/>
									<p className="font-prose text-xs text-muted-foreground">
										Optionaler POST-Webhook für Schul-LMS, Slack oder Microsoft Teams bei neuen Frühwarnungen.
									</p>
								</div>
							</div>

							{/* Action footer */}
							<div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
								<div className="flex flex-wrap items-center gap-2">
									<Button
										type="submit"
										disabled={savingHooks}
										className="font-ui text-xs"
									>
										<Save className="size-3.5" />
										{savingHooks ? "Speichere…" : "Regeln speichern"}
									</Button>

									<Button
										type="button"
										variant="outline"
										disabled={scanning}
										onClick={handleScanClass}
										className="font-ui text-xs"
									>
										<RefreshCw className={`size-3.5 ${scanning ? "animate-spin" : ""}`} />
										Alle Sitzungen jetzt analysieren
									</Button>

									{hooksSaved ? (
										<span className="inline-flex items-center gap-1 font-ui text-xs text-emerald-400">
											<Check className="size-3.5" />
											Regeln gespeichert
										</span>
									) : null}
								</div>

								<div>
									{confirmReset ? (
										<div className="flex items-center gap-2">
											<span className="font-ui text-xs text-rose-400">
												Demo-Daten zurücksetzen?
											</span>
											<Button
												type="button"
												variant="destructive"
												size="sm"
												disabled={resetting}
												onClick={handleResetDemo}
												className="font-ui text-xs"
											>
												{resetting ? "Setze zurück…" : "Ja, zurücksetzen"}
											</Button>
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() => setConfirmReset(false)}
												className="font-ui text-xs"
											>
												Abbrechen
											</Button>
										</div>
									) : (
										<Button
											type="button"
											variant="ghost"
											size="sm"
											onClick={() => setConfirmReset(true)}
											className="font-ui text-xs text-muted-foreground hover:text-foreground"
										>
											<RotateCcw className="size-3.5" />
											Demo-Klasse zurücksetzen
										</Button>
									)}
								</div>
							</div>
						</form>
					) : null}
				</div>
			</main>

			{state ? (
				<StudentDetailDrawer
					student={selectedStudent}
					state={state}
					overview={overview}
					onClose={() => setSelectedStudentId(null)}
					onUpdateStudent={updateStudent}
					onSendImpulse={sendImpulse}
				/>
			) : null}
		</div>
	);
}

function TabButton({
	testId,
	active,
	onClick,
	icon,
	label,
	badge,
	badgeTone = "default",
}: {
	testId: string;
	active: boolean;
	onClick: () => void;
	icon: React.ReactNode;
	label: string;
	badge?: string;
	badgeTone?: "default" | "danger";
}) {
	return (
		<button
			type="button"
			data-testid={testId}
			onClick={onClick}
			className={[
				"relative inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-3 font-ui text-xs transition-colors",
				active
					? "border-foreground text-foreground font-medium"
					: "border-transparent text-muted-foreground hover:text-foreground",
			].join(" ")}
		>
			{icon}
			<span>{label}</span>
			{badge !== undefined ? (
				<span
					className={[
						"rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold",
						badgeTone === "danger"
							? "bg-rose-500/20 text-rose-400"
							: "bg-accent text-foreground",
					].join(" ")}
				>
					{badge}
				</span>
			) : null}
		</button>
	);
}

function KpiCard({
	icon,
	label,
	value,
	sublabel,
	progress,
	highlight,
	highlightDanger,
}: {
	icon: React.ReactNode;
	label: string;
	value: string;
	sublabel?: string;
	progress?: number;
	highlight?: string;
	highlightDanger?: boolean;
}) {
	return (
		<div className="rounded-lg border border-border bg-card p-4">
			<div className="flex items-center justify-between gap-2">
				<span className="font-ui text-xs text-muted-foreground">{label}</span>
				{icon}
			</div>
			<p className="mt-2 font-ui text-2xl font-semibold tracking-tight text-foreground">
				{value}
			</p>
			{typeof progress === "number" ? (
				<div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-background">
					<div
						className="h-full rounded-full bg-emerald-500"
						style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
					/>
				</div>
			) : null}
			{highlight ? (
				<p
					className={`mt-1.5 font-ui text-xs ${
						highlightDanger ? "font-medium text-rose-400" : "text-muted-foreground"
					}`}
				>
					{highlight}
				</p>
			) : sublabel ? (
				<p className="mt-1.5 font-prose text-xs text-muted-foreground">{sublabel}</p>
			) : null}
		</div>
	);
}

function RuleSliderCard({
	id,
	label,
	description,
	value,
	displayValue,
	min,
	max,
	step,
	onChange,
}: {
	id: string;
	label: string;
	description: string;
	value: number;
	displayValue: string;
	min: number;
	max: number;
	step: number;
	onChange: (next: number) => void;
}) {
	return (
		<div className="space-y-2 rounded-lg border border-border bg-background/60 p-4">
			<div className="flex items-center justify-between gap-2">
				<label htmlFor={id} className="font-ui text-xs font-medium text-foreground">
					{label}
				</label>
				<span className="rounded border border-border bg-card px-2 py-0.5 font-ui text-xs font-semibold text-foreground">
					{displayValue}
				</span>
			</div>
			<p className="font-prose text-xs text-muted-foreground">{description}</p>
			<div className="flex items-center gap-3 pt-1">
				<input
					id={id}
					type="range"
					min={min}
					max={max}
					step={step}
					value={value}
					onChange={(e) => onChange(Number(e.target.value))}
					className="h-1.5 flex-1 cursor-pointer accent-foreground"
				/>
				<Input
					type="number"
					aria-label={label}
					min={min}
					max={max}
					step={step}
					value={value}
					onChange={(e) => {
						const parsed = Number(e.target.value);
						if (Number.isFinite(parsed)) {
							onChange(Math.max(min, Math.min(max, parsed)));
						}
					}}
					className="h-8 w-20 bg-card text-right font-ui text-xs"
				/>
			</div>
		</div>
	);
}

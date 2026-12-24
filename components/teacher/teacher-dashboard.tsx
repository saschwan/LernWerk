"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	AlertTriangle,
	ArrowRight,
	BookOpen,
	Check,
	CheckCircle2,
	ChevronDown,
	Download,
	FolderPlus,
	Lightbulb,
	Network,
	Plus,
	RefreshCw,
	RotateCcw,
	Save,
	Search,
	Sliders,
	Sparkles,
	Target,
	UserPlus,
	Users,
	Webhook,
	X,
} from "lucide-react";
import { useSchool } from "@/components/school-context";
import { CurriculumStudio } from "@/components/teacher/curriculum-studio";
import { StudentDetailDrawer } from "@/components/teacher/student-detail-drawer";
import { WarningsSideRail } from "@/components/teacher/warnings-side-rail";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	ALERT_SEVERITY_RANK,
	buildLessonBriefingMarkdown,
	computeClassMisconceptionRadar,
	DEFAULT_ALERT_HOOK_CONFIG,
	deriveMasteredGoalIds,
	deriveTopicGoals,
	getSyllabusPreset,
	isTopicAssignedToStudent,
	SWISS_SYLLABUS_PRESETS,
	type AlertHookConfig,
	type AlertSeverity,
	type AuthUser,
	type SchoolClass,
	type StudentTopicProgress,
} from "@/src/core";

type TeacherTab = "overview" | "curriculum" | "classes";

type ExtendedSchoolContext = ReturnType<typeof useSchool> & {
	authUser?: AuthUser | null;
	createClass?: (input: {
		name: string;
		schoolType?: string;
		gradeLevel?: string;
		teacherName?: string;
		subjectIds?: string[];
	}) => Promise<SchoolClass | null>;
	logout?: () => Promise<void>;
};

const SEVERITY_CHIP_CLASSES: Record<AlertSeverity, string> = {
	kritisch: "border-[#e4706e]/45 bg-[#fff3f3] text-[#a62d2b] hover:bg-[#ffe5e5]",
	hoch: "border-[#ed9a62]/45 bg-[#fff1e8] text-[#9a4d17] hover:bg-[#ffe3d0]",
	mittel: "border-[#ed9a62]/35 bg-[#fff7f1] text-[#8a5111] hover:bg-[#ffebdc]",
	hinweis: "border-[#3cb7ba]/45 bg-[#ecffff] text-[#1f5c5f] hover:bg-[#d8f7f7]",
};

function deriveStudentUsernameHint(name: string): string {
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

function formatMatrixCell(cell?: StudentTopicProgress): {
	text: string;
	className: string;
} {
	if (!cell) {
		return {
			text: "—",
			className: "border-border/60 bg-card/40 text-muted-foreground",
		};
	}
	if (cell.status === "completed") {
		return {
			text: "100% ✓",
			className:
				"border-[#52b89a]/45 bg-[#ecf7f4] text-[#1c6b53] font-semibold hover:bg-[#ddf1eb]",
		};
	}
	if (cell.status === "struggling") {
		return {
			text: `⚠ ${cell.percentComplete}%`,
			className:
				"border-[#e4706e]/45 bg-[#fff3f3] text-[#a62d2b] font-semibold hover:bg-[#ffe5e5]",
		};
	}
	if (cell.status === "in_progress") {
		return {
			text: `${cell.percentComplete}%`,
			className:
				"border-[#3cb7ba]/45 bg-[#ecffff] text-[#1f5c5f] font-medium hover:bg-[#d8f7f7]",
		};
	}
	if (cell.status === "locked") {
		return {
			text: "—",
			className:
				"border-border/40 bg-card/30 text-muted-foreground/50 hover:bg-card",
		};
	}
	return {
		text: "—",
		className: "border-border/60 bg-background text-muted-foreground hover:bg-card",
	};
}

export function TeacherDashboard() {
	const school = useSchool() as ExtendedSchoolContext;
	const {
		state,
		overview,
		loading,
		error,
		activeClass,
		authUser,
		setActiveClass,
		refresh,
		updateAlert,
		saveTopic,
		deleteTopic,
		updateStudent,
		applySyllabus,
		assignTopicToClass,
		sendImpulse,
		updateHookConfig,
		scanClass,
		resetDemo,
		createClass,
	} = school;

	const [applyingSyllabusId, setApplyingSyllabusId] = useState<string | null>(null);
	const activeSyllabus = useMemo(
		() => (activeClass?.syllabusId ? getSyllabusPreset(activeClass.syllabusId) ?? null : null),
		[activeClass?.syllabusId],
	);

	const handleApplySyllabus = async (syllabusId: string) => {
		if (!activeClass) return;
		setApplyingSyllabusId(syllabusId);
		try {
			const ok = await applySyllabus(activeClass.id, syllabusId);
			if (ok) {
				const preset = getSyllabusPreset(syllabusId);
				setBannerMessage(
					`Lehrplan „${preset?.name ?? syllabusId}“ für ${activeClass.name} geladen.`,
				);
			}
		} finally {
			setApplyingSyllabusId(null);
		}
	};

	const [activeTab, setActiveTab] = useState<TeacherTab>("overview");
	const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
	const [bannerMessage, setBannerMessage] = useState<string | null>(null);

	// TopBar Actions dropdown + modals
	const [actionsOpen, setActionsOpen] = useState(false);
	const actionsRef = useRef<HTMLDivElement>(null);
	const [scanning, setScanning] = useState(false);
	const [hooksModalOpen, setHooksModalOpen] = useState(false);
	const [resetModalOpen, setResetModalOpen] = useState(false);
	const [resetting, setResetting] = useState(false);

	// Overview matrix subject filter
	const [matrixSubjectId, setMatrixSubjectId] = useState<string>("all");

	// Classes tab — create class inline form
	const [addClassOpen, setAddClassOpen] = useState(false);
	const [newClassName, setNewClassName] = useState("");
	const [newClassType, setNewClassType] = useState("Sekundarschule");
	const [newClassGrade, setNewClassGrade] = useState("8. Klasse");
	const [addingClass, setAddingClass] = useState(false);
	const [addClassError, setAddClassError] = useState<string | null>(null);

	// Classes tab — student search & add student inline form
	const [studentQuery, setStudentQuery] = useState("");
	const [addStudentOpen, setAddStudentOpen] = useState(false);
	const [newStudentName, setNewStudentName] = useState("");
	const [newStudentNote, setNewStudentNote] = useState("");
	const [newStudentGoal, setNewStudentGoal] = useState("90");
	const [addingStudent, setAddingStudent] = useState(false);
	const [addStudentError, setAddStudentError] = useState<string | null>(null);
	const [createdStudentCredentials, setCreatedStudentCredentials] = useState<{
		name: string;
		username: string;
		pin: string;
	} | null>(null);

	// Hook rules draft
	const [hookDraft, setHookDraft] = useState<AlertHookConfig>(
		() => state?.hookConfig ?? DEFAULT_ALERT_HOOK_CONFIG,
	);
	const [savingHooks, setSavingHooks] = useState(false);

	useEffect(() => {
		if (state?.hookConfig) {
			setHookDraft(state.hookConfig);
		}
	}, [state?.hookConfig]);

	// Close Actions menu on outside click or Escape
	useEffect(() => {
		if (!actionsOpen) return;
		const onClickOutside = (event: MouseEvent) => {
			if (actionsRef.current && !actionsRef.current.contains(event.target as Node)) {
				setActionsOpen(false);
			}
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") setActionsOpen(false);
		};
		window.addEventListener("mousedown", onClickOutside);
		window.addEventListener("keydown", onKeyDown);
		return () => {
			window.removeEventListener("mousedown", onClickOutside);
			window.removeEventListener("keydown", onKeyDown);
		};
	}, [actionsOpen]);

	const activeClassId = activeClass?.id ?? state?.activeClassId ?? "";

	const studentCountByClass = useMemo(() => {
		const map = new Map<string, number>();
		for (const stu of state?.students ?? []) {
			map.set(stu.classId, (map.get(stu.classId) ?? 0) + 1);
		}
		return map;
	}, [state?.students]);

	const topicCountByClass = useMemo(() => {
		const map = new Map<string, number>();
		for (const top of state?.topics ?? []) {
			map.set(top.classId, (map.get(top.classId) ?? 0) + 1);
		}
		return map;
	}, [state?.topics]);

	const classStudents = useMemo(() => {
		if (!state) return [];
		return state.students.filter((s) => !activeClassId || s.classId === activeClassId);
	}, [state, activeClassId]);

	const classStudentIdSet = useMemo(
		() => new Set(classStudents.map((s) => s.id)),
		[classStudents],
	);

	const classTopics = useMemo(() => {
		if (!state) return [];
		return state.topics
			.filter((t) => !activeClassId || t.classId === activeClassId)
			.sort((a, b) => a.order - b.order);
	}, [state, activeClassId]);

	const classAlerts = useMemo(() => {
		if (!state) return [];
		return state.alerts.filter((a) => classStudentIdSet.has(a.studentId));
	}, [state, classStudentIdSet]);

	const classOpenAlerts = useMemo(
		() => classAlerts.filter((a) => a.status === "open"),
		[classAlerts],
	);

	const subjectById = useMemo(
		() => new Map((state?.subjects ?? []).map((s) => [s.id, s])),
		[state?.subjects],
	);

	// Subjects present in this class for cleaner matrix filters
	const classSubjects = useMemo(() => {
		if (!state) return [];
		const used = new Set(classTopics.map((t) => t.subjectId));
		const filtered = state.subjects.filter((s) => used.has(s.id));
		return filtered.length > 0 ? filtered : state.subjects;
	}, [state, classTopics]);

	const visibleMatrixTopics = useMemo(() => {
		if (matrixSubjectId === "all") return classTopics;
		return classTopics.filter((t) => t.subjectId === matrixSubjectId);
	}, [classTopics, matrixSubjectId]);

	// Total achieved curriculum goals across the active class
	const goalPulse = useMemo(() => {
		let mastered = 0;
		let total = 0;
		for (const stu of classStudents) {
			const row = overview?.matrix[stu.id] ?? {};
			for (const topic of classTopics) {
				const goals = deriveTopicGoals(topic);
				total += goals.length;
				const progress = row[topic.id];
				const override = stu.topicOverrides[topic.id];
				if (progress) {
					mastered += deriveMasteredGoalIds({
						topic,
						goals,
						progress,
						override,
					}).length;
				} else if (override?.completedGoalIds?.length) {
					const valid = new Set(goals.map((g) => g.id));
					mastered += override.completedGoalIds.filter((id) => valid.has(id)).length;
				}
			}
		}
		return { mastered, total };
	}, [classStudents, classTopics, overview]);

	const misconceptionClusters = useMemo(
		() => (state && overview ? computeClassMisconceptionRadar(state, overview) : []),
		[state, overview],
	);

	const selectedStudent = useMemo(
		() => state?.students.find((s) => s.id === selectedStudentId) ?? null,
		[state?.students, selectedStudentId],
	);

	// Count active threads per student
	const threadCountByStudent = useMemo(() => {
		const counts = new Map<string, Set<string>>();
		if (!state) return new Map<string, number>();
		for (const link of Object.values(state.sessionLinks)) {
			const set = counts.get(link.studentId) ?? new Set<string>();
			set.add(link.chatId);
			counts.set(link.studentId, set);
		}
		const result = new Map<string, number>();
		for (const [sid, set] of counts.entries()) {
			result.set(sid, set.size);
		}
		return result;
	}, [state]);

	const rosterStudents = useMemo(() => {
		const summaryById = new Map(
			(overview?.students ?? []).map((s) => [s.studentId, s]),
		);
		const q = studentQuery.trim().toLowerCase();
		return classStudents
			.filter((s) => !q || s.name.toLowerCase().includes(q))
			.map((student) => ({
				student,
				summary: summaryById.get(student.id),
				threadCount: threadCountByStudent.get(student.id) ?? 0,
			}))
			.sort((a, b) => {
				const sevA = a.summary?.highestAlertSeverity
					? ALERT_SEVERITY_RANK[a.summary.highestAlertSeverity]
					: 0;
				const sevB = b.summary?.highestAlertSeverity
					? ALERT_SEVERITY_RANK[b.summary.highestAlertSeverity]
					: 0;
				if (sevB !== sevA) return sevB - sevA;
				const countDiff = (b.summary?.openAlertCount ?? 0) - (a.summary?.openAlertCount ?? 0);
				if (countDiff !== 0) return countDiff;
				return a.student.name.localeCompare(b.student.name, "de");
			});
	}, [classStudents, overview, studentQuery, threadCountByStudent]);

	const kpis = overview?.kpis ?? {
		totalStudents: classStudents.length,
		activeStudents: 0,
		averageProgressPercent: 0,
		openAlertsCount: classOpenAlerts.length,
		criticalAlertsCount: classOpenAlerts.filter((a) => a.severity === "kritisch").length,
		completedModulesCount: 0,
	};

	const isEmptyClass = classStudents.length === 0 || classTopics.length === 0;
	const isFreshStartClass =
		!isEmptyClass && kpis.activeStudents === 0 && kpis.averageProgressPercent === 0;

	const handleSelectClass = async (classId: string) => {
		setSelectedStudentId(null);
		setMatrixSubjectId("all");
		setCreatedStudentCredentials(null);
		await setActiveClass(classId);
	};

	const handleScanClass = async () => {
		setActionsOpen(false);
		setScanning(true);
		setBannerMessage(null);
		try {
			const result = await scanClass();
			if (result) {
				setBannerMessage(
					`Analyse abgeschlossen: ${result.scanned} Sitzungen geprüft, ${result.alertsCreatedOrUpdated} Hinweise aktuell.`,
				);
			} else {
				setBannerMessage("Klassenanalyse abgeschlossen.");
			}
		} finally {
			setScanning(false);
		}
	};

	const handleDownloadBriefing = () => {
		setActionsOpen(false);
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
		setBannerMessage(`Klassenbericht „${filename}“ wurde exportiert.`);
	};

	const handleCreateClass = async (event: React.FormEvent) => {
		event.preventDefault();
		const trimmedName = newClassName.trim();
		if (!trimmedName) {
			setAddClassError("Bitte gib einen Klassennamen ein.");
			return;
		}
		setAddingClass(true);
		setAddClassError(null);
		try {
			const payload = {
				name: trimmedName,
				schoolType: newClassType.trim() || "Sekundarschule",
				gradeLevel: newClassGrade.trim() || "8. Klasse",
				teacherName: authUser?.displayName || activeClass?.teacherName || "Lehrkraft",
			};

			let created: SchoolClass | null = null;
			if (typeof createClass === "function") {
				created = await createClass(payload);
			} else {
				const res = await fetch("/api/school/classes", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(payload),
				});
				const data = (await res.json().catch(() => null)) as {
					schoolClass?: SchoolClass;
					class?: SchoolClass;
					error?: string;
				} | null;
				if (!res.ok) {
					setAddClassError(data?.error ?? "Klasse konnte nicht erstellt werden.");
					return;
				}
				created = data?.schoolClass ?? data?.class ?? null;
				await refresh();
			}

			if (created) {
				await setActiveClass(created.id);
			}
			setNewClassName("");
			setAddClassOpen(false);
			setBannerMessage(`Klasse „${created?.name ?? trimmedName}“ wurde erstellt.`);
		} catch (err) {
			setAddClassError(
				err instanceof Error ? err.message : "Netzwerkfehler beim Erstellen der Klasse.",
			);
		} finally {
			setAddingClass(false);
		}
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
					classId: activeClassId || undefined,
					teacherNote: newStudentNote.trim(),
					weeklyGoalMinutes:
						Number.isFinite(parsedGoal) && parsedGoal > 0 ? parsedGoal : 90,
				}),
			});
			const data = (await res.json().catch(() => null)) as {
				student?: { name: string };
				credentials?: { username?: string; pin?: string };
				username?: string;
				pin?: string;
				error?: string;
			} | null;
			if (!res.ok) {
				setAddStudentError(
					data?.error ?? "Schülerin/Schüler konnte nicht hinzugefügt werden.",
				);
				return;
			}
			await refresh();
			const studentDisplayName = data?.student?.name ?? trimmedName;
			const generatedUsername =
				data?.credentials?.username ??
				data?.username ??
				deriveStudentUsernameHint(studentDisplayName);
			const generatedPin = data?.credentials?.pin ?? data?.pin ?? "1234";

			setCreatedStudentCredentials({
				name: studentDisplayName,
				username: generatedUsername,
				pin: generatedPin,
			});
			setNewStudentName("");
			setNewStudentNote("");
			setNewStudentGoal("90");
			setAddStudentOpen(false);
		} catch (err) {
			setAddStudentError(
				err instanceof Error ? err.message : "Netzwerkfehler beim Hinzufügen.",
			);
		} finally {
			setAddingStudent(false);
		}
	};

	const handleSaveHooks = async (event: React.FormEvent) => {
		event.preventDefault();
		setSavingHooks(true);
		try {
			const ok = await updateHookConfig(hookDraft);
			if (ok) {
				setHooksModalOpen(false);
				setBannerMessage("Frühwarn-Regeln wurden gespeichert.");
			}
		} finally {
			setSavingHooks(false);
		}
	};

	const handleResetDemo = async () => {
		setResetting(true);
		try {
			await resetDemo();
			setResetModalOpen(false);
			setSelectedStudentId(null);
			setBannerMessage("Demo-Daten wurden auf den Ausgangszustand zurückgesetzt.");
		} finally {
			setResetting(false);
		}
	};

	return (
		<div className="flex h-full min-h-0 flex-1 flex-col bg-background text-foreground">
			{/* Ultra-Clean Top Bar */}
			<TopBar>
				<div className="flex min-w-0 items-center gap-3">
					<h1 className="shrink-0 whitespace-nowrap font-title text-2xl font-bold tracking-tight text-foreground">
						Lehrer-Cockpit
					</h1>

					{state && state.classes.length > 0 ? (
						<label className="inline-flex items-center">
							<span className="sr-only">Klasse wählen</span>
							<select
								data-testid="teacher-class-selector"
								aria-label="Klasse wählen"
								value={activeClassId}
								onChange={(e) => void handleSelectClass(e.target.value)}
								className="h-9 max-w-[230px] cursor-pointer rounded-full border border-border bg-card px-3.5 font-ui text-xs font-medium text-foreground transition-colors hover:bg-accent"
							>
								{state.classes.map((cls) => {
									const count = studentCountByClass.get(cls.id) ?? 0;
									return (
										<option key={cls.id} value={cls.id}>
											{cls.name} ({count === 0 ? "0 · Leer" : count})
										</option>
									);
								})}
							</select>
						</label>
					) : null}
				</div>

				{/* Right: ONLY 2 controls */}
				<div className="ml-auto flex shrink-0 items-center gap-2">
					<Link
						href="/wissensgraph"
						className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 font-ui text-xs font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
					>
						<Network className="size-3.5" />
						<span className="hidden sm:inline">Wissensgraph</span>
					</Link>

					<div ref={actionsRef} className="relative">
						<button
							type="button"
							data-testid="teacher-actions-menu"
							aria-expanded={actionsOpen}
							aria-haspopup="menu"
							onClick={() => setActionsOpen((prev) => !prev)}
							className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-card px-4 font-ui text-xs font-semibold text-foreground transition-colors hover:bg-accent"
						>
							<span>Aktionen</span>
							<ChevronDown
								className={`size-3.5 transition-transform ${actionsOpen ? "rotate-180" : ""}`}
							/>
						</button>

						{actionsOpen ? (
							<div
								role="menu"
								className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-2xl border border-border bg-background p-1.5 shadow-xl"
							>
								<button
									type="button"
									role="menuitem"
									disabled={scanning || loading}
									onClick={() => void handleScanClass()}
									className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-prose text-sm text-foreground disabled:opacity-50"
								>
									<RefreshCw
										className={`size-4 text-[#297679] ${scanning ? "animate-spin" : ""}`}
									/>
									<span>Klasse jetzt analysieren</span>
								</button>

								<button
									type="button"
									role="menuitem"
									disabled={!state || !overview}
									onClick={handleDownloadBriefing}
									data-testid="download-briefing-btn"
									className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-prose text-sm text-foreground disabled:opacity-50"
								>
									<Download className="size-4 text-[#297679]" />
									<span>Klassenbericht exportieren (.md)</span>
								</button>

								<button
									type="button"
									role="menuitem"
									onClick={() => {
										setActionsOpen(false);
										setHooksModalOpen(true);
									}}
									className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-prose text-sm text-foreground"
								>
									<Sliders className="size-4 text-[#ed9a62]" />
									<span>Frühwarn-Regeln anpassen…</span>
								</button>

								<div className="my-1 border-t border-border" />

								<button
									type="button"
									role="menuitem"
									onClick={() => {
										setActionsOpen(false);
										setResetModalOpen(true);
									}}
									className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-prose text-sm text-[#a62d2b]"
								>
									<RotateCcw className="size-4" />
									<span>Demo-Daten zurücksetzen</span>
								</button>
							</div>
						) : null}
					</div>
				</div>
			</TopBar>

			{/* ONLY 3 Calm Navigation Tabs */}
			<nav
				aria-label="Lehrer-Cockpit Navigation"
				className="flex shrink-0 items-center gap-2 border-b border-border bg-background px-6 py-2.5"
			>
				<CalmTabButton
					testId="teacher-tab-overview"
					active={activeTab === "overview"}
					onClick={() => setActiveTab("overview")}
					label="Übersicht"
					badge={classOpenAlerts.length > 0 ? String(classOpenAlerts.length) : undefined}
					badgeTone={classOpenAlerts.length > 0 ? "danger" : "neutral"}
				/>
				<CalmTabButton
					testId="teacher-tab-curriculum"
					active={activeTab === "curriculum"}
					onClick={() => setActiveTab("curriculum")}
					label="Lehrplan"
					badge={state ? String(classTopics.length) : undefined}
				/>
				<CalmTabButton
					testId="teacher-tab-classes"
					active={activeTab === "classes"}
					onClick={() => setActiveTab("classes")}
					label="Klassen"
					badge={state ? String(state.classes.length) : undefined}
				/>
			</nav>

			{/* Main scrollable body */}
			<main className="flex-1 overflow-y-auto px-6 py-6">
				<div className="mx-auto max-w-[1400px] space-y-6">
					{bannerMessage ? (
						<div className="flex items-center justify-between gap-3 rounded-2xl border border-[#52b89a]/40 bg-[#ecf7f4] px-4 py-3 font-prose text-sm font-medium text-[#1c6b53]">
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
						<div className="rounded-2xl border border-[#e4706e]/45 bg-[#fff3f3] px-4 py-3 font-prose text-sm text-[#a62d2b]">
							Fehler beim Laden der Klassendaten: {error}
						</div>
					) : null}

					{loading && !state ? (
						<div className="h-36 animate-pulse rounded-3xl bg-card" />
					) : null}

					{/* TAB 1: ÜBERSICHT — Main Class Pulse + Matrix on Left, Collapsible Warnings Side Rail on Right */}
					{state && activeTab === "overview" ? (
						<div className="flex flex-col items-start gap-6 xl:flex-row">
							<div className="min-w-0 flex-1 space-y-6 w-full">
							{/* Warm stone-beige Class Pulse Banner with 3 clear numbers */}
							<section className="rounded-3xl bg-card p-6">
								<div className="flex flex-wrap items-baseline justify-between gap-2 pb-4">
									<div>
										<div className="flex flex-wrap items-center gap-2">
											<h2 className="font-title text-xl font-bold text-foreground">
												{activeClass?.name ?? "Klassen-Puls"}
											</h2>
											{activeSyllabus ? (
												<span className="rounded-full border border-[#3cb7ba]/40 bg-[#ecffff] px-2.5 py-0.5 text-xs font-semibold text-[#1f5c5f]">
													{activeSyllabus.shortLabel}
												</span>
											) : null}
										</div>
										<p className="font-prose text-sm text-muted-foreground">
											{[activeClass?.schoolType, activeClass?.gradeLevel, activeClass?.teacherName]
												.filter(Boolean)
												.join(" · ")}
										</p>
									</div>
									{kpis.averageProgressPercent > 0 ? (
										<span className="rounded-full bg-background px-3 py-1 font-ui text-xs font-semibold text-foreground shadow-xs">
											Ø Fortschritt {kpis.averageProgressPercent} %
										</span>
									) : null}
								</div>

								<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
									<PulseStatCard
										label="Lernende aktiv"
										value={`${kpis.activeStudents} / ${classStudents.length}`}
										hint={
											classStudents.length === 0
												? "Noch keine Schüler:innen angelegt"
												: kpis.activeStudents === classStudents.length
													? "Alle Lernenden im Kurs aktiv"
													: "Mit gestarteter Lernsitzung"
										}
										accent="teal"
									/>
									<PulseStatCard
										label="Offene Warnungen"
										value={String(classOpenAlerts.length)}
										hint={
											classOpenAlerts.length === 0
												? "Alles im ruhigen Bereich"
												: "Rechts in der Warnungs-Leiste bearbeiten"
										}
										accent={classOpenAlerts.length > 0 ? "rose" : "sage"}
									/>
									<PulseStatCard
										label="Erreichte Lernziele"
										value={`${goalPulse.mastered} / ${goalPulse.total}`}
										hint={
											goalPulse.total > 0
												? `${Math.round((goalPulse.mastered / goalPulse.total) * 100)} % der Klassen-Lernziele`
												: "Noch keine Lernziele definiert"
										}
										accent="sage"
										progress={
											goalPulse.total > 0
												? Math.round((goalPulse.mastered / goalPulse.total) * 100)
												: undefined
										}
									/>
								</div>
							</section>

							{/* Empty Class Onboarding (e.g. Klasse 5a) */}
							{isEmptyClass ? (
								<section className="rounded-3xl bg-card p-8 text-center">
									<div className="mx-auto flex max-w-xl flex-col items-center gap-3">
										<span className="flex size-12 items-center justify-center rounded-full bg-[#ecffff] text-[#297679]">
											<Sparkles className="size-6" />
										</span>
										<h3 className="font-title text-2xl font-bold text-foreground">
											{activeClass?.name ?? "Diese Klasse"} ist bereit für den Start
										</h3>
										<p className="font-prose text-sm leading-relaxed text-muted-foreground">
											{classStudents.length === 0 && classTopics.length === 0
												? "Wähle direkt einen Schweizer Lehrplan 21 aus und lege deine ersten Schüler:innen an."
												: classStudents.length === 0
													? "Dein Lehrplan steht bereit. Füge jetzt die ersten Schüler:innen hinzu, damit sie sich anmelden können."
													: "Deine Schüler:innen sind angelegt. Wähle jetzt einen Lehrplan aus oder erstelle Themen."}
										</p>

										{classTopics.length === 0 ? (
											<div className="mt-1 flex flex-wrap items-center justify-center gap-2">
												{SWISS_SYLLABUS_PRESETS.map((preset) => (
													<button
														key={preset.id}
														type="button"
														disabled={applyingSyllabusId !== null}
														onClick={() => void handleApplySyllabus(preset.id)}
														className="inline-flex items-center gap-2 rounded-full border border-[#3cb7ba]/50 bg-[#ecffff] px-4 py-2 text-xs font-semibold text-[#1f5c5f] transition-colors hover:bg-[#d8f7f7] disabled:opacity-60"
													>
														<BookOpen className="size-3.5" />
														<span>
															{applyingSyllabusId === preset.id
																? "Wird geladen…"
																: `${preset.shortLabel} laden (${preset.topics.length} Themen)`}
														</span>
													</button>
												))}
											</div>
										) : null}

										<div className="mt-2 flex flex-wrap items-center justify-center gap-3">
											<button
												type="button"
												onClick={() => {
													setActiveTab("classes");
													setAddStudentOpen(true);
												}}
												className="inline-flex items-center gap-2 rounded-full bg-[#297679] px-5 py-2.5 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f]"
											>
												<UserPlus className="size-4" />
												+ Erste Schüler:innen anlegen
											</button>
											<button
												type="button"
												onClick={() => setActiveTab("curriculum")}
												className="inline-flex items-center gap-2 rounded-full border border-[#ed9a62]/50 bg-[#fff1e8] px-5 py-2.5 font-ui text-xs font-semibold text-[#9a4d17] transition-colors hover:bg-[#ffe4d1]"
											>
												<BookOpen className="size-4" />
												Zum Lehrplan-Studio
											</button>
										</div>
									</div>
								</section>
							) : null}

							{/* Fresh-Start Class Banner (e.g. Klasse 4a with 0% progress) */}
							{isFreshStartClass ? (
								<section className="space-y-4 rounded-3xl bg-card p-6">
									<div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#3cb7ba]/40 bg-[#ecffff] px-5 py-4">
										<Sparkles className="size-5 shrink-0 text-[#297679]" />
										<p className="font-prose text-sm font-medium text-[#1f5c5f]">
											Noch keine Lernsitzungen gestartet — Schüler:innen sehen ihren Lehrplan und ihre zugewiesenen Startthemen sofort nach dem Login.
										</p>
									</div>

									<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
										{classStudents.map((stu) => (
											<div
												key={stu.id}
												className="flex items-center justify-between gap-2 rounded-2xl border border-border bg-background p-4 shadow-xs"
											>
												<div className="flex min-w-0 items-center gap-3">
													<span
														className="flex size-10 shrink-0 items-center justify-center rounded-full font-ui text-xs font-bold text-white"
														style={{
															backgroundColor: `hsl(${stu.avatarHue} 55% 42%)`,
														}}
													>
														{stu.initials}
													</span>
													<div className="min-w-0">
														<p className="truncate font-prose text-sm font-semibold text-foreground">
															{stu.name}
														</p>
														<p className="font-ui text-xs text-muted-foreground">
															{stu.assignedTopicIds?.length ?? classTopics.length} Themen · {deriveStudentUsernameHint(stu.name)} / 1234
														</p>
													</div>
												</div>
												<div className="flex shrink-0 items-center gap-1.5">
													<Link
														href={`/wissensgraph?studentId=${encodeURIComponent(stu.id)}`}
														title={`Wissensgraph von ${stu.name}`}
														className="rounded-full border border-border bg-card p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
													>
														<Network className="size-3.5" />
													</Link>
													<button
														type="button"
														onClick={() => setSelectedStudentId(stu.id)}
														className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 font-ui text-xs font-medium text-foreground transition-colors hover:bg-accent"
													>
														Themen
													</button>
												</div>
											</div>
										))}
									</div>
								</section>
							) : null}

							{/* Section 1: Klassen-Fortschritt (Compact Subject-Filtered Matrix) */}
							{classStudents.length > 0 && classTopics.length > 0 ? (
								<section className="space-y-4 rounded-3xl bg-card p-6">
									<div className="flex flex-wrap items-center justify-between gap-3">
										<div>
											<h2 className="font-title text-xl font-bold text-foreground">
												Klassen-Fortschritt
											</h2>
											<p className="font-prose text-sm text-muted-foreground">
												Klicke auf eine Schülerin oder einen Schüler für Lernziele, Differenzierung und alle Threads.
											</p>
										</div>

										<div
											className="flex flex-wrap items-center gap-1.5"
											role="group"
											aria-label="Fächer filtern"
										>
											<button
												type="button"
												aria-pressed={matrixSubjectId === "all"}
												onClick={() => setMatrixSubjectId("all")}
												className={[
													"rounded-full border px-3 py-1 font-ui text-xs transition-colors",
													matrixSubjectId === "all"
														? "border-[#297679] bg-[#297679] font-semibold text-white"
														: "border-border bg-background text-muted-foreground hover:text-foreground",
												].join(" ")}
											>
												Alle
											</button>
											{classSubjects.map((subject) => {
												const active = matrixSubjectId === subject.id;
												return (
													<button
														key={subject.id}
														type="button"
														aria-pressed={active}
														onClick={() => setMatrixSubjectId(subject.id)}
														className={[
															"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-ui text-xs transition-colors",
															active
																? "border-[#297679] bg-[#297679] font-semibold text-white"
																: "border-border bg-background text-muted-foreground hover:text-foreground",
														].join(" ")}
													>
														<span
															className="size-2 shrink-0 rounded-full"
															style={{
																backgroundColor: active
																	? "#ffffff"
																	: `hsl(${subject.hue} 58% 46%)`,
															}}
														/>
														<span>{subject.name}</span>
													</button>
												);
											})}
										</div>
									</div>

									<div
										tabIndex={0}
										role="region"
										aria-labelledby="class-progress-matrix-caption"
										className="max-h-[min(560px,75vh)] overflow-auto rounded-2xl border border-border bg-background shadow-xs"
									>
										<table className="w-full border-separate border-spacing-0 text-left">
											<caption id="class-progress-matrix-caption" className="sr-only">
												Klassen-Fortschrittsmatrix nach Schüler:in und Thema
											</caption>
											<thead className="sticky top-0 z-20">
												<tr className="bg-card">
													<th
														scope="col"
														className="sticky left-0 z-30 min-w-[170px] border-b border-border bg-card px-4 py-3 font-ui text-xs font-semibold text-muted-foreground"
													>
														Schüler:in
													</th>
													{visibleMatrixTopics.map((topic) => {
														const subject = subjectById.get(topic.subjectId);
														return (
															<th
																key={topic.id}
																scope="col"
																className="max-w-[128px] border-b border-border bg-card px-2 py-3 align-bottom font-ui text-xs font-normal text-muted-foreground"
															>
																<div className="flex items-center gap-1.5">
																	<span
																		className="size-2 shrink-0 rounded-full"
																		style={{
																			backgroundColor: `hsl(${subject?.hue ?? 200} 58% 46%)`,
																		}}
																	/>
																	<span className="truncate font-semibold text-foreground/85">
																		{subject?.shortCode ?? "—"}
																	</span>
																</div>
																<div
																	className="mt-0.5 max-w-[128px] truncate font-prose text-xs text-muted-foreground"
																	title={topic.title}
																>
																	{topic.title}
																</div>
															</th>
														);
													})}
												</tr>
											</thead>
											<tbody className="divide-y divide-border/70">
												{rosterStudents.map(({ student, summary }) => (
													<tr key={student.id} className="hover:bg-card/40">
														<th scope="row" className="sticky left-0 z-10 border-b border-border/70 bg-background px-3 py-2.5 text-left font-normal">
															<div className="flex items-center gap-1.5">
																<button
																	type="button"
																	onClick={() => setSelectedStudentId(student.id)}
																	className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1 text-left transition-colors hover:bg-card"
																>
																	<span
																		className="flex size-8 shrink-0 items-center justify-center rounded-full font-ui text-xs font-bold text-white"
																		style={{
																			backgroundColor: `hsl(${student.avatarHue} 55% 42%)`,
																		}}
																	>
																		{student.initials}
																	</span>
																	<div className="min-w-0">
																		<p className="truncate font-prose text-sm font-semibold text-foreground">
																			{student.name}
																		</p>
																		<p className="font-ui text-[11px] text-muted-foreground">
																			Ø {summary?.averageProgressPercent ?? 0} % · {student.assignedTopicIds?.length ?? classTopics.length} Themen
																		</p>
																	</div>
																</button>
																<Link
																	href={`/wissensgraph?studentId=${encodeURIComponent(student.id)}`}
																	title={`Persönlicher Wissensgraph von ${student.name}`}
																	data-testid={`matrix-graph-${student.id}`}
																	className="shrink-0 rounded-lg border border-border/80 bg-card p-1.5 text-muted-foreground transition-colors hover:border-[#297679]/50 hover:bg-[#ecffff] hover:text-[#1f5c5f]"
																>
																	<Network className="size-3.5" />
																</Link>
															</div>
														</th>
														{visibleMatrixTopics.map((topic) => {
															const assigned = isTopicAssignedToStudent(student, topic.id);
															const cell = overview?.matrix[student.id]?.[topic.id];
															const formatted = assigned
																? formatMatrixCell(cell)
																: {
																		text: "·",
																		className:
																			"border-dashed border-border/50 bg-transparent text-muted-foreground/45 hover:bg-card/50",
																	};
															return (
																<td key={topic.id} className="max-w-[128px] border-b border-border/70 px-2 py-2.5">
																	<button
																		type="button"
																		onClick={() => setSelectedStudentId(student.id)}
																		title={`${student.name} — ${topic.title}${assigned ? " (zugewiesen)" : " (nicht zugewiesen)"}`}
																		className={`flex h-9 w-full items-center justify-center rounded-xl border font-ui text-xs transition-colors ${formatted.className}`}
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
							) : null}

							{/* Section 3: Fehlvorstellungs-Radar (ONLY shown when clusters exist) */}
							{misconceptionClusters.length > 0 ? (
								<section
									data-testid="misconception-radar-card"
									className="space-y-4 rounded-3xl bg-card p-6"
								>
									<div className="flex flex-wrap items-center justify-between gap-2">
										<div>
											<h2 className="flex items-center gap-2 font-title text-xl font-bold text-foreground">
												<Target className="size-5 text-[#ed9a62]" />
												Fehlvorstellungs-Radar
											</h2>
											<p className="font-prose text-sm text-muted-foreground">
												Wiederkehrende Stolpersteine für den gemeinsamen Einstieg in der nächsten Stunde.
											</p>
										</div>
										<span className="rounded-full bg-background px-3 py-1 font-ui text-xs font-medium text-muted-foreground shadow-xs">
											{misconceptionClusters.length} Schwerpunkte
										</span>
									</div>

									<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
										{misconceptionClusters.slice(0, 4).map((cluster) => (
											<div
												key={cluster.id}
												className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-background p-4 shadow-xs"
											>
												<div className="space-y-2">
													<div className="flex items-center justify-between gap-2">
														<span className="inline-flex min-w-0 flex-1 items-center gap-1.5 font-ui text-[11px] text-muted-foreground">
															<span
																className="size-2 shrink-0 rounded-full"
																style={{
																	backgroundColor: `hsl(${cluster.subjectHue} 58% 46%)`,
																}}
															/>
															<span className="shrink-0 font-medium text-foreground/80">
																{cluster.subjectName}
															</span>
															<span>·</span>
															<span className="min-w-0 truncate">{cluster.topicTitle}</span>
														</span>
														<span className="shrink-0 whitespace-nowrap rounded-full bg-card px-2 py-0.5 font-ui text-[11px] font-semibold text-foreground">
															Risiko {cluster.averageRiskScore}
														</span>
													</div>

													<p className="font-prose text-base font-semibold text-foreground">
														{cluster.patternTitle}
													</p>

													<div className="flex flex-wrap items-center gap-1.5">
														{cluster.affectedStudents.map((stu) => (
															<button
																key={stu.id}
																type="button"
																onClick={() => setSelectedStudentId(stu.id)}
																className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-ui text-[11px] font-medium transition-colors ${SEVERITY_CHIP_CLASSES[stu.severity]}`}
															>
																<span>{stu.name}</span>
															</button>
														))}
													</div>
												</div>

												<div className="flex items-start gap-2 rounded-xl bg-card px-3 py-2.5">
													<Lightbulb className="mt-0.5 size-3.5 shrink-0 text-[#ed9a62]" />
													<p className="font-prose text-xs leading-relaxed text-foreground/90">
														{cluster.recommendedBoardAction}
													</p>
												</div>
											</div>
										))}
									</div>
								</section>
							) : null}
							{/* End Left Main Column */}
							</div>

							{/* Right Collapsible Warnings Side Rail */}
							{!isEmptyClass ? (
								<WarningsSideRail
									alerts={classAlerts}
									students={classStudents}
									topics={classTopics}
									subjects={state.subjects}
									onInspectStudent={(id) => setSelectedStudentId(id)}
									onUpdateAlert={updateAlert}
								/>
							) : null}
						</div>
					) : null}

					{/* TAB 2: LEHRPLAN */}
					{state && activeTab === "curriculum" ? (
						<div className="space-y-5">
							{/* Syllabus Selector & Class-Wide Assignment Bar */}
							<section
								data-testid="teacher-syllabus-selector"
								className="space-y-4 rounded-3xl border border-border bg-card p-6"
							>
								<div className="flex flex-wrap items-start justify-between gap-3">
									<div>
										<h2 className="font-title text-lg font-bold text-foreground">
											Lehrplan-Auswahl ({activeClass?.name ?? "Klasse"})
										</h2>
										<p className="text-xs text-muted-foreground">
											Wähle einen Schweizer Lehrplan 21 als Vorlage für diese Klasse und weise Themen klassenweit oder pro Schüler:in zu.
										</p>
									</div>
									{activeSyllabus ? (
										<span className="rounded-full border border-[#3cb7ba]/45 bg-[#ecffff] px-3 py-1 text-xs font-semibold text-[#1f5c5f]">
											Aktiv: {activeSyllabus.name}
										</span>
									) : null}
								</div>

								<div className="grid grid-cols-1 gap-3 md:grid-cols-2">
									{SWISS_SYLLABUS_PRESETS.map((preset) => {
										const isActive = activeClass?.syllabusId === preset.id;
										const isLoading = applyingSyllabusId === preset.id;
										return (
											<div
												key={preset.id}
												className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 ${
													isActive
														? "border-[#297679] bg-background shadow-xs"
														: "border-border bg-background/80"
												}`}
											>
												<div className="space-y-1">
													<div className="flex items-center justify-between gap-2">
														<span className="font-semibold text-sm text-foreground">
															{preset.name}
														</span>
														<span className="shrink-0 rounded-full bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
															{preset.topics.length} Themen
														</span>
													</div>
													<p className="text-xs leading-relaxed text-muted-foreground">
														{preset.description}
													</p>
												</div>
												<div className="flex items-center justify-between gap-2">
													<span className="text-[11px] text-muted-foreground">
														{preset.region} · {preset.cycle}
													</span>
													<button
														type="button"
														data-testid={`apply-syllabus-${preset.id}`}
														disabled={isLoading}
														onClick={() => void handleApplySyllabus(preset.id)}
														className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
															isActive
																? "border border-[#297679]/40 bg-[#ecffff] text-[#1f5c5f] hover:bg-[#d8f7f7]"
																: "bg-[#297679] text-white hover:bg-[#1f5c5f]"
														}`}
													>
														{isLoading
															? "Wird geladen…"
															: isActive
																? "Neu laden"
																: "Lehrplan übernehmen"}
													</button>
												</div>
											</div>
										);
									})}
								</div>

								{/* Quick class-wide topic assignment chips */}
								{classStudents.length > 0 && classTopics.length > 0 ? (
									<div className="space-y-2 border-t border-border/70 pt-3">
										<p className="text-xs font-semibold text-foreground">
											Klassenweite Themenzuweisung (klicken zum Zuweisen/Entfernen für alle {classStudents.length} Lernenden):
										</p>
										<div className="flex flex-wrap gap-1.5">
											{classTopics.map((topic) => {
												const assignedCount = classStudents.filter((s) =>
													isTopicAssignedToStudent(s, topic.id),
												).length;
												const allAssigned = assignedCount === classStudents.length;
												return (
													<button
														key={topic.id}
														type="button"
														onClick={() =>
															activeClass &&
															void assignTopicToClass(
																activeClass.id,
																topic.id,
																!allAssigned,
															)
														}
														className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
															assignedCount > 0
																? "border-[#3cb7ba]/50 bg-[#ecffff] text-[#1f5c5f] hover:bg-[#d8f7f7]"
																: "border-border bg-background text-muted-foreground hover:text-foreground"
														}`}
													>
														<span>{topic.title}</span>
														<span className="rounded-full bg-white/80 px-1.5 py-0.2 text-[10px] font-bold">
															{assignedCount}/{classStudents.length}
														</span>
													</button>
												);
											})}
										</div>
									</div>
								) : null}
							</section>

							<CurriculumStudio
								state={state}
								onSaveTopic={saveTopic}
								onDeleteTopic={deleteTopic}
							/>
						</div>
					) : null}

					{/* TAB 3: KLASSEN */}
					{state && activeTab === "classes" ? (
						<div className="space-y-6">
							{/* Top strip: All classes + "+ Neue Klasse" */}
							<section className="space-y-4 rounded-3xl bg-card p-6">
								<div className="flex flex-wrap items-center justify-between gap-3">
									<div>
										<h2 className="font-title text-xl font-bold text-foreground">
											Deine Klassen
										</h2>
										<p className="font-prose text-sm text-muted-foreground">
											Wähle eine Klasse aus oder lege eine neue Klasse für den Start an.
										</p>
									</div>
									<button
										type="button"
										data-testid="toggle-add-class-btn"
										onClick={() => {
											setAddClassOpen((prev) => !prev);
											setAddClassError(null);
										}}
										className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-4 py-2 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f]"
									>
										<Plus className="size-3.5" />
										Neue Klasse
									</button>
								</div>

								{/* Class cards strip */}
								<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
									{state.classes.map((cls) => {
										const count = studentCountByClass.get(cls.id) ?? 0;
										const tCount = topicCountByClass.get(cls.id) ?? 0;
										const selected = cls.id === activeClassId;
										return (
											<button
												key={cls.id}
												type="button"
												onClick={() => void handleSelectClass(cls.id)}
												className={[
													"flex flex-col items-start gap-2 rounded-2xl border p-4 text-left transition-all",
													selected
														? "border-[#297679] bg-background shadow-sm ring-2 ring-[#297679]/20"
														: "border-border bg-background/85 hover:bg-background hover:shadow-xs",
												].join(" ")}
											>
												<div className="flex w-full items-center justify-between gap-2">
													<span className="font-title text-lg font-bold text-foreground">
														{cls.name}
													</span>
													<span
														className={[
															"rounded-full px-2.5 py-0.5 font-ui text-[11px] font-semibold",
															count === 0
																? "bg-[#fff1e8] text-[#9a4d17]"
																: selected
																	? "bg-[#ecffff] text-[#1f5c5f]"
																	: "bg-card text-foreground",
														].join(" ")}
													>
														{count === 0 ? "Leer" : `${count} Lernende`}
													</span>
												</div>
												<p className="font-prose text-xs text-muted-foreground">
													{[cls.schoolType, cls.gradeLevel].filter(Boolean).join(" · ") || "Schulklasse"}
													{" · "}
													{tCount} {tCount === 1 ? "Thema" : "Themen"}
												</p>
											</button>
										);
									})}
								</div>

								{/* Inline create class form */}
								{addClassOpen ? (
									<form
										onSubmit={handleCreateClass}
										data-testid="add-class-form"
										className="space-y-3 rounded-2xl border border-[#3cb7ba]/45 bg-background p-5 shadow-xs"
									>
										<div className="flex items-center justify-between gap-2">
											<h3 className="flex items-center gap-2 font-prose text-sm font-semibold text-foreground">
												<FolderPlus className="size-4 text-[#297679]" />
												Neue Klasse anlegen
											</h3>
											<button
												type="button"
												onClick={() => setAddClassOpen(false)}
												aria-label="Formular schließen"
												className="rounded-full p-1 text-muted-foreground hover:bg-card hover:text-foreground"
											>
												<X className="size-4" />
											</button>
										</div>

										<div className="grid grid-cols-1 gap-3 md:grid-cols-3">
											<div className="space-y-1">
												<label
													htmlFor="new-class-name"
													className="block font-ui text-xs font-medium text-foreground"
												>
													Klassenname *
												</label>
												<Input
													id="new-class-name"
													required
													value={newClassName}
													onChange={(e) => setNewClassName(e.target.value)}
													placeholder="z. B. Klasse 8a"
													className="rounded-xl bg-background font-prose"
												/>
											</div>
											<div className="space-y-1">
												<label
													htmlFor="new-class-type"
													className="block font-ui text-xs font-medium text-foreground"
												>
													Schultyp / Fachbereich
												</label>
												<Input
													id="new-class-type"
													value={newClassType}
													onChange={(e) => setNewClassType(e.target.value)}
													placeholder="z. B. Sekundarschule"
													className="rounded-xl bg-background font-prose"
												/>
											</div>
											<div className="space-y-1">
												<label
													htmlFor="new-class-grade"
													className="block font-ui text-xs font-medium text-foreground"
												>
													Jahrgangsstufe
												</label>
												<Input
													id="new-class-grade"
													value={newClassGrade}
													onChange={(e) => setNewClassGrade(e.target.value)}
													placeholder="z. B. 8. Klasse"
													className="rounded-xl bg-background font-prose"
												/>
											</div>
										</div>

										{addClassError ? (
											<p className="font-prose text-xs text-[#a62d2b]">{addClassError}</p>
										) : null}

										<div className="flex items-center justify-end gap-2">
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() => setAddClassOpen(false)}
												className="rounded-full font-ui text-xs"
											>
												Abbrechen
											</Button>
											<button
												type="submit"
												disabled={addingClass || !newClassName.trim()}
												className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-4 py-1.5 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f] disabled:opacity-50"
											>
												<Plus className="size-3.5" />
												{addingClass ? "Erstelle…" : "Klasse erstellen"}
											</button>
										</div>
									</form>
								) : null}
							</section>

							{/* Student Roster for Selected Class */}
							<section className="space-y-4 rounded-3xl bg-card p-6">
								<div className="flex flex-wrap items-center justify-between gap-3">
									<div>
										<h2 className="font-title text-xl font-bold text-foreground">
											Schüler:innen — {activeClass?.name ?? "Klasse"}
										</h2>
										<p className="font-prose text-sm text-muted-foreground">
											{classStudents.length}{" "}
											{classStudents.length === 1 ? "Lernende:r" : "Lernende"} in dieser Klasse
										</p>
									</div>

									<div className="flex flex-wrap items-center gap-2">
										{classStudents.length > 3 ? (
											<div className="relative w-52">
												<Search className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted-foreground" />
												<Input
													value={studentQuery}
													onChange={(e) => setStudentQuery(e.target.value)}
													placeholder="Name suchen…"
													className="h-9 rounded-full bg-background pl-8 font-prose text-xs"
												/>
											</div>
										) : null}

										<button
											type="button"
											data-testid="toggle-add-student-btn"
											onClick={() => {
												setAddStudentOpen((prev) => !prev);
												setAddStudentError(null);
											}}
											className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-4 py-2 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f]"
										>
											<UserPlus className="size-3.5" />
											+ Schüler:in hinzufügen
										</button>
									</div>
								</div>

								{/* Generated login credentials banner after creating student */}
								{createdStudentCredentials ? (
									<div
										role="status"
										className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#52b89a]/45 bg-[#ecf7f4] px-4 py-3 text-[#1c6b53]"
									>
										<div className="flex items-center gap-2.5">
											<CheckCircle2 className="size-4 shrink-0" />
											<p className="font-prose text-sm">
												<strong>{createdStudentCredentials.name}</strong> hinzugefügt — Zugang:{" "}
												<code className="rounded bg-background/80 px-1.5 py-0.5 font-ui text-xs font-semibold text-foreground">
													{createdStudentCredentials.username}
												</code>{" "}
												· PIN{" "}
												<code className="rounded bg-background/80 px-1.5 py-0.5 font-ui text-xs font-semibold text-foreground">
													{createdStudentCredentials.pin}
												</code>
											</p>
										</div>
										<button
											type="button"
											onClick={() => setCreatedStudentCredentials(null)}
											className="font-ui text-xs hover:underline"
										>
											OK
										</button>
									</div>
								) : null}

								{/* Inline add student form */}
								{addStudentOpen ? (
									<form
										onSubmit={handleAddStudent}
										data-testid="add-student-form"
										className="space-y-3 rounded-2xl border border-[#3cb7ba]/45 bg-background p-5 shadow-xs"
									>
										<div className="flex items-center justify-between gap-2">
											<h3 className="font-prose text-sm font-semibold text-foreground">
												Neue Schülerin / Neuen Schüler zu {activeClass?.name} hinzufügen
											</h3>
											<button
												type="button"
												onClick={() => setAddStudentOpen(false)}
												aria-label="Formular schließen"
												className="rounded-full p-1 text-muted-foreground hover:bg-card hover:text-foreground"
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
													required
													value={newStudentName}
													onChange={(e) => setNewStudentName(e.target.value)}
													placeholder="z. B. Tim Hartmann"
													className="rounded-xl bg-background font-prose text-sm"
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
													placeholder="z. B. Stärken in Geometrie, profitiert von visuellen Skizzen"
													className="rounded-xl bg-background font-prose text-sm"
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
													className="rounded-xl bg-background font-ui text-xs"
												/>
											</div>
										</div>

										{addStudentError ? (
											<p className="font-prose text-xs text-[#a62d2b]">{addStudentError}</p>
										) : null}

										<div className="flex items-center justify-end gap-2">
											<Button
												type="button"
												variant="ghost"
												size="sm"
												onClick={() => setAddStudentOpen(false)}
												className="rounded-full font-ui text-xs"
											>
												Abbrechen
											</Button>
											<button
												type="submit"
												disabled={addingStudent || !newStudentName.trim()}
												className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-4 py-1.5 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f] disabled:opacity-50"
											>
												<UserPlus className="size-3.5" />
												{addingStudent ? "Füge hinzu…" : "Hinzufügen"}
											</button>
										</div>
									</form>
								) : null}

								{/* Student roster rows */}
								{rosterStudents.length === 0 ? (
									<div className="rounded-2xl border border-dashed border-border bg-background/70 px-6 py-10 text-center">
										<Users className="mx-auto size-7 text-muted-foreground" />
										<p className="mt-2 font-prose text-base font-medium text-foreground">
											{classStudents.length === 0
												? "Noch keine Schüler:innen in dieser Klasse"
												: "Keine Treffer für deine Suche"}
										</p>
										<p className="mt-1 font-prose text-sm text-muted-foreground">
											{classStudents.length === 0
												? "Klicke oben auf „+ Schüler:in hinzufügen“, um den ersten Zugang mit PIN 1234 zu erstellen."
												: "Passe den Suchbegriff an."}
										</p>
									</div>
								) : (
									<div className="space-y-2.5">
										{rosterStudents.map(({ student, summary, threadCount }) => {
											const pct = summary?.averageProgressPercent ?? 0;
											const alertCount = summary?.openAlertCount ?? 0;
											return (
												<div
													key={student.id}
													className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-background px-4 py-3.5 shadow-xs transition-shadow hover:shadow-sm"
												>
													<div className="flex min-w-0 items-center gap-3.5">
														<span
															className="flex size-10 shrink-0 items-center justify-center rounded-full font-ui text-xs font-bold text-white"
															style={{
																backgroundColor: `hsl(${student.avatarHue} 55% 42%)`,
															}}
														>
															{student.initials}
														</span>
														<div className="min-w-0">
															<p className="truncate font-prose text-base font-semibold text-foreground">
																{student.name}
															</p>
															<p className="font-ui text-xs text-muted-foreground">
																Login: {deriveStudentUsernameHint(student.name)} / 1234 ·{" "}
																{threadCount}{" "}
																{threadCount === 1 ? "Thread" : "Threads"}
															</p>
														</div>
													</div>

													<div className="flex flex-1 items-center justify-end gap-4">
														{/* Progress bar */}
														<div className="hidden w-40 space-y-1 sm:block">
															<div className="flex items-center justify-between font-ui text-[11px]">
																<span className="text-muted-foreground">Fortschritt</span>
																<span className="font-semibold text-foreground">{pct} %</span>
															</div>
															<div className="h-2 w-full overflow-hidden rounded-full bg-card">
																<div
																	className="h-full rounded-full bg-[#52b89a]"
																	style={{ width: `${Math.min(100, pct)}%` }}
																/>
															</div>
														</div>

														{/* Alert / Status badge */}
														{alertCount > 0 ? (
															<span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e4706e]/45 bg-[#fff3f3] px-2.5 py-1 font-ui text-xs font-semibold text-[#a62d2b]">
																<AlertTriangle className="size-3" />
																{alertCount} {alertCount === 1 ? "Hinweis" : "Hinweise"}
															</span>
														) : (
															<span className="inline-flex shrink-0 items-center rounded-full border border-[#52b89a]/40 bg-[#ecf7f4] px-2.5 py-1 font-ui text-xs font-medium text-[#1c6b53]">
																{pct > 0 ? "Stabil" : "Bereit"}
															</span>
														)}

														<button
															type="button"
															onClick={() => setSelectedStudentId(student.id)}
															className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 font-ui text-xs font-semibold text-foreground transition-colors hover:border-[#297679] hover:bg-[#ecffff] hover:text-[#1f5c5f]"
														>
															<span>Details & Threads</span>
															<ArrowRight className="size-3.5" />
														</button>
													</div>
												</div>
											);
										})}
									</div>
								)}
							</section>
						</div>
					) : null}
				</div>
			</main>

			{/* Student Detail Drawer */}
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

			{/* Hook Rules Modal (from "Aktionen ▾") */}
			{hooksModalOpen ? (
				<div
					data-testid="hook-rules-modal"
					role="dialog"
					aria-modal="true"
					aria-label="Frühwarn-Regeln anpassen"
					onClick={(e) => {
						if (e.target === e.currentTarget) setHooksModalOpen(false);
					}}
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
				>
					<form
						onSubmit={handleSaveHooks}
						className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-background shadow-2xl"
					>
						<div className="flex items-center justify-between gap-3 border-b border-border bg-card px-6 py-4">
							<div>
								<h2 className="font-title text-xl font-bold text-foreground">
									Frühwarn-Regeln anpassen
								</h2>
								<p className="font-prose text-xs text-muted-foreground">
									Schwellenwerte für automatische Lernsignale und optionalen Webhook.
								</p>
							</div>
							<button
								type="button"
								onClick={() => setHooksModalOpen(false)}
								aria-label="Schließen"
								className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-background text-muted-foreground hover:text-foreground"
							>
								<X className="size-4" />
							</button>
						</div>

						<div className="flex-1 space-y-4 overflow-y-auto p-6">
							<div className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3">
								<div>
									<p className="font-prose text-sm font-semibold text-foreground">
										Automatische Diagnose aktiv
									</p>
									<p className="font-prose text-xs text-muted-foreground">
										Prüft jede Lernsitzung im Hintergrund auf Fehlermuster und Stagnation.
									</p>
								</div>
								<button
									type="button"
									role="switch"
									aria-checked={hookDraft.enabled}
									onClick={() =>
										setHookDraft((prev) => ({ ...prev, enabled: !prev.enabled }))
									}
									className={[
										"relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
										hookDraft.enabled ? "bg-[#52b89a]" : "bg-border",
									].join(" ")}
								>
									<span
										className={[
											"inline-block size-4 rounded-full bg-white shadow-xs transition-transform",
											hookDraft.enabled ? "translate-x-6" : "translate-x-1",
										].join(" ")}
									/>
								</button>
							</div>

							<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
								<RuleSliderCard
									id="hook-wrong-streak"
									label="Fehler-Serie"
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
									label="Genauigkeitsschwelle"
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
									label="Sicherheitsschwelle (1–5)"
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
									label="Stagnation auf Lernschritt"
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
									value={hookDraft.sideQuestionBurstThreshold}
									displayValue={`${hookDraft.sideQuestionBurstThreshold} Fragen`}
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

								<div className="space-y-1.5 rounded-2xl border border-border bg-card/50 p-3.5">
									<label
										htmlFor="hook-webhook"
										className="flex items-center gap-1.5 font-ui text-xs font-medium text-foreground"
									>
										<Webhook className="size-3.5 text-muted-foreground" />
										Webhook-URL (optional)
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
										placeholder="https://lms.schule.ch/api/hooks"
										className="h-8 rounded-xl bg-background font-ui text-xs"
									/>
								</div>
							</div>
						</div>

						<div className="flex items-center justify-end gap-2 border-t border-border bg-card/50 px-6 py-3.5">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={() => setHooksModalOpen(false)}
								className="rounded-full font-ui text-xs"
							>
								Abbrechen
							</Button>
							<button
								type="submit"
								disabled={savingHooks}
								className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-5 py-2 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f] disabled:opacity-50"
							>
								<Save className="size-3.5" />
								{savingHooks ? "Speichere…" : "Regeln speichern"}
							</button>
						</div>
					</form>
				</div>
			) : null}

			{/* Demo Reset Confirmation Modal */}
			{resetModalOpen ? (
				<div
					role="dialog"
					aria-modal="true"
					aria-label="Demo-Daten zurücksetzen"
					onClick={(e) => {
						if (e.target === e.currentTarget) setResetModalOpen(false);
					}}
					className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
				>
					<div className="w-full max-w-md space-y-4 rounded-3xl border border-border bg-background p-6 shadow-2xl">
						<div className="space-y-1.5">
							<h2 className="font-title text-xl font-bold text-foreground">
								Demo-Daten zurücksetzen?
							</h2>
							<p className="font-prose text-sm text-muted-foreground">
								Alle Demo-Klassen (9b, 8c, 7a), Lernfortschritte und Hinweise werden auf den ursprünglichen Zustand zurückgesetzt.
							</p>
						</div>
						<div className="flex items-center justify-end gap-2">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								onClick={() => setResetModalOpen(false)}
								className="rounded-full font-ui text-xs"
							>
								Abbrechen
							</Button>
							<Button
								type="button"
								variant="destructive"
								size="sm"
								disabled={resetting}
								onClick={() => void handleResetDemo()}
								className="rounded-full font-ui text-xs"
							>
								<Check className="size-3.5" />
								{resetting ? "Setze zurück…" : "Ja, zurücksetzen"}
							</Button>
						</div>
					</div>
				</div>
			) : null}
		</div>
	);
}

function CalmTabButton({
	testId,
	active,
	onClick,
	label,
	badge,
	badgeTone = "neutral",
}: {
	testId: string;
	active: boolean;
	onClick: () => void;
	label: string;
	badge?: string;
	badgeTone?: "neutral" | "danger";
}) {
	return (
		<button
			type="button"
			data-testid={testId}
			aria-current={active ? "page" : undefined}
			onClick={onClick}
			className={[
				"inline-flex items-center gap-2 rounded-full px-4 py-1.5 font-ui text-xs font-medium transition-colors",
				active
					? "bg-[#297679] font-semibold text-white"
					: "text-muted-foreground hover:bg-card hover:text-foreground",
			].join(" ")}
		>
			<span>{label}</span>
			{badge !== undefined ? (
				<span
					className={[
						"rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold",
						active
							? "bg-white/20 text-white"
							: badgeTone === "danger"
								? "bg-[#fff3f3] text-[#a62d2b]"
								: "bg-card text-foreground",
					].join(" ")}
				>
					{badge}
				</span>
			) : null}
		</button>
	);
}

function PulseStatCard({
	label,
	value,
	hint,
	accent,
	progress,
}: {
	label: string;
	value: string;
	hint: string;
	accent: "teal" | "sage" | "rose";
	progress?: number;
}) {
	const valueColor =
		accent === "rose"
			? "text-[#a62d2b]"
			: accent === "sage"
				? "text-[#1c6b53]"
				: "text-foreground";
	return (
		<div className="rounded-2xl border border-border bg-background p-5 shadow-xs">
			<p className="font-ui text-xs font-medium text-muted-foreground">{label}</p>
			<p className={`mt-1.5 whitespace-nowrap font-title text-2xl font-bold tracking-tight sm:text-3xl ${valueColor}`}>
				{value}
			</p>
			{typeof progress === "number" ? (
				<div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-card">
					<div
						className="h-full rounded-full bg-[#52b89a]"
						style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
					/>
				</div>
			) : null}
			<p className="mt-2 font-prose text-xs text-muted-foreground">{hint}</p>
		</div>
	);
}

function RuleSliderCard({
	id,
	label,
	value,
	displayValue,
	min,
	max,
	step,
	onChange,
}: {
	id: string;
	label: string;
	value: number;
	displayValue: string;
	min: number;
	max: number;
	step: number;
	onChange: (next: number) => void;
}) {
	return (
		<div className="space-y-2 rounded-2xl border border-border bg-card/50 p-3.5">
			<div className="flex items-center justify-between gap-2">
				<label htmlFor={id} className="font-ui text-xs font-medium text-foreground">
					{label}
				</label>
				<span className="rounded-full bg-background px-2.5 py-0.5 font-ui text-xs font-semibold text-foreground shadow-xs">
					{displayValue}
				</span>
			</div>
			<input
				id={id}
				type="range"
				min={min}
				max={max}
				step={step}
				value={value}
				onChange={(e) => onChange(Number(e.target.value))}
				className="h-1.5 w-full cursor-pointer accent-[#297679]"
			/>
		</div>
	);
}

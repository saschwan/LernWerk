"use client";

import { useEffect, useMemo, useState } from "react";
import {
	BookOpen,
	Check,
	ChevronDown,
	ChevronRight,
	Clock,
	Eye,
	EyeOff,
	GitBranch,
	Lock,
	Plus,
	Save,
	ShieldCheck,
	Sparkles,
	Star,
	Target,
	Trash2,
	Unlock,
} from "lucide-react";
import type { SchoolContextValue } from "@/components/school-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
	CURATED_VERIFIED_VISUALS,
	deriveTopicGoals,
	resolveRequiredGoalsToPass,
	type CurriculumGoal,
	type CurriculumTopic,
	type SchoolState,
	type SocraticStrictness,
	type TopicDifficulty,
	type TopicReleaseStatus,
} from "@/src/core";

export interface CurriculumStudioProps {
	state: SchoolState;
	onSaveTopic: SchoolContextValue["saveTopic"];
	onDeleteTopic: SchoolContextValue["deleteTopic"];
}

interface TopicDraft {
	id?: string;
	subjectId: string;
	classId: string;
	order: number;
	title: string;
	category: string;
	description: string;
	estimatedMinutes: number;
	difficulty: TopicDifficulty;
	releaseStatus: TopicReleaseStatus;
	prerequisites: string[];
	goals: CurriculumGoal[];
	requiredGoalsToPass: number;
	visualIds: string[];
	keyConceptsText: string;
	commonMisconceptionsText: string;
	pedagogicalHints: string;
	targetGrade: string;
	socraticStrictness: SocraticStrictness;
	allowPracticeMode: boolean;
}

const DIFFICULTY_OPTIONS: readonly { value: TopicDifficulty; label: string }[] = [
	{ value: "basis", label: "Basis" },
	{ value: "mittel", label: "Mittel" },
	{ value: "erweitert", label: "Erweitert" },
];

const RELEASE_OPTIONS: readonly {
	value: TopicReleaseStatus;
	label: string;
	badgeClass: string;
}[] = [
	{
		value: "recommended",
		label: "Empfohlen",
		badgeClass: "border-[#52b89a]/45 bg-[#ecf7f4] text-[#1c6b53]",
	},
	{
		value: "available",
		label: "Freigeschaltet",
		badgeClass: "border-[#3cb7ba]/45 bg-[#ecffff] text-[#1f5c5f]",
	},
	{
		value: "locked",
		label: "Gesperrt",
		badgeClass: "border-border bg-card text-muted-foreground",
	},
];

const STRICTNESS_OPTIONS: readonly {
	value: SocraticStrictness;
	label: string;
	hint: string;
}[] = [
	{
		value: "sanft",
		label: "Sanft",
		hint: "Kleinschrittig und ermutigend — bietet bei Unsicherheit früh konkrete Teilhinweise.",
	},
	{
		value: "ausgewogen",
		label: "Ausgewogen",
		hint: "Regt erst mit einer Rückfrage zum Nachdenken an, gibt dann abgestufte Hilfestellung.",
	},
	{
		value: "fordernd",
		label: "Fordernd",
		hint: "Fordert eigene Begründungen und Herleitungen ein, bevor ein knapper Denkanstoß folgt.",
	},
];

const NEXT_RELEASE_STATUS: Record<TopicReleaseStatus, TopicReleaseStatus> = {
	recommended: "available",
	available: "locked",
	locked: "recommended",
};

const VISUAL_KIND_LABEL: Record<string, string> = {
	"interactive-sim": "Interaktives Labor",
	"svg-diagram": "SVG-Diagramm",
	"verified-reference": "Geprüfte Fachquelle",
};

function parseLines(raw: string): string[] {
	return raw
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter(Boolean);
}

function parseConcepts(raw: string): string[] {
	return raw
		.split(/[\r\n,;]+/)
		.map((item) => item.trim())
		.filter(Boolean);
}

function computeTopicDepthMap(topics: readonly CurriculumTopic[]): Map<string, number> {
	const topicById = new Map(topics.map((t) => [t.id, t]));
	const memo = new Map<string, number>();
	const visiting = new Set<string>();

	const depthOf = (id: string): number => {
		const cached = memo.get(id);
		if (cached !== undefined) return cached;
		if (visiting.has(id)) return 0;

		visiting.add(id);
		const topic = topicById.get(id);
		let maxParent = -1;
		for (const pid of topic?.prerequisites ?? []) {
			if (pid === id || !topicById.has(pid) || visiting.has(pid)) continue;
			maxParent = Math.max(maxParent, depthOf(pid));
		}
		visiting.delete(id);

		const depth = maxParent + 1;
		memo.set(id, depth);
		return depth;
	};

	for (const topic of topics) {
		depthOf(topic.id);
	}
	return memo;
}

function topicToDraft(topic: CurriculumTopic): TopicDraft {
	const goals = deriveTopicGoals(topic);
	const requiredGoalsToPass = resolveRequiredGoalsToPass(topic, goals);
	return {
		id: topic.id,
		subjectId: topic.subjectId,
		classId: topic.classId,
		order: topic.order,
		title: topic.title,
		category: topic.category,
		description: topic.description,
		estimatedMinutes: topic.estimatedMinutes,
		difficulty: topic.difficulty,
		releaseStatus: topic.releaseStatus,
		prerequisites: [...topic.prerequisites],
		goals,
		requiredGoalsToPass,
		visualIds: topic.visualIds ? [...topic.visualIds] : [],
		keyConceptsText: topic.teacherGuidance.keyConcepts.join(", "),
		commonMisconceptionsText: topic.teacherGuidance.commonMisconceptions.join("\n"),
		pedagogicalHints: topic.teacherGuidance.pedagogicalHints,
		targetGrade: topic.teacherGuidance.targetGrade,
		socraticStrictness: topic.teacherGuidance.socraticStrictness,
		allowPracticeMode: topic.teacherGuidance.allowPracticeMode,
	};
}

function createBlankDraft(
	state: SchoolState,
	classId: string,
	preferredSubjectId?: string,
): TopicDraft {
	const activeClass =
		state.classes.find((c) => c.id === classId) ?? state.classes[0];
	const subjectId =
		preferredSubjectId && preferredSubjectId !== "all"
			? preferredSubjectId
			: activeClass?.subjectIds[0] ?? state.subjects[0]?.id ?? "";
	const classTopics = state.topics.filter((t) => !classId || t.classId === classId);
	const maxOrder = classTopics.reduce((max, t) => Math.max(max, t.order), 0);
	const seedId = `goal_${Date.now().toString(36)}`;
	return {
		subjectId,
		classId: activeClass?.id ?? classId,
		order: maxOrder + 1,
		title: "",
		category: "",
		description: "",
		estimatedMinutes: 30,
		difficulty: "mittel",
		releaseStatus: "available",
		prerequisites: [],
		goals: [
			{
				id: `${seedId}_1`,
				title: "",
				description: "",
				masteryCriteria: "",
			},
		],
		requiredGoalsToPass: 1,
		visualIds: [],
		keyConceptsText: "",
		commonMisconceptionsText: "",
		pedagogicalHints: "",
		targetGrade: activeClass?.gradeLevel || "9. Klasse",
		socraticStrictness: "ausgewogen",
		allowPracticeMode: true,
	};
}

function buildLiveTutorPreview(draft: TopicDraft, subjectName: string): string {
	const objectives = draft.goals.map((g) => g.title.trim()).filter(Boolean);
	const concepts = parseConcepts(draft.keyConceptsText);
	const misconceptions = parseLines(draft.commonMisconceptionsText);
	const diffLabel =
		DIFFICULTY_OPTIONS.find((d) => d.value === draft.difficulty)?.label ?? draft.difficulty;
	const strict = STRICTNESS_OPTIONS.find((s) => s.value === draft.socraticStrictness);

	const parts: string[] = [
		"## Lehrplan- & Hintergrund-Steuerung (streng vertraulich)",
		`- Fach: ${subjectName || "—"} | Jahrgang: ${draft.targetGrade || "9. Klasse"}`,
		`- Thema: ${draft.title.trim() || "(Neues Thema)"} | Niveau: ${diffLabel}`,
		`- Bestehensgrenze: ${draft.requiredGoalsToPass} von ${Math.max(1, objectives.length)} Lernzielen`,
		`- Übungsmodus: ${draft.allowPracticeMode ? "Erlaubt" : "Deaktiviert"}`,
	];

	if (objectives.length > 0) {
		parts.push(`### Lernziele\n${objectives.map((o) => `- ${o}`).join("\n")}`);
	}
	if (concepts.length > 0) {
		parts.push(`### Kernbegriffe\n${concepts.map((c) => `- ${c}`).join("\n")}`);
	}
	if (misconceptions.length > 0) {
		parts.push(
			`### Typische Fehlvorstellungen (aktiv prüfen & Diagnose-Abgleich)\n${misconceptions
				.map((m) => `- ${m}`)
				.join("\n")}`,
		);
	}
	if (draft.pedagogicalHints.trim()) {
		parts.push(`### Didaktische Leitlinien\n${draft.pedagogicalHints.trim()}`);
	}
	if (strict) {
		parts.push(`### Sokratische Strenge: ${strict.label}\n${strict.hint}`);
	}
	return parts.join("\n\n");
}

export function CurriculumStudio({
	state,
	onSaveTopic,
	onDeleteTopic,
}: CurriculumStudioProps) {
	const activeClassId = state.activeClassId || state.classes[0]?.id || "";
	const activeClass = useMemo(
		() => state.classes.find((c) => c.id === activeClassId) ?? state.classes[0] ?? null,
		[state.classes, activeClassId],
	);

	const classTopics = useMemo(
		() =>
			state.topics
				.filter((t) => !activeClassId || t.classId === activeClassId)
				.sort((a, b) => a.order - b.order),
		[state.topics, activeClassId],
	);

	const [subjectFilter, setSubjectFilter] = useState<string>("all");
	const [selectedTopicId, setSelectedTopicId] = useState<string | "new">(
		() => classTopics[0]?.id ?? "new",
	);
	const [draft, setDraft] = useState<TopicDraft>(() =>
		classTopics[0]
			? topicToDraft(classTopics[0])
			: createBlankDraft(state, activeClassId),
	);
	const [tutorCardOpen, setTutorCardOpen] = useState(true);
	const [previewOpen, setPreviewOpen] = useState(false);
	const [saving, setSaving] = useState(false);
	const [savedToast, setSavedToast] = useState<string | null>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [cyclingId, setCyclingId] = useState<string | null>(null);

	const subjectById = useMemo(
		() => new Map(state.subjects.map((s) => [s.id, s])),
		[state.subjects],
	);

	const depthByTopicId = useMemo(
		() => computeTopicDepthMap(classTopics),
		[classTopics],
	);

	const visibleTopics = useMemo(() => {
		const filtered =
			subjectFilter === "all"
				? classTopics
				: classTopics.filter((t) => t.subjectId === subjectFilter);
		return [...filtered].sort((a, b) => {
			const depthDiff = (depthByTopicId.get(a.id) ?? 0) - (depthByTopicId.get(b.id) ?? 0);
			if (depthDiff !== 0) return depthDiff;
			return a.order - b.order;
		});
	}, [classTopics, subjectFilter, depthByTopicId]);

	// Reset selection when switching classes or if selected topic was deleted.
	useEffect(() => {
		if (selectedTopicId === "new") {
			setDraft((prev) =>
				prev.classId === activeClassId
					? prev
					: createBlankDraft(state, activeClassId, subjectFilter),
			);
			return;
		}
		const exists = classTopics.find((t) => t.id === selectedTopicId);
		if (!exists) {
			const fallback = classTopics[0];
			if (fallback) {
				setSelectedTopicId(fallback.id);
				setDraft(topicToDraft(fallback));
			} else {
				setSelectedTopicId("new");
				setDraft(createBlankDraft(state, activeClassId, subjectFilter));
			}
		}
	}, [selectedTopicId, classTopics, activeClassId, state, subjectFilter]);

	const handleSelectTopic = (topic: CurriculumTopic) => {
		setSelectedTopicId(topic.id);
		setDraft(topicToDraft(topic));
		setConfirmDelete(false);
		setSavedToast(null);
	};

	const handleCreateNew = () => {
		setSelectedTopicId("new");
		setDraft(createBlankDraft(state, activeClassId, subjectFilter));
		setConfirmDelete(false);
		setSavedToast(null);
	};

	const handleCycleReleaseStatus = async (topic: CurriculumTopic) => {
		const nextStatus = NEXT_RELEASE_STATUS[topic.releaseStatus];
		setCyclingId(topic.id);
		try {
			await onSaveTopic({
				...topic,
				releaseStatus: nextStatus,
			});
			if (selectedTopicId === topic.id) {
				setDraft((prev) => ({ ...prev, releaseStatus: nextStatus }));
			}
		} finally {
			setCyclingId(null);
		}
	};

	const handleTogglePrerequisite = (prereqId: string) => {
		setDraft((prev) => {
			const exists = prev.prerequisites.includes(prereqId);
			return {
				...prev,
				prerequisites: exists
					? prev.prerequisites.filter((id) => id !== prereqId)
					: [...prev.prerequisites, prereqId],
			};
		});
	};

	const handleToggleVisual = (visualId: string) => {
		setDraft((prev) => {
			const exists = prev.visualIds.includes(visualId);
			return {
				...prev,
				visualIds: exists
					? prev.visualIds.filter((id) => id !== visualId)
					: [...prev.visualIds, visualId],
			};
		});
	};

	const handleAddGoal = () => {
		setDraft((prev) => {
			const nextGoals: CurriculumGoal[] = [
				...prev.goals,
				{
					id: `${prev.id ?? "top"}_goal_${Date.now().toString(36)}_${prev.goals.length + 1}`,
					title: "",
					description: "",
					masteryCriteria: "",
				},
			];
			return { ...prev, goals: nextGoals };
		});
	};

	const handleUpdateGoal = (
		goalId: string,
		field: keyof Pick<CurriculumGoal, "title" | "description" | "masteryCriteria">,
		value: string,
	) => {
		setDraft((prev) => ({
			...prev,
			goals: prev.goals.map((g) => (g.id === goalId ? { ...g, [field]: value } : g)),
		}));
	};

	const handleRemoveGoal = (goalId: string) => {
		setDraft((prev) => {
			const nextGoals = prev.goals.filter((g) => g.id !== goalId);
			const nextMax = Math.max(1, nextGoals.length);
			return {
				...prev,
				goals: nextGoals,
				requiredGoalsToPass: Math.min(prev.requiredGoalsToPass, nextMax),
			};
		});
	};

	const handleSave = async (event: React.FormEvent) => {
		event.preventDefault();
		if (!draft.title.trim() || !draft.subjectId) return;
		setSaving(true);
		setSavedToast(null);
		try {
			const cleanGoals: CurriculumGoal[] = draft.goals
				.map((g, idx) => ({
					id: g.id.trim() || `${draft.id ?? "topic"}_goal_${idx + 1}`,
					title: g.title.trim(),
					description: g.description.trim(),
					masteryCriteria: g.masteryCriteria.trim(),
				}))
				.filter((g) => g.title.length > 0);

			const maxRequired = Math.max(1, cleanGoals.length);
			const requiredGoalsToPass = Math.max(
				1,
				Math.min(maxRequired, Math.round(draft.requiredGoalsToPass || 1)),
			);

			const saved = await onSaveTopic({
				...(draft.id ? { id: draft.id } : {}),
				subjectId: draft.subjectId,
				classId: draft.classId || activeClassId || state.classes[0]?.id || "cls_default",
				order: draft.order,
				title: draft.title.trim(),
				category: draft.category.trim() || "Allgemein",
				description: draft.description.trim(),
				estimatedMinutes: Number.isFinite(draft.estimatedMinutes)
					? Math.max(5, Math.min(300, Math.round(draft.estimatedMinutes)))
					: 30,
				difficulty: draft.difficulty,
				prerequisites: draft.prerequisites,
				releaseStatus: draft.releaseStatus,
				...(cleanGoals.length > 0 ? { goals: cleanGoals, requiredGoalsToPass } : {}),
				visualIds: draft.visualIds,
				teacherGuidance: {
					learningObjectives: cleanGoals.map((g) => g.title),
					keyConcepts: parseConcepts(draft.keyConceptsText),
					commonMisconceptions: parseLines(draft.commonMisconceptionsText),
					pedagogicalHints: draft.pedagogicalHints.trim(),
					targetGrade: draft.targetGrade.trim() || activeClass?.gradeLevel || "9. Klasse",
					socraticStrictness: draft.socraticStrictness,
					allowPracticeMode: draft.allowPracticeMode,
				},
			});
			if (saved) {
				setSelectedTopicId(saved.id);
				setDraft(topicToDraft(saved));
				setSavedToast("Lehrplan-Thema und Lernziele gespeichert.");
				window.setTimeout(() => setSavedToast(null), 3000);
			}
		} finally {
			setSaving(false);
		}
	};

	const handleDelete = async () => {
		if (!draft.id) return;
		setSaving(true);
		try {
			await onDeleteTopic(draft.id);
			setConfirmDelete(false);
			const remaining = classTopics.filter((t) => t.id !== draft.id);
			if (remaining[0]) {
				setSelectedTopicId(remaining[0].id);
				setDraft(topicToDraft(remaining[0]));
			} else {
				setSelectedTopicId("new");
				setDraft(createBlankDraft(state, activeClassId, subjectFilter));
			}
		} finally {
			setSaving(false);
		}
	};

	const parsedConcepts = useMemo(
		() => parseConcepts(draft.keyConceptsText),
		[draft.keyConceptsText],
	);
	const parsedMisconceptions = useMemo(
		() => parseLines(draft.commonMisconceptionsText),
		[draft.commonMisconceptionsText],
	);
	const previewText = useMemo(
		() =>
			buildLiveTutorPreview(
				draft,
				subjectById.get(draft.subjectId)?.name ?? "",
			),
		[draft, subjectById],
	);

	// Other topics in the same class, prioritizing same subject first for tree prerequisites.
	const otherClassTopics = useMemo(() => {
		return classTopics
			.filter((t) => t.id !== draft.id)
			.sort((a, b) => {
				const aSame = a.subjectId === draft.subjectId ? 0 : 1;
				const bSame = b.subjectId === draft.subjectId ? 0 : 1;
				if (aSame !== bSame) return aSame - bSame;
				return a.order - b.order;
			});
	}, [classTopics, draft.id, draft.subjectId]);

	// Curated visuals sorted so matching subject visuals come first.
	const sortedVisuals = useMemo(() => {
		return [...CURATED_VERIFIED_VISUALS].sort((a, b) => {
			const aMatch = a.subjectId === draft.subjectId ? 0 : 1;
			const bMatch = b.subjectId === draft.subjectId ? 0 : 1;
			if (aMatch !== bMatch) return aMatch - bMatch;
			return a.priority - b.priority;
		});
	}, [draft.subjectId]);

	const nonEmptyGoalCount = useMemo(
		() => Math.max(1, draft.goals.filter((g) => g.title.trim().length > 0).length),
		[draft.goals],
	);

	return (
		<div className="grid grid-cols-1 gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
			{/* Left column: Visual Lehrplan-Baum */}
			<aside className="flex flex-col gap-4 rounded-3xl bg-card p-5">
				<div className="flex items-center justify-between gap-2">
					<div>
						<h2 className="flex items-center gap-1.5 font-title text-lg font-bold text-foreground">
							<GitBranch className="size-4 text-[#ed9a62]" />
							Lehrplan-Baum
						</h2>
						<p className="font-ui text-xs text-muted-foreground">
							{activeClass?.name ?? "Klasse"} · {visibleTopics.length}{" "}
							{visibleTopics.length === 1 ? "Thema" : "Themen"}
						</p>
					</div>
					<button
						type="button"
						onClick={handleCreateNew}
						className="inline-flex items-center gap-1 rounded-full bg-[#297679] px-3.5 py-1.5 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f]"
					>
						<Plus className="size-3.5" />
						Neues Thema
					</button>
				</div>

				{/* Subject filter pills */}
				<div className="flex flex-wrap gap-1.5">
					<button
						type="button"
						onClick={() => setSubjectFilter("all")}
						className={[
							"rounded-full border px-3 py-1 font-ui text-xs transition-colors",
							subjectFilter === "all"
								? "border-[#297679] bg-[#297679] font-medium text-white"
								: "border-border bg-background text-muted-foreground hover:text-foreground",
						].join(" ")}
					>
						Alle
					</button>
					{state.subjects.map((subject) => {
						const active = subjectFilter === subject.id;
						return (
							<button
								key={subject.id}
								type="button"
								onClick={() => setSubjectFilter(subject.id)}
								className={[
									"inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-ui text-xs transition-colors",
									active
										? "border-[#297679] bg-[#297679] font-medium text-white"
										: "border-border bg-background text-muted-foreground hover:text-foreground",
								].join(" ")}
							>
								<span
									className="size-2 rounded-full"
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

				{/* Tree-ordered topic list */}
				<div className="space-y-2.5 overflow-y-auto pr-0.5 lg:max-h-[760px]">
					{selectedTopicId === "new" ? (
						<div className="rounded-2xl border-2 border-[#297679] bg-background p-3.5 shadow-xs">
							<div className="flex items-center justify-between gap-2">
								<span className="truncate font-prose text-sm font-semibold text-foreground">
									{draft.title.trim() || "Neues Thema (Entwurf)"}
								</span>
								<span className="rounded-full bg-[#ecffff] px-2 py-0.5 font-ui text-[10px] font-semibold text-[#1f5c5f]">
									Neu
								</span>
							</div>
						</div>
					) : null}

					{visibleTopics.map((topic) => {
						const subject = subjectById.get(topic.subjectId);
						const selected = selectedTopicId === topic.id;
						const depth = depthByTopicId.get(topic.id) ?? 0;
						const goals = deriveTopicGoals(topic);
						const req = resolveRequiredGoalsToPass(topic, goals);
						const relMeta =
							RELEASE_OPTIONS.find((r) => r.value === topic.releaseStatus) ??
							RELEASE_OPTIONS[1]!;

						return (
							<div
								key={topic.id}
								style={{ marginLeft: `${Math.min(depth, 2) * 14}px` }}
								className={[
									"relative rounded-2xl border p-3.5 transition-all",
									selected
										? "border-[#297679] bg-background shadow-sm ring-1 ring-[#297679]/20"
										: "border-border bg-background/85 hover:bg-background hover:shadow-xs",
								].join(" ")}
							>
								{depth > 0 ? (
									<span
										aria-hidden="true"
										className="absolute top-1/2 -left-2.5 h-px w-2.5 bg-[#ed9a62]/70"
									/>
								) : null}

								<button
									type="button"
									onClick={() => handleSelectTopic(topic)}
									className="w-full text-left"
								>
									<div className="flex items-start justify-between gap-2">
										<div className="flex min-w-0 items-center gap-2">
											<span
												className="size-2.5 shrink-0 rounded-full"
												style={{
													backgroundColor: `hsl(${subject?.hue ?? 200} 58% 46%)`,
												}}
											/>
											<span className="truncate font-prose text-sm font-semibold text-foreground">
												{topic.title}
											</span>
										</div>
										<span className="shrink-0 rounded-full bg-[#fff1e8] px-2 py-0.5 font-ui text-[10px] font-semibold text-[#9a4d17]">
											Stufe {depth + 1}
										</span>
									</div>

									<p className="mt-1 truncate pl-4.5 font-ui text-xs text-muted-foreground">
										{subject?.name ?? "Fach"} · {topic.estimatedMinutes} Min.
									</p>
								</button>

								<div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 pl-4.5">
									<div className="flex flex-wrap items-center gap-1.5">
										<span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 font-ui text-[10px] font-medium text-foreground">
											<Target className="size-2.5 text-[#52b89a]" />
											{goals.length} {goals.length === 1 ? "Ziel" : "Ziele"} · {req} benötigt
										</span>
										{topic.visualIds && topic.visualIds.length > 0 ? (
											<span className="inline-flex items-center gap-1 rounded-full bg-[#ecffff] px-2 py-0.5 font-ui text-[10px] font-medium text-[#1f5c5f]">
												<Eye className="size-2.5" />
												{topic.visualIds.length}
											</span>
										) : null}
									</div>

									<button
										type="button"
										disabled={cyclingId === topic.id}
										onClick={() => handleCycleReleaseStatus(topic)}
										title="Freigabestatus wechseln"
										className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-ui text-[10px] font-medium transition-opacity hover:opacity-80 ${relMeta.badgeClass}`}
									>
										{topic.releaseStatus === "recommended" ? (
											<Star className="size-2.5" />
										) : topic.releaseStatus === "available" ? (
											<Unlock className="size-2.5" />
										) : (
											<Lock className="size-2.5" />
										)}
										{relMeta.label}
									</button>
								</div>
							</div>
						);
					})}

					{visibleTopics.length === 0 ? (
						<div className="rounded-2xl border border-dashed border-border bg-background/60 p-6 text-center">
							<BookOpen className="mx-auto size-6 text-[#ed9a62]" />
							<p className="mt-2 font-prose text-sm font-medium text-foreground">
								Noch keine Themen in diesem Bereich
							</p>
							<p className="mt-1 font-prose text-xs text-muted-foreground">
								Erstelle rechts dein erstes Thema mit Lernzielen für den Lehrplan-Baum.
							</p>
						</div>
					) : null}
				</div>
			</aside>

			{/* Right column: Clean 2-card Topic & Goals Editor */}
			<form
				onSubmit={handleSave}
				data-testid="curriculum-topic-editor"
				className="space-y-5"
			>
				{/* Card 1: Schüler-Lernplan & Baumstruktur */}
				<section className="space-y-5 rounded-3xl border border-border bg-background p-6 shadow-xs">
					<div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
						<div>
							<h3 className="font-title text-xl font-bold text-foreground">
								Schüler-Lernplan & Baumstruktur
							</h3>
							<p className="font-prose text-sm text-muted-foreground">
								Definiere Thema, Voraussetzungen im Baum, messbare Lernziele und interaktive Visualisierungen.
							</p>
						</div>
						<span className="rounded-full border border-[#3cb7ba]/45 bg-[#ecffff] px-3 py-1 font-ui text-xs font-medium text-[#1f5c5f]">
							Sichtbar im Lernplan
						</span>
					</div>

					<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
						<div className="space-y-1.5 md:col-span-2">
							<label htmlFor="topic-title" className="block font-ui text-xs font-medium text-foreground">
								Titel des Themas *
							</label>
							<Input
								id="topic-title"
								required
								value={draft.title}
								onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
								placeholder="z. B. Quadratische Funktionen & Scheitelpunktform"
								className="rounded-xl bg-background font-prose"
							/>
						</div>

						<div className="space-y-1.5">
							<label htmlFor="topic-subject" className="block font-ui text-xs font-medium text-foreground">
								Fach
							</label>
							<select
								id="topic-subject"
								value={draft.subjectId}
								onChange={(e) => setDraft((prev) => ({ ...prev, subjectId: e.target.value }))}
								className="h-9 w-full rounded-xl border border-input bg-background px-3 font-prose text-sm text-foreground"
							>
								{state.subjects.map((subject) => (
									<option key={subject.id} value={subject.id}>
										{subject.name} ({subject.shortCode})
									</option>
								))}
							</select>
						</div>

						<div className="space-y-1.5">
							<label htmlFor="topic-category" className="block font-ui text-xs font-medium text-foreground">
								Kategorie / Bereich
							</label>
							<Input
								id="topic-category"
								value={draft.category}
								onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
								placeholder="z. B. Analysis & Funktionen"
								className="rounded-xl bg-background font-prose"
							/>
						</div>

						<div className="space-y-1.5 md:col-span-2">
							<label
								htmlFor="topic-description"
								className="block font-ui text-xs font-medium text-foreground"
							>
								Schülerbeschreibung
							</label>
							<Textarea
								id="topic-description"
								rows={2}
								value={draft.description}
								onChange={(e) =>
									setDraft((prev) => ({ ...prev, description: e.target.value }))
								}
								placeholder="Kurzbeschreibung, was die Schüler:innen in dieser Einheit entdecken und verstehen."
								className="rounded-xl bg-background font-prose text-sm"
							/>
						</div>

						{/* Dauer, Niveau, Freigabe */}
						<div className="space-y-1.5">
							<label htmlFor="topic-minutes" className="block font-ui text-xs font-medium text-foreground">
								Dauer (Minuten)
							</label>
							<div className="relative">
								<Clock className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
								<Input
									id="topic-minutes"
									type="number"
									min={5}
									max={300}
									value={draft.estimatedMinutes}
									onChange={(e) =>
										setDraft((prev) => ({
											...prev,
											estimatedMinutes: Number(e.target.value) || 30,
										}))
									}
									className="rounded-xl bg-background pl-9 font-ui"
								/>
							</div>
						</div>

						<div className="space-y-1.5">
							<span className="block font-ui text-xs font-medium text-foreground">
								Niveau
							</span>
							<div className="grid grid-cols-3 gap-1 rounded-full bg-card p-1">
								{DIFFICULTY_OPTIONS.map((opt) => {
									const active = draft.difficulty === opt.value;
									return (
										<button
											key={opt.value}
											type="button"
											onClick={() =>
												setDraft((prev) => ({ ...prev, difficulty: opt.value }))
											}
											className={[
												"rounded-full px-2.5 py-1 font-ui text-xs transition-colors",
												active
													? "bg-background font-semibold text-foreground shadow-xs"
													: "text-muted-foreground hover:text-foreground",
											].join(" ")}
										>
											{opt.label}
										</button>
									);
								})}
							</div>
						</div>

						<div className="space-y-1.5 md:col-span-2">
							<span className="block font-ui text-xs font-medium text-foreground">Freigabe</span>
							<div className="grid grid-cols-3 gap-2">
								{RELEASE_OPTIONS.map((opt) => {
									const active = draft.releaseStatus === opt.value;
									return (
										<button
											key={opt.value}
											type="button"
											onClick={() =>
												setDraft((prev) => ({ ...prev, releaseStatus: opt.value }))
											}
											className={[
												"rounded-full border px-3 py-1.5 font-ui text-xs transition-colors",
												active
													? `${opt.badgeClass} font-semibold`
													: "border-border bg-background text-muted-foreground hover:bg-card hover:text-foreground",
											].join(" ")}
										>
											{opt.label}
										</button>
									);
								})}
							</div>
						</div>

						{/* Voraussetzungen (Parent topics in curriculum tree) */}
						{otherClassTopics.length > 0 ? (
							<div className="space-y-2 md:col-span-2">
								<div className="flex items-center justify-between gap-2">
									<span className="inline-flex items-center gap-1.5 font-ui text-xs font-medium text-foreground">
										<GitBranch className="size-3.5 text-[#ed9a62]" />
										Voraussetzungen im Lehrplan-Baum ({draft.prerequisites.length} gewählt)
									</span>
									<span className="font-prose text-xs text-muted-foreground">
										Müssen bestanden sein, bevor dieses Thema freigeschaltet wird
									</span>
								</div>
								<div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto rounded-2xl bg-card p-3 sm:grid-cols-2">
									{otherClassTopics.map((other) => {
										const checked = draft.prerequisites.includes(other.id);
										const subj = subjectById.get(other.subjectId);
										return (
											<label
												key={other.id}
												className={[
													"flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-sm transition-colors",
													checked
														? "border-[#297679]/50 bg-[#ecffff]/70"
														: "border-transparent bg-background/80 hover:bg-background",
												].join(" ")}
											>
												<input
													type="checkbox"
													checked={checked}
													onChange={() => handleTogglePrerequisite(other.id)}
													className="size-3.5 accent-[#297679]"
												/>
												<span
													className="size-2 shrink-0 rounded-full"
													style={{
														backgroundColor: `hsl(${subj?.hue ?? 200} 58% 46%)`,
													}}
												/>
												<span className="truncate font-prose text-xs text-foreground">
													{other.title}
												</span>
											</label>
										);
									})}
								</div>
							</div>
						) : null}

						{/* Concrete Lernziele (goals) + requiredGoalsToPass */}
						<div className="space-y-3 rounded-2xl bg-card p-4 md:col-span-2">
							<div className="flex flex-wrap items-center justify-between gap-2">
								<div>
									<h4 className="flex items-center gap-1.5 font-prose text-sm font-semibold text-foreground">
										<Target className="size-4 text-[#52b89a]" />
										Lernziele ({draft.goals.length})
									</h4>
									<p className="font-prose text-xs text-muted-foreground">
										Konkrete Kompetenzen für den Lernplan-Baum und die automatische Freischaltung.
									</p>
								</div>
								<button
									type="button"
									onClick={handleAddGoal}
									className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-3 py-1 font-ui text-xs font-medium text-foreground transition-colors hover:bg-accent"
								>
									<Plus className="size-3.5" />
									Lernziel hinzufügen
								</button>
							</div>

							<div className="space-y-2.5">
								{draft.goals.map((goal, idx) => (
									<div
										key={goal.id}
										className="space-y-2 rounded-2xl border border-border bg-background p-3.5"
									>
										<div className="flex items-center gap-2">
											<span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-[#ecf7f4] font-ui text-xs font-bold text-[#1c6b53]">
												{idx + 1}
											</span>
											<Input
												value={goal.title}
												onChange={(e) =>
													handleUpdateGoal(goal.id, "title", e.target.value)
												}
												placeholder={`Lernziel ${idx + 1} (z. B. Scheitelpunkt S(d|e) sicher ablesen)`}
												aria-label={`Lernziel ${idx + 1} Titel`}
												className="h-8 flex-1 rounded-lg bg-background font-prose text-sm"
											/>
											<button
												type="button"
												onClick={() => handleRemoveGoal(goal.id)}
												aria-label={`Lernziel ${idx + 1} entfernen`}
												className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[#fff3f3] hover:text-[#a62d2b]"
											>
												<Trash2 className="size-3.5" />
											</button>
										</div>

										<div className="grid grid-cols-1 gap-2 pl-8 sm:grid-cols-2">
											<Input
												value={goal.description}
												onChange={(e) =>
													handleUpdateGoal(goal.id, "description", e.target.value)
												}
												placeholder="Kurzbeschreibung (optional)"
												aria-label={`Lernziel ${idx + 1} Beschreibung`}
												className="h-8 rounded-lg bg-card/50 font-prose text-xs"
											/>
											<Input
												value={goal.masteryCriteria}
												onChange={(e) =>
													handleUpdateGoal(goal.id, "masteryCriteria", e.target.value)
												}
												placeholder="Wann gilt das Ziel als erreicht? (optional)"
												aria-label={`Lernziel ${idx + 1} Kriterium`}
												className="h-8 rounded-lg bg-card/50 font-prose text-xs"
											/>
										</div>
									</div>
								))}
							</div>

							{/* Required goals threshold */}
							<div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3">
								<div>
									<label
										htmlFor="topic-required-goals"
										className="block font-prose text-sm font-medium text-foreground"
									>
										Erforderliche Ziele zum Bestehen
									</label>
									<p className="font-prose text-xs text-muted-foreground">
										Ab dieser Anzahl erreichter Ziele werden Folge-Themen im Baum freigeschaltet.
									</p>
								</div>
								<div className="flex items-center gap-2">
									<Input
										id="topic-required-goals"
										type="number"
										min={1}
										max={nonEmptyGoalCount}
										value={Math.min(draft.requiredGoalsToPass, nonEmptyGoalCount)}
										onChange={(e) =>
											setDraft((prev) => ({
												...prev,
												requiredGoalsToPass: Math.max(
													1,
													Math.min(nonEmptyGoalCount, Number(e.target.value) || 1),
												),
											}))
										}
										className="h-9 w-20 rounded-xl bg-background text-center font-ui text-sm font-semibold"
									/>
									<span className="font-ui text-xs text-muted-foreground">
										von {nonEmptyGoalCount}
									</span>
								</div>
							</div>
						</div>

						{/* Verknüpfte interaktive Visualisierungen */}
						<div className="space-y-2 md:col-span-2">
							<div className="flex items-center justify-between gap-2">
								<span className="inline-flex items-center gap-1.5 font-ui text-xs font-medium text-foreground">
									<Eye className="size-3.5 text-[#3cb7ba]" />
									Verknüpfte interaktive Visualisierung ({draft.visualIds.length} gewählt)
								</span>
								<span className="font-prose text-xs text-muted-foreground">
									Geprüfte Labore & Fachquellen (Zebis.ch, GeoGebra, LEIFIphysik, PhET)
								</span>
							</div>
							<div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-2xl bg-card p-3 sm:grid-cols-2">
								{sortedVisuals.map((vis) => {
									const checked = draft.visualIds.includes(vis.id);
									const matchesSubject = vis.subjectId === draft.subjectId;
									return (
										<label
											key={vis.id}
											className={[
												"flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition-colors",
												checked
													? "border-[#297679]/60 bg-[#ecffff]/70"
													: "border-transparent bg-background hover:border-border",
											].join(" ")}
										>
											<input
												type="checkbox"
												checked={checked}
												onChange={() => handleToggleVisual(vis.id)}
												className="mt-0.5 size-3.5 shrink-0 accent-[#297679]"
											/>
											<div className="min-w-0 flex-1">
												<p className="truncate font-prose text-xs font-semibold text-foreground">
													{vis.title}
												</p>
												<p className="mt-0.5 font-ui text-[10px] text-muted-foreground">
													{vis.providerLabel} · {VISUAL_KIND_LABEL[vis.kind] ?? vis.kind}
													{matchesSubject ? " · Passendes Fach" : ""}
												</p>
											</div>
										</label>
									);
								})}
							</div>
						</div>
					</div>
				</section>

				{/* Card 2: Hintergrund-Steuerung für KI-Tutor (collapsible warm stone card) */}
				<section className="overflow-hidden rounded-3xl bg-card">
					<button
						type="button"
						onClick={() => setTutorCardOpen((prev) => !prev)}
						aria-expanded={tutorCardOpen}
						className="flex w-full items-center justify-between gap-3 px-6 py-4 text-left transition-colors hover:bg-accent/40"
					>
						<div className="flex items-center gap-3 min-w-0">
							<span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#fff1e8] text-[#9a4d17]">
								<ShieldCheck className="size-4" />
							</span>
							<div className="min-w-0">
								<h3 className="font-title text-lg font-bold text-foreground">
									Hintergrund-Steuerung für KI-Tutor
								</h3>
								<p className="font-prose text-xs text-muted-foreground">
									Unsichtbar für Schüler:innen · {parsedConcepts.length} Kernbegriffe ·{" "}
									{parsedMisconceptions.length} Fehlvorstellungen ·{" "}
									{STRICTNESS_OPTIONS.find((s) => s.value === draft.socraticStrictness)?.label}
								</p>
							</div>
						</div>
						<div className="flex shrink-0 items-center gap-2">
							<span className="hidden items-center gap-1 rounded-full border border-[#ed9a62]/40 bg-[#fff1e8] px-2.5 py-0.5 font-ui text-[11px] font-medium text-[#9a4d17] sm:inline-flex">
								<EyeOff className="size-3" />
								Vertraulich
							</span>
							{tutorCardOpen ? (
								<ChevronDown className="size-4 text-muted-foreground" />
							) : (
								<ChevronRight className="size-4 text-muted-foreground" />
							)}
						</div>
					</button>

					{tutorCardOpen ? (
						<div className="space-y-4 border-t border-border/70 px-6 pb-6 pt-4">
							<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
								<div className="space-y-1.5 md:col-span-2">
									<label
										htmlFor="topic-concepts"
										className="block font-ui text-xs font-medium text-foreground"
									>
										Kernbegriffe (komma- oder zeilengetrennt)
									</label>
									<Input
										id="topic-concepts"
										value={draft.keyConceptsText}
										onChange={(e) =>
											setDraft((prev) => ({ ...prev, keyConceptsText: e.target.value }))
										}
										placeholder="Normalparabel, Scheitelpunktform, Streckfaktor a, Quadratische Ergänzung"
										className="rounded-xl bg-background font-prose"
									/>
									{parsedConcepts.length > 0 ? (
										<div className="flex flex-wrap gap-1.5 pt-1">
											{parsedConcepts.map((concept, idx) => (
												<span
													key={`${concept}-${idx}`}
													className="rounded-full border border-border bg-background px-2.5 py-0.5 font-ui text-[11px] text-foreground"
												>
													{concept}
												</span>
											))}
										</div>
									) : null}
								</div>

								<div className="space-y-1.5">
									<div className="flex items-center justify-between">
										<label
											htmlFor="topic-misconceptions"
											className="font-ui text-xs font-medium text-foreground"
										>
											Typische Fehlvorstellungen (eine pro Zeile)
										</label>
										<span className="font-ui text-[11px] text-muted-foreground">
											{parsedMisconceptions.length} Muster
										</span>
									</div>
									<Textarea
										id="topic-misconceptions"
										rows={4}
										value={draft.commonMisconceptionsText}
										onChange={(e) =>
											setDraft((prev) => ({
												...prev,
												commonMisconceptionsText: e.target.value,
											}))
										}
										placeholder="Vorzeichenwechsel bei (x - d)² wird oft umgekehrt abgelesen"
										className="rounded-xl bg-background font-prose text-sm"
									/>
								</div>

								<div className="space-y-1.5">
									<label
										htmlFor="topic-hints"
										className="block font-ui text-xs font-medium text-foreground"
									>
										Didaktische Leitlinien
									</label>
									<Textarea
										id="topic-hints"
										rows={4}
										value={draft.pedagogicalHints}
										onChange={(e) =>
											setDraft((prev) => ({ ...prev, pedagogicalHints: e.target.value }))
										}
										placeholder="z. B. Immer zuerst grafisch veranschaulichen, bevor formal geübt wird."
										className="rounded-xl bg-background font-prose text-sm"
									/>
								</div>

								{/* Socratic strictness */}
								<div className="space-y-2 md:col-span-2">
									<span className="block font-ui text-xs font-medium text-foreground">
										Sokratische Strenge
									</span>
									<div className="grid grid-cols-3 gap-1.5 rounded-full bg-background p-1">
										{STRICTNESS_OPTIONS.map((opt) => {
											const active = draft.socraticStrictness === opt.value;
											return (
												<button
													key={opt.value}
													type="button"
													onClick={() =>
														setDraft((prev) => ({
															...prev,
															socraticStrictness: opt.value,
														}))
													}
													className={[
														"rounded-full px-3 py-1.5 font-ui text-xs transition-colors",
														active
															? "bg-[#297679] font-semibold text-white"
															: "text-muted-foreground hover:text-foreground",
													].join(" ")}
												>
													{opt.label}
												</button>
											);
										})}
									</div>
									<p className="font-prose text-xs text-muted-foreground">
										{STRICTNESS_OPTIONS.find((s) => s.value === draft.socraticStrictness)?.hint}
									</p>
								</div>

								{/* Allow practice mode */}
								<div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-3 md:col-span-2">
									<div>
										<p className="font-prose text-sm font-medium text-foreground">
											Übungsmodus erlauben
										</p>
										<p className="font-prose text-xs text-muted-foreground">
											Schüler:innen können zusätzlich zur geführten Lektion gezielte Übungsaufgaben starten.
										</p>
									</div>
									<button
										type="button"
										role="switch"
										aria-checked={draft.allowPracticeMode}
										onClick={() =>
											setDraft((prev) => ({
												...prev,
												allowPracticeMode: !prev.allowPracticeMode,
											}))
										}
										className={[
											"relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors",
											draft.allowPracticeMode ? "bg-[#52b89a]" : "bg-border",
										].join(" ")}
									>
										<span
											className={[
												"inline-block size-4 rounded-full bg-white shadow-xs transition-transform",
												draft.allowPracticeMode ? "translate-x-6" : "translate-x-1",
											].join(" ")}
										/>
									</button>
								</div>
							</div>

							{/* Collapsible Live Prompt Preview */}
							<div className="overflow-hidden rounded-2xl border border-border bg-background">
								<button
									type="button"
									onClick={() => setPreviewOpen((prev) => !prev)}
									className="flex w-full items-center justify-between px-4 py-2.5 text-left transition-colors hover:bg-card/60"
								>
									<span className="inline-flex items-center gap-2 font-ui text-xs font-medium text-foreground">
										<Sparkles className="size-3.5 text-[#ed9a62]" />
										Live-Vorschau: Verdeckte KI-Tutor-Steuerung
									</span>
									{previewOpen ? (
										<ChevronDown className="size-4 text-muted-foreground" />
									) : (
										<ChevronRight className="size-4 text-muted-foreground" />
									)}
								</button>
								{previewOpen ? (
									<pre className="max-h-64 overflow-y-auto whitespace-pre-wrap border-t border-border bg-card/40 p-4 font-ui text-xs leading-relaxed text-muted-foreground">
										{previewText}
									</pre>
								) : null}
							</div>
						</div>
					) : null}
				</section>

				{/* Action footer */}
				<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-background px-5 py-3.5 shadow-xs">
					<div>
						{draft.id ? (
							confirmDelete ? (
								<div className="flex items-center gap-2">
									<span className="font-ui text-xs font-medium text-[#a62d2b]">
										Thema endgültig löschen?
									</span>
									<Button
										type="button"
										variant="destructive"
										size="sm"
										disabled={saving}
										onClick={handleDelete}
										className="rounded-full font-ui text-xs"
									>
										Löschen
									</Button>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										onClick={() => setConfirmDelete(false)}
										className="rounded-full font-ui text-xs"
									>
										Abbrechen
									</Button>
								</div>
							) : (
								<button
									type="button"
									disabled={saving}
									onClick={() => setConfirmDelete(true)}
									className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-ui text-xs text-[#a62d2b] transition-colors hover:bg-[#fff3f3]"
								>
									<Trash2 className="size-3.5" />
									Thema löschen
								</button>
							)
						) : null}
					</div>

					<div className="flex items-center gap-3">
						{savedToast ? (
							<span className="inline-flex items-center gap-1.5 font-ui text-xs font-medium text-[#1c6b53]">
								<Check className="size-3.5" />
								{savedToast}
							</span>
						) : null}
						<button
							type="submit"
							disabled={saving || !draft.title.trim() || !draft.subjectId}
							className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-5 py-2 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f] disabled:opacity-50"
						>
							<Save className="size-3.5" />
							{saving ? "Speichere…" : "Thema speichern"}
						</button>
					</div>
				</div>
			</form>
		</div>
	);
}

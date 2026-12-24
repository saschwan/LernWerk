"use client";

import { useEffect, useMemo, useState } from "react";
import {
	Check,
	ChevronDown,
	ChevronRight,
	Clock,
	EyeOff,
	Lock,
	Plus,
	Save,
	ShieldCheck,
	Sparkles,
	Star,
	Trash2,
	Unlock,
} from "lucide-react";
import type { SchoolContextValue } from "@/components/school-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
	CurriculumTopic,
	SchoolState,
	SocraticStrictness,
	TopicDifficulty,
	TopicReleaseStatus,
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
	learningObjectivesText: string;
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
		badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-400",
	},
	{
		value: "available",
		label: "Freigeschaltet",
		badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-400",
	},
	{
		value: "locked",
		label: "Gesperrt",
		badgeClass: "border-border bg-background text-muted-foreground",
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

function topicToDraft(topic: CurriculumTopic): TopicDraft {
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
		learningObjectivesText: topic.teacherGuidance.learningObjectives.join("\n"),
		keyConceptsText: topic.teacherGuidance.keyConcepts.join(", "),
		commonMisconceptionsText: topic.teacherGuidance.commonMisconceptions.join("\n"),
		pedagogicalHints: topic.teacherGuidance.pedagogicalHints,
		targetGrade: topic.teacherGuidance.targetGrade,
		socraticStrictness: topic.teacherGuidance.socraticStrictness,
		allowPracticeMode: topic.teacherGuidance.allowPracticeMode,
	};
}

function createBlankDraft(state: SchoolState, preferredSubjectId?: string): TopicDraft {
	const activeClass =
		state.classes.find((c) => c.id === state.activeClassId) ?? state.classes[0];
	const subjectId =
		preferredSubjectId && preferredSubjectId !== "all"
			? preferredSubjectId
			: state.subjects[0]?.id ?? "";
	const maxOrder = state.topics.reduce((max, t) => Math.max(max, t.order), 0);
	return {
		subjectId,
		classId: activeClass?.id ?? state.activeClassId ?? "",
		order: maxOrder + 1,
		title: "",
		category: "",
		description: "",
		estimatedMinutes: 30,
		difficulty: "mittel",
		releaseStatus: "available",
		prerequisites: [],
		learningObjectivesText: "",
		keyConceptsText: "",
		commonMisconceptionsText: "",
		pedagogicalHints: "",
		targetGrade: activeClass?.gradeLevel || "9. Klasse",
		socraticStrictness: "ausgewogen",
		allowPracticeMode: true,
	};
}

function buildLiveTutorPreview(draft: TopicDraft, subjectName: string): string {
	const objectives = parseLines(draft.learningObjectivesText);
	const concepts = parseConcepts(draft.keyConceptsText);
	const misconceptions = parseLines(draft.commonMisconceptionsText);
	const diffLabel =
		DIFFICULTY_OPTIONS.find((d) => d.value === draft.difficulty)?.label ?? draft.difficulty;
	const strict = STRICTNESS_OPTIONS.find((s) => s.value === draft.socraticStrictness);

	const parts: string[] = [
		"## Lehrplan- & Hintergrund-Steuerung (streng vertraulich)",
		`- Fach: ${subjectName || "—"} | Jahrgang: ${draft.targetGrade || "9. Klasse"}`,
		`- Thema: ${draft.title.trim() || "(Neues Thema)"} | Niveau: ${diffLabel}`,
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
	const [subjectFilter, setSubjectFilter] = useState<string>("all");
	const [selectedTopicId, setSelectedTopicId] = useState<string | "new">(
		() => state.topics[0]?.id ?? "new",
	);
	const [draft, setDraft] = useState<TopicDraft>(() =>
		state.topics[0] ? topicToDraft(state.topics[0]) : createBlankDraft(state),
	);
	const [previewOpen, setPreviewOpen] = useState(false);
	const [saving, setSaving] = useState(false);
	const [savedToast, setSavedToast] = useState<string | null>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [cyclingId, setCyclingId] = useState<string | null>(null);

	const subjectById = useMemo(
		() => new Map(state.subjects.map((s) => [s.id, s])),
		[state.subjects],
	);

	const orderedTopics = useMemo(
		() => [...state.topics].sort((a, b) => a.order - b.order),
		[state.topics],
	);

	const visibleTopics = useMemo(
		() =>
			subjectFilter === "all"
				? orderedTopics
				: orderedTopics.filter((t) => t.subjectId === subjectFilter),
		[orderedTopics, subjectFilter],
	);

	// Keep editor in sync if selected topic is removed externally.
	useEffect(() => {
		if (selectedTopicId === "new") return;
		const exists = state.topics.find((t) => t.id === selectedTopicId);
		if (!exists) {
			const fallback = state.topics[0];
			if (fallback) {
				setSelectedTopicId(fallback.id);
				setDraft(topicToDraft(fallback));
			} else {
				setSelectedTopicId("new");
				setDraft(createBlankDraft(state, subjectFilter));
			}
		}
	}, [selectedTopicId, state, subjectFilter]);

	const handleSelectTopic = (topic: CurriculumTopic) => {
		setSelectedTopicId(topic.id);
		setDraft(topicToDraft(topic));
		setConfirmDelete(false);
		setSavedToast(null);
	};

	const handleCreateNew = () => {
		setSelectedTopicId("new");
		setDraft(createBlankDraft(state, subjectFilter));
		setConfirmDelete(false);
		setSavedToast(null);
	};

	const handleCycleReleaseStatus = async (topic: CurriculumTopic) => {
		const nextStatus = NEXT_RELEASE_STATUS[topic.releaseStatus];
		setCyclingId(topic.id);
		try {
			await onSaveTopic({
				id: topic.id,
				subjectId: topic.subjectId,
				classId: topic.classId,
				order: topic.order,
				title: topic.title,
				category: topic.category,
				description: topic.description,
				estimatedMinutes: topic.estimatedMinutes,
				difficulty: topic.difficulty,
				prerequisites: topic.prerequisites,
				releaseStatus: nextStatus,
				teacherGuidance: topic.teacherGuidance,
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

	const handleSave = async (event: React.FormEvent) => {
		event.preventDefault();
		if (!draft.title.trim() || !draft.subjectId) return;
		setSaving(true);
		setSavedToast(null);
		try {
			const saved = await onSaveTopic({
				...(draft.id ? { id: draft.id } : {}),
				subjectId: draft.subjectId,
				classId: draft.classId || state.activeClassId || state.classes[0]?.id || "cls_default",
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
				teacherGuidance: {
					learningObjectives: parseLines(draft.learningObjectivesText),
					keyConcepts: parseConcepts(draft.keyConceptsText),
					commonMisconceptions: parseLines(draft.commonMisconceptionsText),
					pedagogicalHints: draft.pedagogicalHints.trim(),
					targetGrade: draft.targetGrade.trim() || "9. Klasse",
					socraticStrictness: draft.socraticStrictness,
					allowPracticeMode: draft.allowPracticeMode,
				},
			});
			const resolvedId = saved?.id ?? draft.id;
			if (resolvedId) {
				setSelectedTopicId(resolvedId);
				setDraft((prev) => ({ ...prev, id: resolvedId }));
			}
			if (saved) {
				setSavedToast("Thema und KI-Steuerung gespeichert.");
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
			const remaining = state.topics.filter((t) => t.id !== draft.id);
			if (remaining[0]) {
				setSelectedTopicId(remaining[0].id);
				setDraft(topicToDraft(remaining[0]));
			} else {
				setSelectedTopicId("new");
				setDraft(createBlankDraft(state, subjectFilter));
			}
		} finally {
			setSaving(false);
		}
	};

	const parsedObjectives = useMemo(
		() => parseLines(draft.learningObjectivesText),
		[draft.learningObjectivesText],
	);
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

	const otherTopics = useMemo(
		() => orderedTopics.filter((t) => t.id !== draft.id),
		[orderedTopics, draft.id],
	);

	return (
		<div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
			{/* Left column: Subject filter pills + ordered topic list */}
			<aside className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
				<div className="flex items-center justify-between gap-2">
					<h2 className="font-ui text-xs font-semibold uppercase tracking-wider text-muted-foreground">
						Lernplan-Themen ({visibleTopics.length})
					</h2>
					<Button
						type="button"
						size="xs"
						onClick={handleCreateNew}
						className="font-ui text-xs"
					>
						<Plus className="size-3.5" />
						Neues Thema
					</Button>
				</div>

				{/* Subject filter pills */}
				<div className="flex flex-wrap gap-1.5">
					<button
						type="button"
						onClick={() => setSubjectFilter("all")}
						className={[
							"rounded-full border px-2.5 py-1 font-ui text-xs transition-colors",
							subjectFilter === "all"
								? "border-foreground/40 bg-accent text-foreground font-medium"
								: "border-border/60 bg-background/50 text-muted-foreground hover:bg-accent/60 hover:text-foreground",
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
									"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-ui text-xs transition-colors",
									active
										? "border-foreground/40 bg-accent text-foreground font-medium"
										: "border-border/60 bg-background/50 text-muted-foreground hover:bg-accent/60 hover:text-foreground",
								].join(" ")}
							>
								<span
									className="size-2 rounded-full"
									style={{ backgroundColor: `hsl(${subject.hue} 70% 55%)` }}
								/>
								<span>{subject.name}</span>
							</button>
						);
					})}
				</div>

				{/* Ordered topic list */}
				<div className="space-y-2 overflow-y-auto pr-0.5 lg:max-h-[720px]">
					{selectedTopicId === "new" ? (
						<div className="rounded-md border border-foreground/50 bg-accent/60 p-3">
							<div className="flex items-center justify-between gap-2">
								<span className="font-prose text-sm font-semibold text-foreground">
									{draft.title.trim() || "Neues Thema (Entwurf)"}
								</span>
								<span className="rounded border border-border bg-background px-1.5 py-0.5 font-ui text-[10px] text-muted-foreground">
									Neu
								</span>
							</div>
						</div>
					) : null}

					{visibleTopics.map((topic) => {
						const subject = subjectById.get(topic.subjectId);
						const selected = selectedTopicId === topic.id;
						const relMeta =
							RELEASE_OPTIONS.find((r) => r.value === topic.releaseStatus) ??
							RELEASE_OPTIONS[1]!;
						const diffLabel =
							DIFFICULTY_OPTIONS.find((d) => d.value === topic.difficulty)?.label ??
							topic.difficulty;

						return (
							<div
								key={topic.id}
								className={[
									"rounded-md border p-3 transition-colors",
									selected
										? "border-foreground/50 bg-accent/60"
										: "border-border/70 bg-background/50 hover:bg-accent/40",
								].join(" ")}
							>
								<button
									type="button"
									onClick={() => handleSelectTopic(topic)}
									className="w-full text-left"
								>
									<div className="flex items-start justify-between gap-2">
										<div className="flex items-center gap-2 min-w-0">
											<span
												className="mt-0.5 size-2.5 shrink-0 rounded-full"
												style={{
													backgroundColor: `hsl(${subject?.hue ?? 215} 70% 55%)`,
												}}
											/>
											<span className="truncate font-prose text-sm font-semibold text-foreground">
												{topic.title}
											</span>
										</div>
										<span className="shrink-0 font-ui text-[11px] text-muted-foreground">
											#{topic.order}
										</span>
									</div>
									<p className="mt-1 truncate pl-4.5 font-ui text-xs text-muted-foreground">
										{subject?.name ?? "Fach"} · {topic.category || "Allgemein"} ·{" "}
										{topic.estimatedMinutes} Min.
									</p>
								</button>

								<div className="mt-2.5 flex items-center justify-between gap-2 pl-4.5">
									<span className="rounded border border-border/80 bg-card px-1.5 py-0.5 font-ui text-[11px] text-muted-foreground">
										{diffLabel}
									</span>
									<button
										type="button"
										disabled={cyclingId === topic.id}
										onClick={() => handleCycleReleaseStatus(topic)}
										title="Klicken zum schnellen Wechsel des Freigabestatus"
										className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-ui text-[11px] transition-opacity hover:opacity-85 ${relMeta.badgeClass}`}
									>
										{topic.releaseStatus === "recommended" ? (
											<Star className="size-3" />
										) : topic.releaseStatus === "available" ? (
											<Unlock className="size-3" />
										) : (
											<Lock className="size-3" />
										)}
										{relMeta.label}
									</button>
								</div>
							</div>
						);
					})}

					{visibleTopics.length === 0 ? (
						<p className="rounded-md border border-dashed border-border p-4 text-center font-prose text-sm text-muted-foreground">
							Noch keine Themen in diesem Fach.
						</p>
					) : null}
				</div>
			</aside>

			{/* Right column: 2-section Topic Editor */}
			<form
				onSubmit={handleSave}
				data-testid="curriculum-topic-editor"
				className="space-y-6 rounded-lg border border-border bg-card p-5"
			>
				{/* Section 1: Student-facing learning plan */}
				<section className="space-y-4">
					<div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
						<div>
							<h3 className="font-prose text-base font-semibold text-foreground">
								Abschnitt 1 — Schüler-Lernplan
							</h3>
							<p className="font-prose text-xs text-muted-foreground">
								Sichtbar für Schüler:innen im Lernplan und auf den Themenkarten.
							</p>
						</div>
						<span className="rounded-full border border-sky-500/35 bg-sky-500/12 px-2.5 py-0.5 font-ui text-xs text-sky-400">
							Sichtbar für Schüler:innen
						</span>
					</div>

					<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
						<div className="space-y-1.5 md:col-span-2">
							<label htmlFor="topic-title" className="block font-ui text-xs text-muted-foreground">
								Titel des Themas
							</label>
							<Input
								id="topic-title"
								required
								value={draft.title}
								onChange={(e) => setDraft((prev) => ({ ...prev, title: e.target.value }))}
								placeholder="z. B. Quadratische Funktionen & Scheitelpunktform"
								className="bg-background font-prose"
							/>
						</div>

						<div className="space-y-1.5">
							<label htmlFor="topic-subject" className="block font-ui text-xs text-muted-foreground">
								Fach
							</label>
							<select
								id="topic-subject"
								value={draft.subjectId}
								onChange={(e) => setDraft((prev) => ({ ...prev, subjectId: e.target.value }))}
								className="h-9 w-full rounded-md border border-input bg-background px-3 font-prose text-sm text-foreground"
							>
								{state.subjects.map((subject) => (
									<option key={subject.id} value={subject.id}>
										{subject.name} ({subject.shortCode})
									</option>
								))}
							</select>
						</div>

						<div className="space-y-1.5">
							<label htmlFor="topic-category" className="block font-ui text-xs text-muted-foreground">
								Kategorie / Themenbereich
							</label>
							<Input
								id="topic-category"
								value={draft.category}
								onChange={(e) => setDraft((prev) => ({ ...prev, category: e.target.value }))}
								placeholder="z. B. Analysis & Funktionen"
								className="bg-background font-prose"
							/>
						</div>

						<div className="space-y-1.5 md:col-span-2">
							<label
								htmlFor="topic-description"
								className="block font-ui text-xs text-muted-foreground"
							>
								Schülerbeschreibung
							</label>
							<Textarea
								id="topic-description"
								rows={3}
								value={draft.description}
								onChange={(e) =>
									setDraft((prev) => ({ ...prev, description: e.target.value }))
								}
								placeholder="Was lernen die Schüler:innen in dieser Einheit?"
								className="bg-background font-prose text-sm"
							/>
						</div>

						<div className="space-y-1.5">
							<label htmlFor="topic-minutes" className="block font-ui text-xs text-muted-foreground">
								Geschätzte Dauer (Min.)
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
									className="bg-background pl-9 font-ui"
								/>
							</div>
						</div>

						<div className="space-y-1.5">
							<span className="block font-ui text-xs text-muted-foreground">
								Schwierigkeitsgrad
							</span>
							<div className="grid grid-cols-3 gap-1.5 rounded-md border border-border bg-background p-1">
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
												"rounded px-2 py-1 font-ui text-xs transition-colors",
												active
													? "bg-accent text-foreground font-medium"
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
							<span className="block font-ui text-xs text-muted-foreground">Freigabestatus</span>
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
												"rounded-md border px-3 py-2 font-ui text-xs transition-colors",
												active
													? opt.badgeClass + " font-medium"
													: "border-border bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground",
											].join(" ")}
										>
											{opt.label}
										</button>
									);
								})}
							</div>
						</div>

						{otherTopics.length > 0 ? (
							<div className="space-y-1.5 md:col-span-2">
								<span className="block font-ui text-xs text-muted-foreground">
									Voraussetzungen ({draft.prerequisites.length} gewählt)
								</span>
								<div className="grid max-h-36 grid-cols-1 gap-1.5 overflow-y-auto rounded-md border border-border bg-background p-2.5 sm:grid-cols-2">
									{otherTopics.map((other) => {
										const checked = draft.prerequisites.includes(other.id);
										const subj = subjectById.get(other.subjectId);
										return (
											<label
												key={other.id}
												className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-sm hover:bg-accent/60"
											>
												<input
													type="checkbox"
													checked={checked}
													onChange={() => handleTogglePrerequisite(other.id)}
													className="size-3.5 accent-foreground"
												/>
												<span
													className="size-2 shrink-0 rounded-full"
													style={{
														backgroundColor: `hsl(${subj?.hue ?? 215} 70% 55%)`,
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
					</div>
				</section>

				{/* Section 2: Hidden AI Tutor Guidance */}
				<section className="space-y-4 rounded-lg border border-border bg-background/60 p-4">
					<div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
						<div>
							<h3 className="flex items-center gap-2 font-prose text-base font-semibold text-foreground">
								<ShieldCheck className="size-4 text-amber-400" />
								Abschnitt 2 — Hintergrund-Steuerung für KI-Tutor
							</h3>
							<p className="font-prose text-xs text-muted-foreground">
								Unsichtbar für Schüler:innen — steuert Sokratik, Erklärstrategie und Frühwarn-Diagnose.
							</p>
						</div>
						<span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2.5 py-0.5 font-ui text-xs text-amber-400">
							<EyeOff className="size-3" />
							Vertraulich · nur KI-Tutor
						</span>
					</div>

					<div className="grid grid-cols-1 gap-4 md:grid-cols-2">
						<div className="space-y-1.5">
							<div className="flex items-center justify-between">
								<label
									htmlFor="topic-objectives"
									className="font-ui text-xs text-muted-foreground"
								>
									Lernziele (eine Zeile pro Ziel)
								</label>
								<span className="font-ui text-[11px] text-muted-foreground">
									{parsedObjectives.length} Einträge
								</span>
							</div>
							<Textarea
								id="topic-objectives"
								rows={4}
								value={draft.learningObjectivesText}
								onChange={(e) =>
									setDraft((prev) => ({
										...prev,
										learningObjectivesText: e.target.value,
									}))
								}
								placeholder={"Scheitelpunkt S(d|e) sicher ablesen\nWirkung des Parameters a erklären"}
								className="bg-card font-prose text-sm"
							/>
						</div>

						<div className="space-y-1.5">
							<div className="flex items-center justify-between">
								<label
									htmlFor="topic-misconceptions"
									className="font-ui text-xs text-muted-foreground"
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
								className="bg-card font-prose text-sm"
							/>
							<p className="font-prose text-xs text-muted-foreground">
								Wird sowohl im KI-Tutor-Prompt aktiv abgeprüft als auch für die Ursachenanalyse im Frühwarnsystem genutzt.
							</p>
						</div>

						<div className="space-y-1.5 md:col-span-2">
							<label htmlFor="topic-concepts" className="block font-ui text-xs text-muted-foreground">
								Kernbegriffe (komma- oder zeilengetrennt)
							</label>
							<Input
								id="topic-concepts"
								value={draft.keyConceptsText}
								onChange={(e) =>
									setDraft((prev) => ({ ...prev, keyConceptsText: e.target.value }))
								}
								placeholder="Normalparabel, Scheitelpunktform, Streckfaktor a, Quadratische Ergänzung"
								className="bg-card font-prose"
							/>
							{parsedConcepts.length > 0 ? (
								<div className="flex flex-wrap gap-1.5 pt-1">
									{parsedConcepts.map((concept, idx) => (
										<span
											key={`${concept}-${idx}`}
											className="rounded-full border border-border bg-card px-2 py-0.5 font-ui text-[11px] text-foreground"
										>
											{concept}
										</span>
									))}
								</div>
							) : null}
						</div>

						<div className="space-y-1.5 md:col-span-2">
							<label htmlFor="topic-hints" className="block font-ui text-xs text-muted-foreground">
								Didaktische Leitlinien
							</label>
							<Textarea
								id="topic-hints"
								rows={3}
								value={draft.pedagogicalHints}
								onChange={(e) =>
									setDraft((prev) => ({ ...prev, pedagogicalHints: e.target.value }))
								}
								placeholder="z. B. Immer zuerst grafisch veranschaulichen, bevor quadratische Ergänzung formal geübt wird."
								className="bg-card font-prose text-sm"
							/>
						</div>

						{/* Socratic strictness segmented control */}
						<div className="space-y-2 md:col-span-2">
							<span className="block font-ui text-xs text-muted-foreground">
								Sokratische Strenge
							</span>
							<div className="grid grid-cols-3 gap-1.5 rounded-md border border-border bg-card p-1">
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
												"rounded px-3 py-1.5 font-ui text-xs transition-colors",
												active
													? "bg-accent text-foreground font-medium"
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

						{/* Allow practice mode switch */}
						<div className="flex items-center justify-between gap-3 rounded-md border border-border bg-card px-3 py-2.5 md:col-span-2">
							<div>
								<p className="font-prose text-sm font-medium text-foreground">
									Übungsmodus erlauben
								</p>
								<p className="font-prose text-xs text-muted-foreground">
									Schüler:innen können neben der geführten Lektion auch gezielte Übungssitzungen starten.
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
									"relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors",
									draft.allowPracticeMode
										? "border-emerald-500/60 bg-emerald-500/30"
										: "border-border bg-background",
								].join(" ")}
							>
								<span
									className={[
										"inline-block size-4 rounded-full bg-foreground transition-transform",
										draft.allowPracticeMode ? "translate-x-5.5" : "translate-x-1",
									].join(" ")}
								/>
							</button>
						</div>
					</div>
				</section>

				{/* Live Preview of hidden background tutor instruction */}
				<div className="rounded-md border border-border bg-background/50">
					<button
						type="button"
						onClick={() => setPreviewOpen((prev) => !prev)}
						className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-accent/40"
					>
						<span className="inline-flex items-center gap-2 font-ui text-xs font-medium text-foreground">
							<Sparkles className="size-3.5 text-amber-400" />
							Live-Vorschau: Verdeckte KI-Tutor-Steuerung
						</span>
						{previewOpen ? (
							<ChevronDown className="size-4 text-muted-foreground" />
						) : (
							<ChevronRight className="size-4 text-muted-foreground" />
						)}
					</button>
					{previewOpen ? (
						<pre className="max-h-72 overflow-y-auto whitespace-pre-wrap border-t border-border bg-background p-4 font-ui text-xs leading-relaxed text-muted-foreground">
							{previewText}
						</pre>
					) : null}
				</div>

				{/* Footer Save / Delete */}
				<div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
					<div>
						{draft.id ? (
							confirmDelete ? (
								<div className="flex items-center gap-2">
									<span className="font-ui text-xs text-rose-400">Thema wirklich löschen?</span>
									<Button
										type="button"
										variant="destructive"
										size="sm"
										disabled={saving}
										onClick={handleDelete}
										className="font-ui text-xs"
									>
										Endgültig löschen
									</Button>
									<Button
										type="button"
										variant="ghost"
										size="sm"
										onClick={() => setConfirmDelete(false)}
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
									disabled={saving}
									onClick={() => setConfirmDelete(true)}
									className="font-ui text-xs text-rose-400 hover:text-rose-300"
								>
									<Trash2 className="size-3.5" />
									Löschen
								</Button>
							)
						) : null}
					</div>

					<div className="flex items-center gap-3">
						{savedToast ? (
							<span className="inline-flex items-center gap-1.5 font-ui text-xs text-emerald-400">
								<Check className="size-3.5" />
								{savedToast}
							</span>
						) : null}
						<Button
							type="submit"
							disabled={saving || !draft.title.trim() || !draft.subjectId}
							className="font-ui text-xs"
						>
							<Save className="size-3.5" />
							{saving ? "Speichere…" : "Thema speichern"}
						</Button>
					</div>
				</div>
			</form>
		</div>
	);
}

"use client";

import { useMemo, useState } from "react";
import {
	Check,
	CheckCircle2,
	ChevronDown,
	ChevronUp,
	Circle,
	Clock,
	Eye,
	Loader2,
	Lock,
	MessageCircleQuestion,
	Play,
	RotateCcw,
	Sparkles,
	Target,
} from "lucide-react";
import type {
	CurriculumTopic,
	CurriculumTreeNode,
	SubjectCurriculumTree,
	TopicDifficulty,
} from "@/src/core";
import { cn } from "@/lib/utils";

export interface CurriculumTreeViewProps {
	trees: SubjectCurriculumTree[];
	selectedSubjectId: string;
	onSelectSubject: (subjectId: string) => void;
	onLaunchTopic: (topicId: string, mode: "teach" | "practice") => void;
	onAskQuestion?: (topicId: string, question: string) => void;
	onOpenVisual?: (topic: CurriculumTopic) => void;
	/** Explicit set of topic IDs assigned by the teacher to the current student. */
	assignedTopicIds?: ReadonlySet<string>;
	/** When "assigned", filters the displayed trees down to assigned topics only. */
	scopeMode?: "assigned" | "all";
	launchingTopicId?: string | null;
	readOnly?: boolean;
}

const DIFFICULTY_LABEL: Record<TopicDifficulty, string> = {
	basis: "Basis",
	mittel: "Mittel",
	erweitert: "Erweitert",
};

function levelTitle(depth: number): string {
	if (depth === 0) return "Stufe 1: Grundlagen";
	if (depth === 1) return "Stufe 2: Vertiefung";
	if (depth === 2) return "Stufe 3: Anwendung";
	return `Stufe ${depth + 1}: Transfer`;
}

function subjectAccentColor(hue: number): string {
	return `hsl(${hue}, 58%, 46%)`;
}

function subjectSoftTint(hue: number): string {
	return `hsla(${hue}, 58%, 46%, 0.12)`;
}

function statusPillForNode(node: CurriculumTreeNode): {
	label: string;
	className: string;
	icon?: "check" | "lock";
} {
	if (node.passed) {
		return {
			label: "Bestanden ✓",
			className: "border-[#52b89a]/40 bg-[#e9f7f2] text-[#1c6b53]",
			icon: "check",
		};
	}
	if (!node.unlocked) {
		return {
			label: "Gesperrt",
			className: "border-[#e2dcd4] bg-[#f4f0eb] text-[#71717a]",
			icon: "lock",
		};
	}
	if (node.status === "struggling") {
		return {
			label: "In Arbeit",
			className: "border-[#e8b873]/50 bg-[#fef6e9] text-[#8a5111]",
		};
	}
	if (node.status === "in_progress") {
		return {
			label: "In Arbeit",
			className: "border-[#3cb7ba]/45 bg-[#e8f8f8] text-[#116568]",
		};
	}
	return {
		label: "Bereit",
		className: "border-[#e4e4e7] bg-[#f4f4f5] text-[#27272a]",
	};
}

function LevelConnectorBand({
	upperLevel,
	lowerLevel,
	edges,
}: {
	upperLevel: CurriculumTreeNode[];
	lowerLevel: CurriculumTreeNode[];
	edges: SubjectCurriculumTree["edges"];
}) {
	const connections = useMemo(() => {
		const upperIdx = new Map(upperLevel.map((n, idx) => [n.topic.id, idx]));
		const lowerIdx = new Map(lowerLevel.map((n, idx) => [n.topic.id, idx]));
		const upperCount = Math.max(1, upperLevel.length);
		const lowerCount = Math.max(1, lowerLevel.length);

		const mapped: Array<{
			key: string;
			x1: number;
			x2: number;
			satisfied: boolean;
		}> = [];

		for (const edge of edges) {
			const u = upperIdx.get(edge.from);
			const l = lowerIdx.get(edge.to);
			if (u === undefined || l === undefined) continue;
			const x1 = ((u + 0.5) / upperCount) * 100;
			const x2 = ((l + 0.5) / lowerCount) * 100;
			mapped.push({
				key: `${edge.from}->${edge.to}`,
				x1,
				x2,
				satisfied: edge.satisfied,
			});
		}
		return mapped;
	}, [upperLevel, lowerLevel, edges]);

	if (connections.length === 0) {
		return <div className="h-5" aria-hidden="true" />;
	}

	return (
		<div className="relative h-12 w-full select-none" aria-hidden="true">
			<svg
				viewBox="0 0 100 48"
				preserveAspectRatio="none"
				className="h-full w-full overflow-visible"
			>
				{connections.map((conn) => {
					const path = `M ${conn.x1} 2 C ${conn.x1} 24, ${conn.x2} 24, ${conn.x2} 44`;
					return (
						<g key={conn.key}>
							<path
								d={path}
								fill="none"
								stroke={conn.satisfied ? "#52b89a" : "#d8d8d8"}
								strokeWidth={conn.satisfied ? 2.4 : 2}
								strokeDasharray={conn.satisfied ? undefined : "4 4"}
								strokeLinecap="round"
								vectorEffect="non-scaling-stroke"
							/>
							<circle
								cx={conn.x2}
								cy={44}
								r={1.3}
								fill={conn.satisfied ? "#52b89a" : "#c7c3bd"}
							/>
						</g>
					);
				})}
			</svg>
		</div>
	);
}

function TopicTreeCard({
	node,
	subjectHue,
	expanded,
	isAssigned,
	showAssignmentBadge,
	onToggleExpanded,
	onLaunchTopic,
	onAskQuestion,
	onOpenVisual,
	launchingTopicId,
	readOnly,
}: {
	node: CurriculumTreeNode;
	subjectHue: number;
	expanded: boolean;
	isAssigned: boolean;
	showAssignmentBadge: boolean;
	onToggleExpanded: () => void;
	onLaunchTopic: (topicId: string, mode: "teach" | "practice") => void;
	onAskQuestion?: (topicId: string, question: string) => void;
	onOpenVisual?: (topic: CurriculumTopic) => void;
	launchingTopicId?: string | null;
	readOnly?: boolean;
}) {
	const pill = statusPillForNode(node);
	const masteredSet = useMemo(() => new Set(node.masteredGoalIds), [node.masteredGoalIds]);
	const isLaunching = launchingTopicId === node.topic.id;
	const goalProgressPct = Math.min(
		100,
		Math.round((node.masteredCount / Math.max(1, node.requiredGoalsToPass)) * 100),
	);
	const accentBarColor = node.unlocked ? subjectAccentColor(subjectHue) : "#d8d8d8";
	const openQuestions = node.topic.openQuestions ?? [];

	const primaryLabel =
		node.status === "in_progress" || node.status === "struggling"
			? "Weiterlernen"
			: node.passed
				? "Wiederholen"
				: "Starten";

	return (
		<article
			data-testid={`topic-card-${node.topic.id}`}
			data-assigned={isAssigned ? "true" : "false"}
			className={cn(
				"flex flex-col overflow-hidden rounded-2xl border bg-[#ffffff] transition-shadow",
				isAssigned && showAssignmentBadge
					? "border-[#3cb7ba]/70 shadow-[0_2px_10px_rgba(41,118,121,0.08)]"
					: node.unlocked
						? "border-[#e6e0d8] shadow-[0_1px_3px_rgba(24,24,27,0.04)] hover:shadow-[0_6px_18px_rgba(24,24,27,0.06)]"
						: "border-[#eae5de] bg-[#fcfbf9] opacity-90",
			)}
		>
			{/* 4px top subject accent bar */}
			<div className="h-1 w-full shrink-0" style={{ backgroundColor: accentBarColor }} />

			<div className="flex flex-1 flex-col gap-4 p-5">
				{/* Title + assignment badge + compact status pill */}
				<div className="flex items-start justify-between gap-3">
					<div className="min-w-0 space-y-1">
						<div className="flex flex-wrap items-center gap-1.5">
							{showAssignmentBadge && (
								<span
									className={cn(
										"inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold",
										isAssigned
											? "border-[#297679]/35 bg-[#ecffff] text-[#1f5c5f]"
											: "border-[#e5dfd7] bg-[#f7f4f0] text-[#71717a]",
									)}
								>
									{isAssigned ? "Dir zugewiesen" : "Im Lehrplan"}
								</span>
							)}
							{node.topic.category && (
								<span className="text-[11px] font-medium text-[#71717a]">
									{node.topic.category}
								</span>
							)}
						</div>
						<h4 className="text-base font-semibold leading-snug text-[#18181b]">
							{node.topic.title}
						</h4>
						<div className="flex flex-wrap items-center gap-2 text-xs text-[#71717a]">
							<span className="inline-flex items-center gap-1">
								<Clock className="h-3.5 w-3.5" />
								{node.topic.estimatedMinutes} Min.
							</span>
							<span aria-hidden="true">·</span>
							<span>{DIFFICULTY_LABEL[node.topic.difficulty]}</span>
							{node.activeMinutes > 0 && (
								<>
									<span aria-hidden="true">·</span>
									<span>{node.activeMinutes} Min. geübt</span>
								</>
							)}
						</div>
					</div>
					<span
						className={cn(
							"inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
							pill.className,
						)}
					>
						{pill.icon === "lock" && <Lock className="h-3 w-3" />}
						{pill.label}
					</span>
				</div>

				{/* Short topic description */}
				{node.topic.description && (
					<p className="line-clamp-2 text-sm leading-relaxed text-[#52525b]">
						{node.topic.description}
					</p>
				)}

				{/* Goal Progress Bar & Expandable Checklist */}
				<div className="rounded-xl border border-[#efeae3] bg-[#faf8f5] p-3.5">
					<button
						type="button"
						onClick={onToggleExpanded}
						aria-expanded={expanded}
						className="flex w-full items-center justify-between gap-2 text-left"
					>
						<div className="flex items-center gap-2 text-xs font-medium text-[#27272a]">
							<Target className="h-3.5 w-3.5 shrink-0 text-[#3cb7ba]" />
							<span>
								Erreichte Ziele: <strong>{node.masteredCount}</strong> /{" "}
								<strong>{node.requiredGoalsToPass}</strong> benötigt
							</span>
							<span className="text-[#71717a]">({node.goals.length} gesamt)</span>
						</div>
						<span className="inline-flex items-center gap-1 text-xs font-medium text-[#71717a] hover:text-[#18181b]">
							{expanded ? "Ziele ausblenden" : "Ziele anzeigen"}
							{expanded ? (
								<ChevronUp className="h-3.5 w-3.5" />
							) : (
								<ChevronDown className="h-3.5 w-3.5" />
							)}
						</span>
					</button>

					{/* Mini mastery progress bar */}
					<div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#e8e2da]">
						<div
							className="h-full rounded-full transition-all duration-300"
							style={{
								width: `${goalProgressPct}%`,
								backgroundColor: node.passed ? "#52b89a" : "#3cb7ba",
							}}
						/>
					</div>

					{/* Expandable checklist of concrete CurriculumGoals */}
					{expanded && (
						<ul className="mt-3 space-y-2 border-t border-[#ece6de] pt-2.5">
							{node.goals.map((goal) => {
								const isMastered = masteredSet.has(goal.id);
								return (
									<li key={goal.id} className="flex items-start gap-2 text-xs leading-relaxed">
										{isMastered ? (
											<CheckCircle2
												className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#52b89a]"
												aria-label="Erreicht"
											/>
										) : (
											<Circle
												className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a1a1aa]"
												aria-label="Offen"
											/>
										)}
										<span
											className={cn(
												isMastered ? "font-medium text-[#18181b]" : "text-[#52525b]",
											)}
										>
											{goal.title}
										</span>
									</li>
								);
							})}
						</ul>
					)}
				</div>

				{/* Guided open questions students can click to ask the AI */}
				{!readOnly && node.unlocked && openQuestions.length > 0 && onAskQuestion && (
					<div className="space-y-2 rounded-xl border border-[#d9efef] bg-[#f4fbfb] p-3">
						<p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#1f5c5f]">
							<MessageCircleQuestion className="h-3.5 w-3.5 shrink-0 text-[#297679]" />
							Offene Fragen — klicke, um die KI zu fragen:
						</p>
						<div className="flex flex-col gap-1.5">
							{openQuestions.slice(0, 3).map((q) => (
								<button
									key={q}
									type="button"
									disabled={isLaunching}
									onClick={() => onAskQuestion(node.topic.id, q)}
									className="rounded-lg border border-[#cde5e6] bg-white px-2.5 py-1.5 text-left text-xs leading-snug text-[#18181b] transition-colors hover:border-[#297679] hover:bg-[#ecffff] disabled:opacity-50"
								>
									„{q}“
								</button>
							))}
						</div>
					</div>
				)}

				{/* Gentle unlock notice when locked */}
				{!node.unlocked && node.blockingParentTitles.length > 0 && (
					<div className="inline-flex items-center gap-2 rounded-xl border border-[#e5dfd7] bg-[#f5f1ed] px-3 py-2 text-xs text-[#52525b]">
						<Lock className="h-3.5 w-3.5 shrink-0 text-[#71717a]" />
						<span>
							Schalte frei durch:{" "}
							<strong className="font-medium text-[#27272a]">
								{node.blockingParentTitles.join(", ")}
							</strong>
						</span>
					</div>
				)}

				{/* Action footer */}
				<div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
					<div className="flex flex-wrap items-center gap-3">
						{!readOnly && node.unlocked && (
							<>
								<button
									type="button"
									disabled={isLaunching}
									onClick={() => onLaunchTopic(node.topic.id, "teach")}
									className="inline-flex items-center gap-1.5 rounded-full bg-[#3cb7ba] px-4 py-2 text-sm font-medium text-[#09090b] transition-colors hover:bg-[#32a3a6] disabled:opacity-60"
								>
									{isLaunching ? (
										<Loader2 className="h-3.5 w-3.5 animate-spin" />
									) : node.passed ? (
										<RotateCcw className="h-3.5 w-3.5" />
									) : (
										<Play className="h-3.5 w-3.5 fill-current" />
									)}
									{primaryLabel}
								</button>

								{node.topic.teacherGuidance.allowPracticeMode && (
									<button
										type="button"
										disabled={isLaunching}
										onClick={() => onLaunchTopic(node.topic.id, "practice")}
										className="text-sm font-medium text-[#52525b] underline-offset-4 transition-colors hover:text-[#09090b] hover:underline disabled:opacity-50"
									>
										Üben
									</button>
								)}
							</>
						)}
						{readOnly && (
							<span className="text-xs font-medium text-[#71717a]">
								{node.unlocked ? "Freigeschaltet im Lernpfad" : "Voraussetzung erforderlich"}
							</span>
						)}
					</div>

					{node.visualIds.length > 0 && onOpenVisual && (
						<button
							type="button"
							onClick={() => onOpenVisual(node.topic)}
							className="inline-flex items-center gap-1.5 rounded-full border border-[#3cb7ba] bg-[#ffffff] px-3.5 py-1.5 text-xs font-medium text-[#0f6d70] transition-colors hover:bg-[#e8f8f8]"
						>
							<Sparkles className="h-3.5 w-3.5" />
							Interaktive Grafik
						</button>
					)}
				</div>
			</div>
		</article>
	);
}

export function CurriculumTreeView({
	trees,
	selectedSubjectId,
	onSelectSubject,
	onLaunchTopic,
	onAskQuestion,
	onOpenVisual,
	assignedTopicIds,
	scopeMode = "all",
	launchingTopicId = null,
	readOnly = false,
}: CurriculumTreeViewProps) {
	// Expand active or first-root cards cleanly on demand via local toggle map.
	const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});

	const scopedTrees = useMemo(() => {
		if (scopeMode !== "assigned" || !assignedTopicIds) return trees;
		return trees
			.map((tree) => {
				const levels = tree.levels
					.map((lvl) => lvl.filter((n) => assignedTopicIds.has(n.topic.id)))
					.filter((lvl) => lvl.length > 0);
				if (levels.length === 0) return null;
				const keptIds = new Set(levels.flat().map((n) => n.topic.id));
				const nodes = levels.flat();
				return {
					...tree,
					levels,
					edges: tree.edges.filter((e) => keptIds.has(e.from) && keptIds.has(e.to)),
					totalTopics: nodes.length,
					passedTopics: nodes.filter((n) => n.passed).length,
					totalGoals: nodes.reduce((s, n) => s + n.goals.length, 0),
					masteredGoals: nodes.reduce((s, n) => s + n.masteredCount, 0),
				};
			})
			.filter((t): t is SubjectCurriculumTree => t !== null);
	}, [trees, scopeMode, assignedTopicIds]);

	const normalizedSelection =
		selectedSubjectId && scopedTrees.some((t) => t.subject.id === selectedSubjectId)
			? selectedSubjectId
			: "all";

	const visibleTrees = useMemo(
		() =>
			normalizedSelection === "all"
				? scopedTrees
				: scopedTrees.filter((t) => t.subject.id === normalizedSelection),
		[scopedTrees, normalizedSelection],
	);

	const isNodeExpanded = (node: CurriculumTreeNode): boolean => {
		const explicit = expandedMap[node.topic.id];
		if (explicit !== undefined) return explicit;
		return node.status === "in_progress" || node.status === "struggling";
	};

	const toggleNode = (topicId: string, currentlyExpanded: boolean) => {
		setExpandedMap((prev) => ({ ...prev, [topicId]: !currentlyExpanded }));
	};

	if (scopedTrees.length === 0) {
		return (
			<section className="rounded-3xl border border-[#e6dfd7] bg-[#f5f1ed] p-8 text-center">
				<div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ffffff] text-[#3cb7ba] shadow-xs">
					<Eye className="h-5 w-5" />
				</div>
				<h3 className="mt-3 text-base font-semibold text-[#18181b]">
					Noch kein Lernpfad angelegt
				</h3>
				<p className="mx-auto mt-1 max-w-md text-sm text-[#52525b]">
					Für diese Klasse wurden noch keine Themen mit Lernzielen erstellt. Sobald Themen angelegt
					sind, erscheint hier der aufbauende Lernbaum.
				</p>
			</section>
		);
	}

	return (
		<div className="space-y-6">
			{/* Calm Zebis subject filter pill row */}
			<nav
				aria-label="Fächer filtern"
				className="flex flex-wrap items-center gap-2"
			>
				<button
					type="button"
					onClick={() => onSelectSubject("all")}
					className={cn(
						"inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
						normalizedSelection === "all"
							? "border-[#3cb7ba] bg-[#3cb7ba] text-[#09090b]"
							: "border-[#e4ddd5] bg-[#ffffff] text-[#3f3f46] hover:bg-[#f5f1ed]",
					)}
				>
					<span>Alle Fächer</span>
					<span
						className={cn(
							"rounded-full px-2 py-0.5 text-xs",
							normalizedSelection === "all"
								? "bg-[#09090b]/10 text-[#09090b]"
								: "bg-[#f5f1ed] text-[#71717a]",
						)}
					>
						{scopedTrees.length}
					</span>
				</button>

				{scopedTrees.map((tree) => {
					const active = normalizedSelection === tree.subject.id;
					return (
						<button
							key={tree.subject.id}
							type="button"
							onClick={() => onSelectSubject(tree.subject.id)}
							className={cn(
								"inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-colors",
								active
									? "border-[#3cb7ba] bg-[#3cb7ba] text-[#09090b]"
									: "border-[#e4ddd5] bg-[#ffffff] text-[#3f3f46] hover:bg-[#f5f1ed]",
							)}
						>
							<span
								className="h-2.5 w-2.5 shrink-0 rounded-full"
								style={{
									backgroundColor: active
										? "#09090b"
										: subjectAccentColor(tree.subject.hue),
								}}
							/>
							<span>{tree.subject.name}</span>
							<span
								className={cn(
									"text-xs font-normal",
									active ? "text-[#09090b]/80" : "text-[#71717a]",
								)}
							>
								{tree.passedTopics}/{tree.totalTopics} Themen · {tree.masteredGoals}/
								{tree.totalGoals} Ziele
							</span>
						</button>
					);
				})}
			</nav>

			{/* Subject curriculum trees */}
			<div className="space-y-6">
				{visibleTrees.map((tree) => {
					const overallPct =
						tree.totalGoals > 0
							? Math.round((tree.masteredGoals / tree.totalGoals) * 100)
							: 0;
					const allDone = tree.totalGoals > 0 && tree.masteredGoals >= tree.totalGoals;

					return (
						<section
							key={tree.subject.id}
							className="rounded-3xl border border-[#e6dfd7] bg-[#f5f1ed] p-6 md:p-8"
						>
							{/* Subject header + overall goal progress bar */}
							<header className="flex flex-col gap-4 border-b border-[#e6dfd7] pb-5 md:flex-row md:items-end md:justify-between">
								<div className="flex items-start gap-3.5">
									<div
										className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-semibold"
										style={{
											backgroundColor: subjectSoftTint(tree.subject.hue),
											color: subjectAccentColor(tree.subject.hue),
										}}
									>
										{tree.subject.shortCode}
									</div>
									<div>
										<h3 className="text-xl font-semibold tracking-tight text-[#18181b]">
											{tree.subject.name}
										</h3>
										{tree.subject.description && (
											<p className="mt-0.5 max-w-2xl text-sm text-[#52525b]">
												{tree.subject.description}
											</p>
										)}
									</div>
								</div>

								<div className="w-full md:w-64">
									<div className="flex items-center justify-between text-xs font-medium text-[#3f3f46]">
										<span className="inline-flex items-center gap-1">
											{allDone && <Check className="h-3.5 w-3.5 text-[#52b89a]" />}
											{tree.masteredGoals} von {tree.totalGoals} Lernzielen erreicht
										</span>
										<span className="text-[#71717a]">{overallPct}%</span>
									</div>
									<div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#e4ddd4]">
										<div
											className="h-full rounded-full transition-all duration-300"
											style={{
												width: `${overallPct}%`,
												backgroundColor: allDone ? "#52b89a" : "#3cb7ba",
											}}
										/>
									</div>
								</div>
							</header>

							{/* Layered dependency tree */}
							<div className="mt-6">
								{tree.levels.map((levelNodes, levelIdx) => (
									<div key={`${tree.subject.id}-level-${levelIdx}`}>
										{levelIdx > 0 && (
											<LevelConnectorBand
												upperLevel={tree.levels[levelIdx - 1] ?? []}
												lowerLevel={levelNodes}
												edges={tree.edges}
											/>
										)}

										<div className="space-y-3">
											<div className="flex items-center gap-2">
												<span className="rounded-full bg-[#eae4dc] px-3 py-1 text-xs font-semibold tracking-wide text-[#52525b]">
													{levelTitle(levelIdx)}
												</span>
											</div>

											<div
												className={cn(
													"grid gap-4",
													levelNodes.length === 1
														? "mx-auto max-w-2xl grid-cols-1"
														: levelNodes.length === 2
															? "grid-cols-1 md:grid-cols-2"
															: "grid-cols-1 md:grid-cols-2 lg:grid-cols-3",
												)}
											>
												{levelNodes.map((node) => {
													const expanded = isNodeExpanded(node);
													const isAssigned =
														assignedTopicIds === undefined ||
														assignedTopicIds.has(node.topic.id);
													return (
														<TopicTreeCard
															key={node.topic.id}
															node={node}
															subjectHue={tree.subject.hue}
															expanded={expanded}
															isAssigned={isAssigned}
															showAssignmentBadge={
																assignedTopicIds !== undefined && scopeMode === "all"
															}
															onToggleExpanded={() => toggleNode(node.topic.id, expanded)}
															onLaunchTopic={onLaunchTopic}
															onAskQuestion={onAskQuestion}
															onOpenVisual={onOpenVisual}
															launchingTopicId={launchingTopicId}
															readOnly={readOnly}
														/>
													);
												})}
											</div>
										</div>
									</div>
								))}
							</div>
						</section>
					);
				})}
			</div>
		</div>
	);
}

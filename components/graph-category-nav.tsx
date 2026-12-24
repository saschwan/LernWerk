"use client";

import { useMemo, useState } from "react";
import {
	ChevronDownIcon,
	ChevronRightIcon,
	CompassIcon,
	FocusIcon,
	LayersIcon,
	Maximize2Icon,
	MinusIcon,
	PlusIcon,
	SearchIcon,
	SparklesIcon,
	XIcon,
} from "lucide-react";
import {
	placementOf,
	type GraphChain,
	type GraphNode,
	type GraphSnapshot,
	type SourceFolder,
	type SourceOrganization,
} from "@/src/core";
import { clusterHue } from "./cluster-geometry.ts";
import { isImpNodeId } from "./graph-canvas.ts";

// ─── Public types ───────────────────────────────────────────────────────────

export interface GraphCategorySubjectInput {
	id: string;
	name: string;
	hue: number;
	folderId?: string;
	shortCode?: string;
}

export interface GraphNodeStatusInfo {
	status: "mastered" | "in_progress" | "struggling" | "neutral";
}

export interface GraphAtlasCluster {
	id: string;
	label: string;
	nodeIds: string[];
	chainCount: number;
	hue: number;
	nodes: Array<{
		id: string;
		name: string;
		statement: string;
		status: GraphNodeStatusInfo["status"];
	}>;
	masteredCount: number;
	strugglingCount: number;
}

export interface GraphAtlasCategory {
	id: string;
	name: string;
	shortCode?: string;
	hue: number;
	folderId: string | null;
	clusters: GraphAtlasCluster[];
	nodeIds: string[];
	chainCount: number;
	masteredCount: number;
	strugglingCount: number;
}

export interface BuildGraphCategoryAtlasParams {
	snapshot: GraphSnapshot;
	organization?: SourceOrganization | null;
	subjects?: ReadonlyArray<GraphCategorySubjectInput> | null;
	nodeStatuses?: Readonly<Record<string, GraphNodeStatusInfo>> | null;
	locale?: "de" | "en";
}

export interface GraphCategoryNavProps {
	atlas: GraphAtlasCategory[];
	activeCategoryId: string | null;
	activeClusterId: string | null;
	isolateActive: boolean;
	showMasteryColors: boolean;
	hasMasteryData: boolean;
	onSelectCategory: (categoryId: string | null) => void;
	onSelectCluster: (categoryId: string, clusterId: string) => void;
	onSelectNode: (nodeId: string) => void;
	onToggleIsolate: () => void;
	onToggleMasteryColors: () => void;
	onZoomIn: () => void;
	onZoomOut: () => void;
	onResetView: () => void;
	locale?: "de" | "en";
}

/** Shared status hex palette (emerald / amber / rose) matching the canvas
 *  accent rings and the toolbar legend. */
export const MASTERY_STATUS_COLORS = {
	mastered: "#22c55e",
	in_progress: "#f59e0b",
	struggling: "#ef4444",
} as const;

// ─── Pure atlas builder (DOM-free, unit-tested) ─────────────────────────────

const UNFILED_CATEGORY_ID = "__unfiled__";
const UNFILED_HUE = 215;

const nameCollator = new Intl.Collator("de", { sensitivity: "base", numeric: true });

function fileBasename(filePath: string | undefined): string | null {
	if (!filePath) return null;
	const parts = filePath.split(/[\\/]/).filter(Boolean);
	return parts.length > 0 ? parts[parts.length - 1]! : null;
}

function countChainsForNodes(
	nodeIdSet: ReadonlySet<string>,
	chains: ReadonlyArray<Pick<GraphChain, "premises" | "conclusion">>,
): number {
	let count = 0;
	for (const chain of chains) {
		if (nodeIdSet.has(chain.conclusion) || chain.premises.some((p) => nodeIdSet.has(p))) {
			count++;
		}
	}
	return count;
}

function resolveTopLevelFolder(
	folderId: string | null,
	folderById: ReadonlyMap<string, SourceFolder>,
): SourceFolder | null {
	if (!folderId) return null;
	const seen = new Set<string>();
	let current = folderById.get(folderId) ?? null;
	while (current && current.parentId !== null && !seen.has(current.id)) {
		seen.add(current.id);
		const parent = folderById.get(current.parentId);
		if (!parent) break;
		current = parent;
	}
	return current;
}

function sourceDisplayLabel(
	sourceId: string,
	explicitLabel: string | null | undefined,
	snapshot: GraphSnapshot,
	organization: SourceOrganization | null | undefined,
	locale: "de" | "en",
): string {
	const trimmedExplicit = explicitLabel?.trim();
	if (trimmedExplicit) return trimmedExplicit;
	const placementName = organization ? placementOf(organization, sourceId)?.name?.trim() : undefined;
	if (placementName) return placementName;
	const sessionTitle = snapshot.sessions[sourceId]?.trim();
	if (sessionTitle) return sessionTitle;
	const basename = fileBasename(snapshot.fileSources[sourceId]);
	if (basename) return basename;
	if (sourceId === "__unassigned__") {
		return locale === "en" ? "Other Concepts" : "Weitere Konzepte";
	}
	return locale === "en" ? "Topic" : "Thema";
}

/**
 * Pure projection from a GraphSnapshot (+ optional SourceOrganization,
 * subjects, and per-node mastery status) into a navigable category → cluster
 * → concept atlas.
 */
export function buildGraphCategoryAtlas(params: BuildGraphCategoryAtlasParams): GraphAtlasCategory[] {
	const { snapshot, organization, subjects, nodeStatuses, locale = "de" } = params;
	const rawPropositions =
		snapshot.propositions.length > 0
			? snapshot.propositions
			: snapshot.nodes.filter((n) => !isImpNodeId(n.id));
	const propositions = rawPropositions.filter((n) => !isImpNodeId(n.id));
	if (propositions.length === 0) return [];

	const propById = new Map<string, GraphNode>();
	for (const p of propositions) propById.set(p.id, p);

	const statusOf = (id: string): GraphNodeStatusInfo["status"] =>
		nodeStatuses?.[id]?.status ?? "neutral";

	// 1. Build clusters from snapshot.clusters, plus synthetic source groups
	//    for any proposition outside snapshot.clusters (e.g. small sessions).
	const assignedNodeIds = new Set<string>();
	const rawGroups: Array<{ id: string; explicitLabel: string | null; memberIds: string[] }> = [];

	for (const cluster of snapshot.clusters) {
		const memberIds: string[] = [];
		const seen = new Set<string>();
		for (const id of cluster.members) {
			if (!propById.has(id) || seen.has(id)) continue;
			seen.add(id);
			memberIds.push(id);
			assignedNodeIds.add(id);
		}
		if (memberIds.length > 0) {
			rawGroups.push({ id: cluster.id, explicitLabel: cluster.label, memberIds });
		}
	}

	const leftoverBySource = new Map<string, string[]>();
	for (const prop of propositions) {
		if (assignedNodeIds.has(prop.id)) continue;
		const sourceId =
			snapshot.nodeSessions[prop.id]?.[0] ??
			prop.provenance[0]?.chatId ??
			"__unassigned__";
		const list = leftoverBySource.get(sourceId) ?? [];
		list.push(prop.id);
		leftoverBySource.set(sourceId, list);
	}
	for (const [sourceId, memberIds] of leftoverBySource) {
		rawGroups.push({ id: sourceId, explicitLabel: null, memberIds });
	}

	const builtClusters: GraphAtlasCluster[] = rawGroups.map((group) => {
		const nodes = group.memberIds
			.map((id) => {
				const prop = propById.get(id)!;
				return {
					id: prop.id,
					name: prop.name,
					statement: prop.statement,
					status: statusOf(prop.id),
				};
			})
			.sort((a, b) => nameCollator.compare(a.name, b.name) || a.id.localeCompare(b.id));
		const nodeIds = nodes.map((n) => n.id);
		const nodeIdSet = new Set(nodeIds);
		let masteredCount = 0;
		let strugglingCount = 0;
		for (const n of nodes) {
			if (n.status === "mastered") masteredCount++;
			else if (n.status === "struggling") strugglingCount++;
		}
		return {
			id: group.id,
			label: sourceDisplayLabel(group.id, group.explicitLabel, snapshot, organization, locale),
			nodeIds,
			chainCount: countChainsForNodes(nodeIdSet, snapshot.chains),
			hue: clusterHue(group.id),
			nodes,
			masteredCount,
			strugglingCount,
		};
	});

	const subjectList = subjects ?? [];
	const subjectIndexById = new Map<string, number>();
	subjectList.forEach((s, idx) => subjectIndexById.set(s.id, idx));

	const matchSubjectForFolder = (folder: SourceFolder): GraphCategorySubjectInput | undefined => {
		const byFolderId = subjectList.find((s) => s.folderId !== undefined && s.folderId === folder.id);
		if (byFolderId) return byFolderId;
		const lower = folder.name.trim().toLowerCase();
		return subjectList.find((s) => s.name.trim().toLowerCase() === lower);
	};

	const matchSubjectByName = (label: string): GraphCategorySubjectInput | undefined => {
		const lower = label.trim().toLowerCase();
		return subjectList.find((s) => s.name.trim().toLowerCase() === lower);
	};

	const folders = organization?.folders ?? [];
	const hasFolders = folders.length > 0;

	// 2a. No folders at all: promote each cluster to a top-level navigable category.
	if (!hasFolders) {
		const categories: GraphAtlasCategory[] = builtClusters.map((cluster) => {
			const matchedSubject = matchSubjectByName(cluster.label);
			return {
				id: matchedSubject?.id ?? cluster.id,
				name: matchedSubject?.name ?? cluster.label,
				...(matchedSubject?.shortCode ? { shortCode: matchedSubject.shortCode } : {}),
				hue: matchedSubject?.hue ?? cluster.hue,
				folderId: null,
				clusters: [cluster],
				nodeIds: [...cluster.nodeIds],
				chainCount: cluster.chainCount,
				masteredCount: cluster.masteredCount,
				strugglingCount: cluster.strugglingCount,
			};
		});
		return categories.sort(
			(a, b) =>
				b.nodeIds.length - a.nodeIds.length ||
				nameCollator.compare(a.name, b.name) ||
				a.id.localeCompare(b.id),
		);
	}

	// 2b. Folders exist: group clusters by top-level folder (matching subjects
	//     by folderId or case-insensitive name); unfiled clusters land in
	//     "Weitere Themen" / "Other Topics".
	const folderById = new Map<string, SourceFolder>();
	for (const f of folders) folderById.set(f.id, f);

	const clusterTopFolder = (cluster: GraphAtlasCluster): SourceFolder | null => {
		if (!organization) return null;
		const directPlacement = placementOf(organization, cluster.id)?.folderId ?? null;
		const directTop = resolveTopLevelFolder(directPlacement, folderById);
		if (directTop) return directTop;

		const counts = new Map<string, { folder: SourceFolder; count: number }>();
		for (const nodeId of cluster.nodeIds) {
			const sources =
				snapshot.nodeSessions[nodeId] ??
				propById.get(nodeId)?.provenance.map((p) => p.chatId) ??
				[];
			for (const src of sources) {
				const placed = placementOf(organization, src)?.folderId ?? null;
				const top = resolveTopLevelFolder(placed, folderById);
				if (!top) continue;
				const entry = counts.get(top.id);
				if (entry) entry.count++;
				else counts.set(top.id, { folder: top, count: 1 });
			}
		}
		let best: { folder: SourceFolder; count: number } | null = null;
		for (const entry of counts.values()) {
			if (
				!best ||
				entry.count > best.count ||
				(entry.count === best.count && entry.folder.id < best.folder.id)
			) {
				best = entry;
			}
		}
		return best?.folder ?? null;
	};

	const buckets = new Map<
		string,
		{
			id: string;
			name: string;
			shortCode?: string;
			hue: number;
			folderId: string | null;
			subjectOrder: number | null;
			isUnfiled: boolean;
			clusters: GraphAtlasCluster[];
		}
	>();

	for (const cluster of builtClusters) {
		const topFolder = clusterTopFolder(cluster);
		if (topFolder) {
			const matchedSubject = matchSubjectForFolder(topFolder);
			const key = `folder:${topFolder.id}`;
			let bucket = buckets.get(key);
			if (!bucket) {
				bucket = {
					id: matchedSubject?.id ?? topFolder.id,
					name: matchedSubject?.name ?? topFolder.name,
					shortCode: matchedSubject?.shortCode,
					hue: matchedSubject?.hue ?? clusterHue(topFolder.id),
					folderId: topFolder.id,
					subjectOrder:
						matchedSubject !== undefined ? (subjectIndexById.get(matchedSubject.id) ?? null) : null,
					isUnfiled: false,
					clusters: [],
				};
				buckets.set(key, bucket);
			}
			bucket.clusters.push(cluster);
		} else {
			let bucket = buckets.get(UNFILED_CATEGORY_ID);
			if (!bucket) {
				bucket = {
					id: UNFILED_CATEGORY_ID,
					name: locale === "en" ? "Other Topics" : "Weitere Themen",
					hue: UNFILED_HUE,
					folderId: null,
					subjectOrder: null,
					isUnfiled: true,
					clusters: [],
				};
				buckets.set(UNFILED_CATEGORY_ID, bucket);
			}
			bucket.clusters.push(cluster);
		}
	}

	const sortedBuckets = [...buckets.values()].sort((a, b) => {
		if (a.isUnfiled !== b.isUnfiled) return a.isUnfiled ? 1 : -1;
		if (a.subjectOrder !== null && b.subjectOrder !== null) return a.subjectOrder - b.subjectOrder;
		if (a.subjectOrder !== null) return -1;
		if (b.subjectOrder !== null) return 1;
		return nameCollator.compare(a.name, b.name) || a.id.localeCompare(b.id);
	});

	return sortedBuckets.map((bucket) => {
		const clusters = [...bucket.clusters].sort(
			(a, b) =>
				b.nodeIds.length - a.nodeIds.length ||
				nameCollator.compare(a.label, b.label) ||
				a.id.localeCompare(b.id),
		);
		const nodeIdSet = new Set<string>();
		const nodeIds: string[] = [];
		for (const c of clusters) {
			for (const id of c.nodeIds) {
				if (nodeIdSet.has(id)) continue;
				nodeIdSet.add(id);
				nodeIds.push(id);
			}
		}
		let masteredCount = 0;
		let strugglingCount = 0;
		for (const id of nodeIds) {
			const st = statusOf(id);
			if (st === "mastered") masteredCount++;
			else if (st === "struggling") strugglingCount++;
		}
		return {
			id: bucket.id,
			name: bucket.name,
			...(bucket.shortCode ? { shortCode: bucket.shortCode } : {}),
			hue: bucket.hue,
			folderId: bucket.folderId,
			clusters,
			nodeIds,
			chainCount: countChainsForNodes(nodeIdSet, snapshot.chains),
			masteredCount,
			strugglingCount,
		};
	});
}

/**
 * Resolve a deep-link query (`?fach=...`) to a category id in the atlas.
 * Matches in priority order: exact `id`, exact `folderId`, then
 * case-insensitive trimmed `name`. Returns `null` if unknown or blank.
 */
export function resolveInitialCategoryId(
	atlas: ReadonlyArray<GraphAtlasCategory>,
	rawQuery: string | null | undefined,
): string | null {
	const trimmed = rawQuery?.trim();
	if (!trimmed) return null;

	const byId = atlas.find((cat) => cat.id === trimmed);
	if (byId) return byId.id;

	const byFolderId = atlas.find((cat) => cat.folderId !== null && cat.folderId === trimmed);
	if (byFolderId) return byFolderId.id;

	const lower = trimmed.toLowerCase();
	const byName = atlas.find((cat) => cat.name.trim().toLowerCase() === lower);
	if (byName) return byName.id;

	return null;
}

// ─── Localized copy ─────────────────────────────────────────────────────────

const COPY = {
	de: {
		allSubjects: "Alle Fächer",
		allSubjectsEsc: "Alle Fächer (Esc)",
		categories: "Kategorien",
		atlasTitle: "Kategorien-Atlas",
		searchPlaceholder: "Kategorie oder Konzept suchen…",
		clearSearch: "Suche leeren",
		closeAtlas: "Atlas schließen",
		graphRoot: "Wissensgraph",
		overview: "Übersicht",
		noResults: "Keine passenden Kategorien oder Konzepte.",
		focus: "Fokus",
		focusTitle: "Andere Kategorien abblenden",
		mastery: "Lernstatus",
		masteryTitle: "Lernstatus auf Knoten anzeigen",
		mastered: "Gefestigt",
		masteredPctSuffix: "gefestigt",
		inProgress: "In Übung",
		struggling: "Hilfe nötig",
		zoomIn: "Vergrößern",
		zoomOut: "Verkleinern",
		resetView: "Alles einpassen",
		conceptSingular: "Konzept",
		conceptsSuffix: "Konzepte",
		chainsSuffix: "Ketten",
		chainSingular: "Kette",
	},
	en: {
		allSubjects: "All Subjects",
		allSubjectsEsc: "All Subjects (Esc)",
		categories: "Categories",
		atlasTitle: "Category Atlas",
		searchPlaceholder: "Search category or concept…",
		clearSearch: "Clear search",
		closeAtlas: "Close atlas",
		graphRoot: "Knowledge Graph",
		overview: "Overview",
		noResults: "No matching categories or concepts.",
		focus: "Focus",
		focusTitle: "Dim other categories",
		mastery: "Mastery",
		masteryTitle: "Show mastery status on nodes",
		mastered: "Mastered",
		masteredPctSuffix: "mastered",
		inProgress: "In Progress",
		struggling: "Needs Help",
		zoomIn: "Zoom in",
		zoomOut: "Zoom out",
		resetView: "Fit all",
		conceptSingular: "concept",
		conceptsSuffix: "concepts",
		chainsSuffix: "chains",
		chainSingular: "chain",
	},
} as const;

function statusDotColor(status: GraphNodeStatusInfo["status"]): string | null {
	if (status === "mastered") return MASTERY_STATUS_COLORS.mastered;
	if (status === "in_progress") return MASTERY_STATUS_COLORS.in_progress;
	if (status === "struggling") return MASTERY_STATUS_COLORS.struggling;
	return null;
}

// ─── Floating navigation component ──────────────────────────────────────────

export function GraphCategoryNav({
	atlas,
	activeCategoryId,
	activeClusterId,
	isolateActive,
	showMasteryColors,
	hasMasteryData,
	onSelectCategory,
	onSelectCluster,
	onSelectNode,
	onToggleIsolate,
	onToggleMasteryColors,
	onZoomIn,
	onZoomOut,
	onResetView,
	locale = "de",
}: GraphCategoryNavProps) {
	const t = COPY[locale];
	const [atlasOpen, setAtlasOpen] = useState(false);
	const [atlasQuery, setAtlasQuery] = useState("");
	const [expandedCategories, setExpandedCategories] = useState<Set<string>>(() => new Set());
	const [expandedClusters, setExpandedClusters] = useState<Set<string>>(() => new Set());

	const totalNodeCount = useMemo(() => {
		const unique = new Set<string>();
		for (const cat of atlas) {
			for (const id of cat.nodeIds) unique.add(id);
		}
		return unique.size;
	}, [atlas]);

	const activeCategory = useMemo(
		() => atlas.find((c) => c.id === activeCategoryId) ?? null,
		[atlas, activeCategoryId],
	);
	const activeCluster = useMemo(
		() => activeCategory?.clusters.find((cl) => cl.id === activeClusterId) ?? null,
		[activeCategory, activeClusterId],
	);

	const trimmedQuery = atlasQuery.trim().toLowerCase();
	const filteredAtlas = useMemo(() => {
		if (!trimmedQuery) return atlas;
		const out: GraphAtlasCategory[] = [];
		for (const cat of atlas) {
			const catMatches =
				cat.name.toLowerCase().includes(trimmedQuery) ||
				(cat.shortCode?.toLowerCase().includes(trimmedQuery) ?? false);
			if (catMatches) {
				out.push(cat);
				continue;
			}
			const matchingClusters: GraphAtlasCluster[] = [];
			for (const cluster of cat.clusters) {
				if (cluster.label.toLowerCase().includes(trimmedQuery)) {
					matchingClusters.push(cluster);
					continue;
				}
				const matchingNodes = cluster.nodes.filter(
					(n) =>
						n.name.toLowerCase().includes(trimmedQuery) ||
						n.statement.toLowerCase().includes(trimmedQuery),
				);
				if (matchingNodes.length > 0) {
					matchingClusters.push({
						...cluster,
						nodes: matchingNodes,
						nodeIds: matchingNodes.map((n) => n.id),
					});
				}
			}
			if (matchingClusters.length > 0) {
				out.push({ ...cat, clusters: matchingClusters });
			}
		}
		return out;
	}, [atlas, trimmedQuery]);

	const toggleCategoryExpand = (catId: string) => {
		setExpandedCategories((prev) => {
			const next = new Set(prev);
			if (next.has(catId)) next.delete(catId);
			else next.add(catId);
			return next;
		});
	};

	const toggleClusterExpand = (clusterKey: string) => {
		setExpandedClusters((prev) => {
			const next = new Set(prev);
			if (next.has(clusterKey)) next.delete(clusterKey);
			else next.add(clusterKey);
			return next;
		});
	};

	const handleSelectCategory = (catId: string | null) => {
		onSelectCategory(catId);
		if (catId) {
			setExpandedCategories((prev) => {
				if (prev.has(catId)) return prev;
				const next = new Set(prev);
				next.add(catId);
				return next;
			});
		}
	};

	const handleSelectCluster = (catId: string, clusterId: string) => {
		onSelectCluster(catId, clusterId);
		const key = `${catId}::${clusterId}`;
		setExpandedCategories((prev) => {
			if (prev.has(catId)) return prev;
			const next = new Set(prev);
			next.add(catId);
			return next;
		});
		setExpandedClusters((prev) => {
			if (prev.has(key)) return prev;
			const next = new Set(prev);
			next.add(key);
			return next;
		});
	};

	const summaryNodeCount = activeCluster
		? activeCluster.nodeIds.length
		: (activeCategory?.nodeIds.length ?? 0);
	const summaryChainCount = activeCluster
		? activeCluster.chainCount
		: (activeCategory?.chainCount ?? 0);
	const summaryMasteredCount = activeCluster
		? activeCluster.masteredCount
		: (activeCategory?.masteredCount ?? 0);
	const summaryMasteredPct =
		summaryNodeCount > 0 ? Math.round((summaryMasteredCount / summaryNodeCount) * 100) : 0;

	return (
		<>
			{/* 1. Top-Left Stack (non-overlapping below the 36px top chrome row):
			    Category Pill Bar -> optional Focused Category Summary Chip -> Collapsible Atlas */}
			{atlas.length > 0 && (
				<div className="pointer-events-none absolute inset-x-3 bottom-4 top-14 z-10 flex flex-col items-start gap-2">
					{/* 1a. Top Category Pill Bar */}
					<div
						data-testid="graph-category-pills"
						className="pointer-events-none flex w-full shrink-0 items-center"
					>
						<div className="lh-no-drag pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-xl border border-border bg-card/90 p-1 text-foreground shadow-lg backdrop-blur">
							<button
								type="button"
								data-testid="graph-category-pill-all"
								aria-pressed={activeCategoryId === null}
								onClick={() => handleSelectCategory(null)}
								className={`lh-no-drag relative flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
									activeCategoryId === null
										? "bg-accent text-foreground shadow-xs"
										: "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
								}`}
							>
								<span>{t.allSubjects}</span>
								<span className="rounded-md bg-background/70 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
									{totalNodeCount}
								</span>
							</button>

							{atlas.map((cat) => {
								const isActive = activeCategoryId === cat.id;
								const total = cat.nodeIds.length;
								const masteredPct = total > 0 ? Math.round((cat.masteredCount / total) * 100) : 0;
								const strugglingPct = total > 0 ? Math.round((cat.strugglingCount / total) * 100) : 0;
								return (
									<button
										key={cat.id}
										type="button"
										data-testid={`graph-category-pill-${cat.id}`}
										aria-pressed={isActive}
										onClick={() => handleSelectCategory(cat.id)}
										className={`lh-no-drag relative flex shrink-0 items-center gap-1.5 overflow-hidden rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
											isActive
												? "border-primary/50 bg-accent text-foreground shadow-xs"
												: "border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
										}`}
									>
										<span
											aria-hidden="true"
											className="size-2 shrink-0 rounded-full"
											style={{ backgroundColor: `hsl(${cat.hue}, 70%, 52%)` }}
										/>
										<span className="max-w-36 truncate">{cat.name}</span>
										<span className="rounded-md bg-background/70 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
											{total}
										</span>
										{hasMasteryData && total > 0 && (masteredPct > 0 || strugglingPct > 0) && (
											<span
												aria-hidden="true"
												className="absolute inset-x-1.5 bottom-0.5 flex h-[2px] overflow-hidden rounded-full bg-border/60"
											>
												{masteredPct > 0 && (
													<span
														style={{
															width: `${masteredPct}%`,
															backgroundColor: MASTERY_STATUS_COLORS.mastered,
														}}
													/>
												)}
												{strugglingPct > 0 && (
													<span
														style={{
															width: `${strugglingPct}%`,
															backgroundColor: MASTERY_STATUS_COLORS.struggling,
														}}
													/>
												)}
											</span>
										)}
									</button>
								);
							})}
						</div>
					</div>

					{/* 1b. Focused Category Summary Chip (shown whenever a category or cluster is focused) */}
					{activeCategory && (
						<div
							data-testid="graph-category-summary"
							className="lh-no-drag pointer-events-auto flex max-w-full shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border border-border bg-card/90 px-3 py-1.5 text-xs text-foreground shadow-lg backdrop-blur"
						>
							<div className="flex min-w-0 items-center gap-1.5 font-medium">
								<span
									aria-hidden="true"
									className="size-2 shrink-0 rounded-full"
									style={{ backgroundColor: `hsl(${activeCategory.hue}, 70%, 52%)` }}
								/>
								<span className="max-w-44 truncate">{activeCategory.name}</span>
								{activeCluster && (
									<>
										<span aria-hidden="true" className="text-muted-foreground">
											›
										</span>
										<span className="max-w-44 truncate text-muted-foreground">
											{activeCluster.label}
										</span>
									</>
								)}
							</div>

							<span aria-hidden="true" className="h-3.5 w-px bg-border" />

							<span className="text-[11px] tabular-nums text-muted-foreground">
								{summaryNodeCount}{" "}
								{summaryNodeCount === 1 ? t.conceptSingular : t.conceptsSuffix} ·{" "}
								{summaryChainCount}{" "}
								{summaryChainCount === 1 ? t.chainSingular : t.chainsSuffix}
							</span>

							{hasMasteryData && summaryNodeCount > 0 && (
								<span
									data-testid="graph-category-summary-mastery"
									className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-emerald-700 dark:text-emerald-300"
								>
									<span
										aria-hidden="true"
										className="size-1.5 shrink-0 rounded-full"
										style={{ backgroundColor: MASTERY_STATUS_COLORS.mastered }}
									/>
									<span>
										{locale === "de"
											? `${summaryMasteredPct} % ${t.masteredPctSuffix}`
											: `${summaryMasteredPct}% ${t.masteredPctSuffix}`}
									</span>
								</span>
							)}

							<button
								type="button"
								data-testid="graph-category-summary-reset"
								onClick={onResetView}
								className="lh-no-drag inline-flex shrink-0 items-center gap-1 rounded-lg border border-border bg-background/70 px-2 py-0.5 text-[11px] font-medium text-foreground transition-colors hover:bg-accent"
							>
								<XIcon className="size-3 text-muted-foreground" aria-hidden="true" />
								<span>{t.allSubjectsEsc}</span>
							</button>
						</div>
					)}

					{/* 2. Collapsible "Kategorien-Atlas" Panel (flows cleanly below pill bar & summary) */}
					<div className="pointer-events-none flex min-h-0 flex-1 flex-col items-start">
						{!atlasOpen ? (
							<button
								type="button"
								data-testid="graph-atlas-toggle"
								aria-expanded={false}
								onClick={() => setAtlasOpen(true)}
								className="lh-no-drag pointer-events-auto flex items-center gap-2 rounded-xl border border-border bg-card/90 px-3 py-2 text-xs font-medium text-foreground shadow-lg backdrop-blur transition-colors hover:bg-accent"
							>
								<LayersIcon className="size-3.5 text-muted-foreground" />
								<span>{t.categories}</span>
								<span className="rounded-md bg-background/80 px-1.5 py-0.5 text-[10px] tabular-nums text-muted-foreground">
									{atlas.length}
								</span>
							</button>
						) : (
							<aside
								data-testid="graph-atlas-panel"
								aria-label={t.atlasTitle}
								className="lh-no-drag pointer-events-auto flex max-h-full w-72 max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-card/90 text-foreground shadow-xl backdrop-blur"
							>
							{/* Atlas Header */}
							<div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
								<div className="flex items-center gap-2 text-xs font-semibold">
									<CompassIcon className="size-3.5 text-muted-foreground" />
									<span>{t.atlasTitle}</span>
								</div>
								<button
									type="button"
									data-testid="graph-atlas-close"
									aria-label={t.closeAtlas}
									onClick={() => setAtlasOpen(false)}
									className="lh-no-drag flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
								>
									<XIcon className="size-3.5" />
								</button>
							</div>

							{/* Breadcrumb bar when drilled into a category / cluster */}
							{activeCategory && (
								<div
									data-testid="graph-atlas-breadcrumb"
									className="flex flex-wrap items-center justify-between gap-1.5 border-b border-border/70 bg-background/40 px-3 py-1.5 text-[11px]"
								>
									<div className="flex min-w-0 flex-wrap items-center gap-1 text-muted-foreground">
										<button
											type="button"
											data-testid="graph-atlas-breadcrumb-root"
											onClick={() => handleSelectCategory(null)}
											className="lh-no-drag hover:text-foreground"
										>
											{t.graphRoot}
										</button>
										<span aria-hidden="true">›</span>
										<button
											type="button"
											data-testid="graph-atlas-breadcrumb-category"
											onClick={() => handleSelectCategory(activeCategory.id)}
											className={`lh-no-drag max-w-28 truncate ${
												activeCluster
													? "hover:text-foreground"
													: "font-medium text-foreground"
											}`}
										>
											{activeCategory.name}
										</button>
										{activeCluster && (
											<>
												<span aria-hidden="true">›</span>
												<span className="max-w-28 truncate font-medium text-foreground">
													{activeCluster.label}
												</span>
											</>
										)}
									</div>
									<button
										type="button"
										data-testid="graph-atlas-overview-btn"
										onClick={() => handleSelectCategory(null)}
										className="lh-no-drag shrink-0 rounded-md border border-border bg-card/80 px-1.5 py-0.5 text-[10px] font-medium text-foreground transition-colors hover:bg-accent"
									>
										{t.overview}
									</button>
								</div>
							)}

							{/* Atlas Search Input */}
							<div className="border-b border-border/70 p-2">
								<div className="relative">
									<SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
									<input
										type="text"
										data-testid="graph-atlas-search"
										value={atlasQuery}
										onChange={(e) => setAtlasQuery(e.target.value)}
										placeholder={t.searchPlaceholder}
										aria-label={t.searchPlaceholder}
										spellCheck={false}
										className="lh-no-drag h-7 w-full rounded-lg border border-border bg-background pl-8 pr-7 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-ring"
									/>
									{atlasQuery && (
										<button
											type="button"
											data-testid="graph-atlas-search-clear"
											aria-label={t.clearSearch}
											onClick={() => setAtlasQuery("")}
											className="lh-no-drag absolute right-1.5 top-1/2 flex size-4 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground"
										>
											<XIcon className="size-3" />
										</button>
									)}
								</div>
							</div>

							{/* Accordion Tree: Kategorie -> Cluster -> Konzepte */}
							<div className="flex-1 overflow-y-auto p-1.5">
								{filteredAtlas.length === 0 ? (
									<div className="px-2.5 py-4 text-center text-xs text-muted-foreground">
										{t.noResults}
									</div>
								) : (
									<div className="flex flex-col gap-0.5">
										{filteredAtlas.map((cat) => {
											const isCatActive = activeCategoryId === cat.id && activeClusterId === null;
											const isCatExpanded =
												trimmedQuery.length > 0 ||
												expandedCategories.has(cat.id) ||
												activeCategoryId === cat.id;
											return (
												<div key={cat.id} className="flex flex-col">
													<div
														className={`flex items-center gap-1 rounded-lg px-1 py-1 transition-colors ${
															isCatActive
																? "bg-accent text-foreground"
																: "hover:bg-accent/60"
														}`}
													>
														<button
															type="button"
															data-testid={`graph-atlas-category-toggle-${cat.id}`}
															aria-expanded={isCatExpanded}
															onClick={() => toggleCategoryExpand(cat.id)}
															className="lh-no-drag flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
														>
															{isCatExpanded ? (
																<ChevronDownIcon className="size-3.5" />
															) : (
																<ChevronRightIcon className="size-3.5" />
															)}
														</button>
														<button
															type="button"
															data-testid={`graph-atlas-category-${cat.id}`}
															onClick={() => handleSelectCategory(cat.id)}
															className="lh-no-drag flex min-w-0 flex-1 items-center justify-between gap-2 text-left text-xs font-medium"
														>
															<span className="flex min-w-0 items-center gap-1.5">
																<span
																	aria-hidden="true"
																	className="size-2 shrink-0 rounded-full"
																	style={{ backgroundColor: `hsl(${cat.hue}, 70%, 52%)` }}
																/>
																<span className="truncate">{cat.name}</span>
															</span>
															<span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
																{cat.nodeIds.length}
																{cat.chainCount > 0 &&
																	` · ${cat.chainCount} ${cat.chainCount === 1 ? t.chainSingular : t.chainsSuffix}`}
															</span>
														</button>
													</div>

													{isCatExpanded && (
														<div className="ml-3 flex flex-col gap-0.5 border-l border-border/60 pl-2 pt-0.5">
															{cat.clusters.map((cluster) => {
																const clusterKey = `${cat.id}::${cluster.id}`;
																const isClusterActive =
																	activeCategoryId === cat.id &&
																	activeClusterId === cluster.id;
																const isClusterExpanded =
																	trimmedQuery.length > 0 ||
																	expandedClusters.has(clusterKey) ||
																	isClusterActive;
																return (
																	<div key={cluster.id} className="flex flex-col">
																		<div
																			className={`flex items-center gap-1 rounded-md px-1 py-1 transition-colors ${
																				isClusterActive
																					? "bg-accent text-foreground"
																					: "hover:bg-accent/50"
																			}`}
																		>
																			<button
																				type="button"
																				data-testid={`graph-atlas-cluster-toggle-${cluster.id}`}
																				aria-expanded={isClusterExpanded}
																				onClick={() => toggleClusterExpand(clusterKey)}
																				className="lh-no-drag flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
																			>
																				{isClusterExpanded ? (
																					<ChevronDownIcon className="size-3" />
																				) : (
																					<ChevronRightIcon className="size-3" />
																				)}
																			</button>
																			<button
																				type="button"
																				data-testid={`graph-atlas-cluster-${cluster.id}`}
																				onClick={() => handleSelectCluster(cat.id, cluster.id)}
																				className="lh-no-drag flex min-w-0 flex-1 items-center justify-between gap-2 text-left text-[11px]"
																			>
																				<span className="truncate text-foreground/90">
																					{cluster.label}
																				</span>
																				<span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
																					{cluster.nodeIds.length}
																				</span>
																			</button>
																		</div>

																		{isClusterExpanded && (
																			<div className="ml-2.5 flex flex-col gap-0.5 border-l border-border/40 pl-2 py-0.5">
																				{cluster.nodes.map((node) => {
																					const dotColor = hasMasteryData
																						? statusDotColor(node.status)
																						: null;
																					return (
																						<button
																							key={node.id}
																							type="button"
																							data-testid={`graph-atlas-node-${node.id}`}
																							onClick={() => onSelectNode(node.id)}
																							title={node.statement}
																							className="lh-no-drag flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-[11px] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
																						>
																							<span
																								aria-hidden="true"
																								className="size-1.5 shrink-0 rounded-full"
																								style={{
																									backgroundColor:
																										dotColor ?? "currentColor",
																									opacity: dotColor ? 1 : 0.4,
																								}}
																							/>
																							<span className="truncate">{node.name}</span>
																						</button>
																					);
																				})}
																			</div>
																		)}
																	</div>
																);
															})}
														</div>
													)}
												</div>
											);
										})}
									</div>
								)}
							</div>
						</aside>
					)}
					</div>
				</div>
			)}

			{/* 3. Bottom-Right Navigation & View Toolbar */}
			<div
				data-testid="graph-nav-toolbar"
				className="pointer-events-none absolute bottom-4 right-3 z-10 flex flex-col items-end gap-2"
			>
				{hasMasteryData && showMasteryColors && (
					<div
						data-testid="graph-mastery-legend"
						className="lh-no-drag pointer-events-auto flex items-center gap-3 rounded-xl border border-border bg-card/90 px-3 py-1.5 text-[11px] text-muted-foreground shadow-lg backdrop-blur"
					>
						<span className="flex items-center gap-1.5">
							<span
								aria-hidden="true"
								className="size-2 rounded-full"
								style={{ backgroundColor: MASTERY_STATUS_COLORS.mastered }}
							/>
							<span>{t.mastered}</span>
						</span>
						<span className="flex items-center gap-1.5">
							<span
								aria-hidden="true"
								className="size-2 rounded-full"
								style={{ backgroundColor: MASTERY_STATUS_COLORS.in_progress }}
							/>
							<span>{t.inProgress}</span>
						</span>
						<span className="flex items-center gap-1.5">
							<span
								aria-hidden="true"
								className="size-2 rounded-full"
								style={{ backgroundColor: MASTERY_STATUS_COLORS.struggling }}
							/>
							<span>{t.struggling}</span>
						</span>
					</div>
				)}

				<div className="lh-no-drag pointer-events-auto flex items-center gap-1 rounded-xl border border-border bg-card/90 p-1 text-foreground shadow-lg backdrop-blur">
					<button
						type="button"
						data-testid="graph-toggle-isolate"
						aria-pressed={isolateActive}
						title={t.focusTitle}
						onClick={onToggleIsolate}
						className={`lh-no-drag flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors ${
							isolateActive
								? "bg-accent text-foreground"
								: "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
						}`}
					>
						<FocusIcon className="size-3.5" />
						<span>{t.focus}</span>
					</button>

					{hasMasteryData && (
						<button
							type="button"
							data-testid="graph-toggle-mastery"
							aria-pressed={showMasteryColors}
							title={t.masteryTitle}
							onClick={onToggleMasteryColors}
							className={`lh-no-drag flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors ${
								showMasteryColors
									? "bg-accent text-foreground"
									: "text-muted-foreground hover:bg-accent/60 hover:text-foreground"
							}`}
						>
							<SparklesIcon className="size-3.5" />
							<span>{t.mastery}</span>
						</button>
					)}

					<div aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />

					<button
						type="button"
						data-testid="graph-zoom-in"
						aria-label={t.zoomIn}
						title={t.zoomIn}
						onClick={onZoomIn}
						className="lh-no-drag flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					>
						<PlusIcon className="size-3.5" />
					</button>
					<button
						type="button"
						data-testid="graph-zoom-out"
						aria-label={t.zoomOut}
						title={t.zoomOut}
						onClick={onZoomOut}
						className="lh-no-drag flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					>
						<MinusIcon className="size-3.5" />
					</button>
					<button
						type="button"
						data-testid="graph-reset-view"
						aria-label={t.resetView}
						title={t.resetView}
						onClick={onResetView}
						className="lh-no-drag flex size-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
					>
						<Maximize2Icon className="size-3.5" />
					</button>
				</div>
			</div>
		</>
	);
}

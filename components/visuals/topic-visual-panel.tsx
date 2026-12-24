"use client";

import { useEffect, useMemo, useState } from "react";
import {
	BookOpenCheck,
	ChevronDown,
	ChevronUp,
	ExternalLink,
	FlaskConical,
	ShieldCheck,
} from "lucide-react";
import { matchCuratedVisuals, type VerifiedVisualItem } from "@/src/core";
import { cn } from "@/lib/utils";
import { ParabolaLab } from "./parabola-lab";
import { NewtonForcesLab } from "./newton-forces-lab";
import { PhotosynthesisDiagram } from "./photosynthesis-diagram";
import { WeimarTimeline } from "./weimar-timeline";
import { WaterCycleLab } from "./water-cycle-svg";

export interface TopicVisualPanelProps {
	visualIds?: string[];
	subjectId?: string;
	topicTitle?: string;
	defaultExpanded?: boolean;
	compact?: boolean;
	className?: string;
}

function renderVisualBody(item: VerifiedVisualItem, compact: boolean) {
	switch (item.componentKey) {
		case "parabola-lab":
			return <ParabolaLab compact={compact} />;
		case "newton-forces-lab":
			return <NewtonForcesLab compact={compact} />;
		case "photosynthesis-svg":
			return <PhotosynthesisDiagram compact={compact} />;
		case "weimar-timeline-svg":
			return <WeimarTimeline compact={compact} />;
		case "water-cycle-svg":
			return <WaterCycleLab compact={compact} />;
		default:
			return (
				<div className="rounded-xl border border-[#e8e8e8] bg-[#fcfbfa] p-4 text-[#09090b] dark:border-border dark:bg-muted/35 dark:text-foreground">
					<div className="flex flex-wrap items-start justify-between gap-3">
						<div className="space-y-1.5">
							<div className="inline-flex items-center gap-1.5 rounded-full border border-[#297679]/30 bg-[#297679]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#1f5c5f] dark:text-[#7cd6d8]">
								<BookOpenCheck className="h-3.5 w-3.5" />
								Geprüfter Bildungsdienst · {item.providerLabel}
							</div>
							<h4 className="text-sm font-semibold">{item.title}</h4>
							<p className="max-w-2xl text-xs leading-relaxed text-[#52525b] dark:text-muted-foreground">
								{item.subtitle}
							</p>
						</div>
						<a
							href={item.sourceUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#297679] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#226467]"
						>
							Auf {item.providerLabel} öffnen
							<ExternalLink className="h-3.5 w-3.5" />
						</a>
					</div>
				</div>
			);
	}
}

export function TopicVisualPanel({
	visualIds,
	subjectId,
	topicTitle,
	defaultExpanded = true,
	compact = false,
	className,
}: TopicVisualPanelProps) {
	const visualIdsKey = visualIds?.join(",") ?? "";

	const visuals = useMemo(() => {
		const ids = visualIdsKey
			? visualIdsKey
					.split(",")
					.map((id) => id.trim())
					.filter(Boolean)
			: [];
		return matchCuratedVisuals({
			...(ids.length > 0 ? { visualIds: ids } : {}),
			...(subjectId ? { subjectId } : {}),
			...(topicTitle ? { query: topicTitle } : {}),
		});
	}, [visualIdsKey, subjectId, topicTitle]);

	const [expanded, setExpanded] = useState<boolean>(defaultExpanded);
	const [selectedId, setSelectedId] = useState<string | null>(
		visuals[0]?.id ?? null,
	);

	useEffect(() => {
		if (visuals.length === 0) {
			setSelectedId(null);
			return;
		}
		if (!selectedId || !visuals.some((item) => item.id === selectedId)) {
			setSelectedId(visuals[0]!.id);
		}
	}, [visuals, selectedId]);

	if (visuals.length === 0) return null;

	const active =
		visuals.find((item) => item.id === selectedId) ?? visuals[0]!;

	return (
		<section
			aria-label="Interaktive Visualisierungen und geprüfte Quellen"
			className={cn(
				"rounded-xl border border-[#e8e8e8] bg-white text-[#09090b] shadow-xs dark:border-border dark:bg-card dark:text-foreground",
				className,
			)}
		>
			{/* Panel header */}
			<div
				className={cn(
					"flex flex-wrap items-center justify-between gap-2 border-b border-[#e8e8e8] dark:border-border",
					compact ? "px-3 py-2" : "px-4 py-3",
				)}
			>
				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<span className="inline-flex items-center gap-1 rounded-md border border-[#297679]/25 bg-[#297679]/10 px-2 py-0.5 text-[11px] font-semibold text-[#1f5c5f] dark:border-[#3cb7ba]/30 dark:bg-[#3cb7ba]/12 dark:text-[#7cd6d8]">
							<FlaskConical className="h-3 w-3" />
							{active.componentKey
								? "Interaktives Labor"
								: "Geprüfte Fachquelle"}
						</span>
						<h3 className="truncate text-sm font-semibold text-[#09090b] dark:text-foreground">
							{active.title}
						</h3>
					</div>
					{!compact && (
						<p className="mt-0.5 text-xs text-[#52525b] dark:text-muted-foreground">
							{active.subtitle}
						</p>
					)}
				</div>

				<button
					type="button"
					onClick={() => setExpanded((prev) => !prev)}
					aria-expanded={expanded}
					className="inline-flex items-center gap-1 rounded-md border border-[#e8e8e8] bg-[#f5f1ed] px-2.5 py-1 text-xs font-medium text-[#09090b] hover:border-[#297679]/60 dark:border-border dark:bg-muted dark:text-foreground"
				>
					{expanded ? (
						<>
							Einklappen
							<ChevronUp className="h-3.5 w-3.5" />
						</>
					) : (
						<>
							Labor öffnen
							<ChevronDown className="h-3.5 w-3.5" />
						</>
					)}
				</button>
			</div>

			{expanded && (
				<div className={cn("space-y-3", compact ? "p-3" : "p-4")}>
					{/* Switcher pills when multiple visuals match */}
					{visuals.length > 1 && (
						<div
							className="flex flex-wrap gap-1.5"
							role="tablist"
							aria-label="Verfügbare Visualisierungen"
						>
							{visuals.map((item) => {
								const isSelected = item.id === active.id;
								return (
									<button
										key={item.id}
										type="button"
										role="tab"
										aria-selected={isSelected}
										onClick={() => setSelectedId(item.id)}
										className={cn(
											"inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
											isSelected
												? "border-[#297679] bg-[#297679] text-white"
												: "border-[#e8e8e8] bg-[#f5f1ed] text-[#09090b] hover:border-[#297679]/60 dark:border-border dark:bg-muted/60 dark:text-foreground",
										)}
									>
										<span>{item.title}</span>
										<span
											className={cn(
												"rounded px-1.5 py-0.2 text-[10px]",
												isSelected
													? "bg-white/20 text-white"
													: "bg-white text-[#52525b] dark:bg-card dark:text-muted-foreground",
											)}
										>
											{item.componentKey ? "Labor" : item.providerLabel}
										</span>
									</button>
								);
							})}
						</div>
					)}

					{/* Active visual lab or verified reference */}
					{renderVisualBody(active, compact)}

					{/* Geprüfte Quelle attribution footer */}
					<div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e8e8e8] bg-[#f5f1ed] px-3 py-2 text-xs dark:border-border dark:bg-muted/50">
						<div className="flex flex-wrap items-center gap-2 text-[#52525b] dark:text-muted-foreground">
							<span className="inline-flex items-center gap-1 rounded-full border border-[#52b89a]/45 bg-[#52b89a]/15 px-2 py-0.5 text-[11px] font-semibold text-[#1d6b53] dark:text-[#7cdbb9]">
								<ShieldCheck className="h-3 w-3" />
								Geprüfte Quelle
							</span>
							<span className="font-medium text-[#09090b] dark:text-foreground">
								{active.providerLabel}
							</span>
							<span aria-hidden="true">·</span>
							<span>{active.attribution}</span>
							<span className="rounded border border-[#dcd6cf] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#52525b] dark:border-border dark:bg-card dark:text-muted-foreground">
								{active.license}
							</span>
						</div>

						<a
							href={active.sourceUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="inline-flex items-center gap-1 font-medium text-[#297679] hover:underline dark:text-[#3cb7ba]"
						>
							Originalquelle öffnen
							<ExternalLink className="h-3 w-3" />
						</a>
					</div>
				</div>
			)}
		</section>
	);
}

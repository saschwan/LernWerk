"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
	AlertTriangle,
	ArrowLeft,
	CheckCircle2,
	ChevronRight,
	ExternalLink,
	Network,
	PanelRightClose,
	PanelRightOpen,
	RotateCcw,
	Send,
	Sparkles,
	UserRound,
} from "lucide-react";
import type { SchoolContextValue } from "@/components/school-context";
import { Textarea } from "@/components/ui/textarea";
import {
	ALERT_SEVERITY_RANK,
	type AlertSeverity,
	type CurriculumTopic,
	type SchoolStudent,
	type SchoolSubject,
	type TeacherAlert,
} from "@/src/core";

export interface WarningsSideRailProps {
	alerts: TeacherAlert[];
	students: SchoolStudent[];
	topics: CurriculumTopic[];
	subjects: SchoolSubject[];
	onInspectStudent: (studentId: string) => void;
	onUpdateAlert: SchoolContextValue["updateAlert"];
}

const SEVERITY_META: Record<
	AlertSeverity,
	{ label: string; dot: string; badge: string }
> = {
	kritisch: {
		label: "Kritisch",
		dot: "bg-[#e4706e]",
		badge: "border-[#e4706e]/40 bg-[#fff3f3] text-[#a62d2b]",
	},
	hoch: {
		label: "Hoch",
		dot: "bg-[#ed9a62]",
		badge: "border-[#ed9a62]/45 bg-[#fff1e8] text-[#9a4d17]",
	},
	mittel: {
		label: "Mittel",
		dot: "bg-[#e2a74b]",
		badge: "border-[#e2a74b]/40 bg-[#fff8eb] text-[#8a5111]",
	},
	hinweis: {
		label: "Hinweis",
		dot: "bg-[#3cb7ba]",
		badge: "border-[#3cb7ba]/40 bg-[#ecffff] text-[#1f5c5f]",
	},
};

function sortAlerts(list: readonly TeacherAlert[]): TeacherAlert[] {
	return [...list].sort((a, b) => {
		const aHelp = a.signals.includes("help_requested") ? 1 : 0;
		const bHelp = b.signals.includes("help_requested") ? 1 : 0;
		if (bHelp !== aHelp) return bHelp - aHelp;
		const sev = ALERT_SEVERITY_RANK[b.severity] - ALERT_SEVERITY_RANK[a.severity];
		if (sev !== 0) return sev;
		if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore;
		return b.updatedAt.localeCompare(a.updatedAt);
	});
}

/**
 * Collapsible right-hand Warnings Side Rail for the Teacher Cockpit.
 * Warnings are collapsed into a compact scannable list on the side; teachers
 * click any warning to open, inspect the student's session & personal graph,
 * optionally send a tutor impulse, record a teaching note, and finish/resolve
 * the warning after talking and teaching the student.
 */
export function WarningsSideRail({
	alerts,
	students,
	topics,
	subjects,
	onInspectStudent,
	onUpdateAlert,
}: WarningsSideRailProps) {
	const [railCollapsed, setRailCollapsed] = useState(false);
	const [filter, setFilter] = useState<"open" | "resolved">("open");
	const [activeAlertId, setActiveAlertId] = useState<string | null>(null);
	const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
	const [impulseDrafts, setImpulseDrafts] = useState<Record<string, string>>({});
	const [busyId, setBusyId] = useState<string | null>(null);
	const [feedback, setFeedback] = useState<string | null>(null);

	const studentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);
	const topicById = useMemo(() => new Map(topics.map((t) => [t.id, t])), [topics]);
	const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

	const openAlerts = useMemo(
		() => sortAlerts(alerts.filter((a) => a.status !== "resolved")),
		[alerts],
	);
	const resolvedAlerts = useMemo(
		() => sortAlerts(alerts.filter((a) => a.status === "resolved")),
		[alerts],
	);

	const displayedAlerts = filter === "open" ? openAlerts : resolvedAlerts;
	const activeAlert = useMemo(
		() => alerts.find((a) => a.id === activeAlertId) ?? null,
		[alerts, activeAlertId],
	);

	const openAlertForProcessing = (alert: TeacherAlert) => {
		setActiveAlertId(alert.id);
		setFeedback(null);
		setNoteDrafts((prev) =>
			prev[alert.id] !== undefined ? prev : { ...prev, [alert.id]: alert.teacherNote ?? "" },
		);
		const suggested = alert.recommendations.find((r) => r.suggestedImpulse)?.suggestedImpulse ?? "";
		setImpulseDrafts((prev) =>
			prev[alert.id] !== undefined ? prev : { ...prev, [alert.id]: suggested },
		);
	};

	const handleFinishAfterTeaching = async (alert: TeacherAlert, withImpulse: boolean) => {
		setBusyId(alert.id);
		setFeedback(null);
		const teacherNote = (noteDrafts[alert.id] ?? alert.teacherNote ?? "").trim();
		const sendImpulse = withImpulse
			? (impulseDrafts[alert.id] ?? "").trim() || undefined
			: undefined;
		try {
			const ok = await onUpdateAlert(alert.id, {
				status: "resolved",
				...(teacherNote ? { teacherNote } : {}),
				...(sendImpulse ? { sendImpulse } : {}),
			});
			if (ok) {
				setActiveAlertId(null);
				setFeedback("Warnung nach Gespräch abgeschlossen ✓");
			}
		} finally {
			setBusyId(null);
		}
	};

	const handleSendImpulseOnly = async (alert: TeacherAlert) => {
		const msg = (impulseDrafts[alert.id] ?? "").trim();
		if (!msg) return;
		setBusyId(alert.id);
		setFeedback(null);
		try {
			const ok = await onUpdateAlert(alert.id, {
				status: "acknowledged",
				sendImpulse: msg,
			});
			if (ok) {
				setFeedback("Tutor-Impuls gesendet — Warnung bleibt bis zum Gespräch offen.");
			}
		} finally {
			setBusyId(null);
		}
	};

	const handleReopen = async (alert: TeacherAlert) => {
		setBusyId(alert.id);
		setFeedback(null);
		try {
			const ok = await onUpdateAlert(alert.id, { status: "open" });
			if (ok) {
				setFilter("open");
				setActiveAlertId(alert.id);
			}
		} finally {
			setBusyId(null);
		}
	};

	// Collapsed slim vertical rail
	if (railCollapsed) {
		return (
			<aside
				data-testid="warnings-side-rail-collapsed"
				className="flex shrink-0 flex-row items-center justify-between gap-2 rounded-3xl border border-border bg-card p-3 xl:w-14 xl:flex-col xl:py-4"
			>
				<button
					type="button"
					data-testid="warnings-rail-expand"
					onClick={() => setRailCollapsed(false)}
					title="Warnungs-Leiste öffnen"
					className="flex items-center gap-2 rounded-2xl p-2 text-foreground transition-colors hover:bg-background xl:flex-col"
				>
					<PanelRightOpen className="size-4 text-[#297679]" />
					<span className="inline-flex size-6 items-center justify-center rounded-full bg-[#fff3f3] text-xs font-bold text-[#a62d2b]">
						{openAlerts.length}
					</span>
					<span className="text-xs font-semibold text-foreground xl:[writing-mode:vertical-rl] xl:rotate-180">
						Warnungen
					</span>
				</button>
			</aside>
		);
	}

	return (
		<aside
			data-testid="warnings-side-rail"
			aria-label="Warnungen & Hinweise"
			className="flex w-full shrink-0 flex-col rounded-3xl border border-border bg-card xl:sticky xl:top-6 xl:w-[375px]"
		>
			{/* Side rail header */}
			<div className="flex items-center justify-between gap-2 border-b border-border/80 px-5 py-4">
				<div className="flex min-w-0 items-center gap-2">
					<AlertTriangle
						className={`size-4 shrink-0 ${
							openAlerts.length > 0 ? "text-[#e4706e]" : "text-[#52b89a]"
						}`}
					/>
					<h2 className="truncate font-title text-base font-bold text-foreground">
						Warnungen
					</h2>
					<span
						className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
							openAlerts.length > 0
								? "bg-[#fff3f3] text-[#a62d2b]"
								: "bg-[#ecf7f4] text-[#1c6b53]"
						}`}
					>
						{openAlerts.length}
					</span>
				</div>

				<button
					type="button"
					data-testid="warnings-rail-collapse"
					onClick={() => setRailCollapsed(true)}
					title="Seitenleiste einklappen"
					className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
				>
					<PanelRightClose className="size-3.5" />
					<span className="hidden sm:inline">Einklappen</span>
				</button>
			</div>

			{/* Filter bar (only when viewing list) */}
			{!activeAlert ? (
				<div className="flex items-center gap-1.5 border-b border-border/60 px-4 py-2.5">
					<button
						type="button"
						data-testid="warnings-filter-open"
						onClick={() => setFilter("open")}
						className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
							filter === "open"
								? "bg-[#297679] text-white"
								: "text-muted-foreground hover:bg-background hover:text-foreground"
						}`}
					>
						Offen ({openAlerts.length})
					</button>
					<button
						type="button"
						data-testid="warnings-filter-resolved"
						onClick={() => setFilter("resolved")}
						className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
							filter === "resolved"
								? "bg-[#297679] text-white"
								: "text-muted-foreground hover:bg-background hover:text-foreground"
						}`}
					>
						Erledigt ({resolvedAlerts.length})
					</button>
				</div>
			) : null}

			{feedback ? (
				<div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-[#52b89a]/40 bg-[#ecf7f4] px-3 py-2 text-xs font-medium text-[#1c6b53]">
					<span>{feedback}</span>
					<button
						type="button"
						onClick={() => setFeedback(null)}
						className="text-[11px] hover:underline"
					>
						OK
					</button>
				</div>
			) : null}

			{/* Body: either focused warning processing view OR compact collapsed list */}
			<div className="p-4">
				{activeAlert ? (
					(() => {
						const stu = studentById.get(activeAlert.studentId);
						const topic = topicById.get(activeAlert.topicId);
						const subject = subjectById.get(activeAlert.subjectId);
						const meta = SEVERITY_META[activeAlert.severity];
						const isResolved = activeAlert.status === "resolved";
						const isBusy = busyId === activeAlert.id;

						return (
							<div
								data-testid={`warning-detail-${activeAlert.id}`}
								className="space-y-4"
							>
								<button
									type="button"
									onClick={() => setActiveAlertId(null)}
									className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
								>
									<ArrowLeft className="size-3.5" />
									<span>Alle Warnungen</span>
								</button>

								{/* Student + Severity Header */}
								<div className="rounded-2xl border border-border bg-background p-3.5">
									<div className="flex items-start justify-between gap-2">
										<div className="flex min-w-0 items-center gap-2.5">
											<span
												className="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
												style={{
													backgroundColor: `hsl(${stu?.avatarHue ?? 200} 55% 42%)`,
												}}
											>
												{stu?.initials ?? "?"}
											</span>
											<div className="min-w-0">
												<p className="truncate text-sm font-bold text-foreground">
													{stu?.name ?? activeAlert.studentId}
												</p>
												<p className="truncate text-xs text-muted-foreground">
													{subject ? `${subject.shortCode} · ` : ""}
													{topic?.title ?? activeAlert.topicId}
												</p>
											</div>
										</div>
										<span
											className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${meta.badge}`}
										>
											{meta.label}
										</span>
									</div>

									{/* Quick inspection links */}
									<div className="mt-3 flex flex-wrap gap-1.5">
										<Link
											href={`/chat/${activeAlert.chatId}`}
											className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent"
										>
											<ExternalLink className="size-3" />
											<span>Sitzung</span>
										</Link>
										<Link
											href={`/wissensgraph?studentId=${encodeURIComponent(activeAlert.studentId)}`}
											className="inline-flex items-center gap-1 rounded-full border border-[#3cb7ba]/45 bg-[#ecffff] px-2.5 py-1 text-xs font-medium text-[#1f5c5f] transition-colors hover:bg-[#d8f7f7]"
										>
											<Network className="size-3" />
											<span>Wissensgraph</span>
										</Link>
										<button
											type="button"
											onClick={() => onInspectStudent(activeAlert.studentId)}
											className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-accent"
										>
											<UserRound className="size-3" />
											<span>Profil</span>
										</button>
									</div>
								</div>

								{/* Diagnosis */}
								<div className="space-y-2 rounded-2xl border border-border bg-background p-3.5 text-xs">
									<p className="font-semibold text-foreground">{activeAlert.summary}</p>
									{activeAlert.rootCauseAnalysis ? (
										<p className="leading-relaxed text-muted-foreground">
											{activeAlert.rootCauseAnalysis}
										</p>
									) : null}
									{activeAlert.evidence.length > 0 ? (
										<div className="flex flex-wrap gap-1.5 pt-1">
											{activeAlert.evidence.slice(0, 3).map((ev, idx) => (
												<span
													key={`${ev.kind}-${idx}`}
													className="rounded-lg bg-card px-2 py-0.5 text-[11px] text-foreground/85"
												>
													{ev.label}: <strong>{ev.value}</strong>
												</span>
											))}
										</div>
									) : null}
								</div>

								{isResolved ? (
									<div className="space-y-3 rounded-2xl border border-[#52b89a]/40 bg-[#ecf7f4] p-3.5 text-xs">
										<div className="flex items-center gap-1.5 font-semibold text-[#1c6b53]">
											<CheckCircle2 className="size-4" />
											<span>Nach Gespräch abgeschlossen</span>
										</div>
										{activeAlert.teacherNote ? (
											<p className="leading-relaxed text-foreground">
												<strong>Gesprächsnotiz:</strong> {activeAlert.teacherNote}
											</p>
										) : null}
										<button
											type="button"
											disabled={isBusy}
											onClick={() => void handleReopen(activeAlert)}
											className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-3 py-1 text-xs font-medium text-foreground hover:bg-card"
										>
											<RotateCcw className="size-3" />
											<span>Wieder öffnen</span>
										</button>
									</div>
								) : (
									<>
										{/* Optional Tutor-Impuls */}
										<div className="space-y-1.5">
											<label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
												<Sparkles className="size-3.5 text-[#ed9a62]" />
												Tutor-Impuls (optional für nächste Antwort)
											</label>
											<Textarea
												rows={2}
												value={impulseDrafts[activeAlert.id] ?? ""}
												onChange={(e) =>
													setImpulseDrafts((prev) => ({
														...prev,
														[activeAlert.id]: e.target.value,
													}))
												}
												placeholder="Hinweis an die KI für die weitere Begleitung…"
												className="rounded-xl bg-background text-xs"
											/>
											<button
												type="button"
												disabled={isBusy || !(impulseDrafts[activeAlert.id] ?? "").trim()}
												onClick={() => void handleSendImpulseOnly(activeAlert)}
												className="inline-flex items-center gap-1.5 rounded-full border border-[#ed9a62]/55 bg-[#fff1e8] px-3 py-1 text-xs font-semibold text-[#9a4d17] transition-colors hover:bg-[#ffe3d0] disabled:opacity-50"
											>
												<Send className="size-3" />
												<span>Nur Impuls senden</span>
											</button>
										</div>

										{/* Teaching conversation note + Finish button */}
										<div className="space-y-2 border-t border-border/70 pt-3">
											<label
												htmlFor={`warning-note-${activeAlert.id}`}
												className="block text-xs font-semibold text-foreground"
											>
												Gesprächs- &amp; Fördernotiz (nach persönlichem Gespräch)
											</label>
											<Textarea
												id={`warning-note-${activeAlert.id}`}
												data-testid="warning-teaching-note"
												rows={3}
												value={noteDrafts[activeAlert.id] ?? ""}
												onChange={(e) =>
													setNoteDrafts((prev) => ({
														...prev,
														[activeAlert.id]: e.target.value,
													}))
												}
												placeholder="Was wurde gemeinsam besprochen und geübt?"
												className="rounded-xl bg-background text-xs"
											/>

											<button
												type="button"
												data-testid="warning-finish-btn"
												disabled={isBusy}
												onClick={() =>
													void handleFinishAfterTeaching(
														activeAlert,
														Boolean((impulseDrafts[activeAlert.id] ?? "").trim()),
													)
												}
												className="flex w-full items-center justify-center gap-2 rounded-full bg-[#297679] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f] disabled:opacity-60"
											>
												<CheckCircle2 className="size-4" />
												<span>Nach Gespräch abschliessen</span>
											</button>
										</div>
									</>
								)}
							</div>
						);
					})()
				) : displayedAlerts.length === 0 ? (
					<div className="rounded-2xl border border-dashed border-border bg-background/70 px-4 py-8 text-center">
						<CheckCircle2 className="mx-auto size-7 text-[#52b89a]" />
						<p className="mt-2 text-sm font-semibold text-foreground">
							{filter === "open"
								? "Keine offenen Warnungen"
								: "Noch keine erledigten Warnungen"}
						</p>
						<p className="mt-1 text-xs text-muted-foreground">
							{filter === "open"
								? "Alle Lernenden dieser Klasse sind gut auf Kurs."
								: "Abgeschlossene Gespräche erscheinen hier als Verlauf."}
						</p>
					</div>
				) : (
					<ul className="space-y-2" data-testid="warnings-collapsed-list">
						{displayedAlerts.map((alert) => {
							const stu = studentById.get(alert.studentId);
							const topic = topicById.get(alert.topicId);
							const meta = SEVERITY_META[alert.severity];
							const isHelp = alert.signals.includes("help_requested");
							return (
								<li key={alert.id}>
									<button
										type="button"
										data-testid={`warning-row-${alert.id}`}
										onClick={() => openAlertForProcessing(alert)}
										className="group flex w-full items-center gap-2.5 rounded-2xl border border-border bg-background p-3 text-left transition-all hover:border-[#297679]/60 hover:shadow-xs"
									>
										<span
											className={`size-2.5 shrink-0 rounded-full ${meta.dot}`}
											title={meta.label}
										/>
										<div className="min-w-0 flex-1">
											<div className="flex items-center gap-1.5">
												<span className="truncate text-sm font-semibold text-foreground">
													{stu?.name ?? alert.studentId}
												</span>
												{isHelp ? (
													<span className="shrink-0 rounded-full bg-[#fff3f3] px-1.5 py-0.5 text-[10px] font-bold text-[#a62d2b]">
														Hilfe
													</span>
												) : null}
											</div>
											<p className="truncate text-xs text-muted-foreground">
												{topic?.title ?? alert.topicId}
											</p>
										</div>
										<ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
									</button>
								</li>
							);
						})}
					</ul>
				)}
			</div>
		</aside>
	);
}

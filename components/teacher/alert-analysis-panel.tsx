"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
	AlertTriangle,
	ArrowRight,
	Check,
	CheckCircle2,
	ChevronDown,
	ChevronUp,
	Eye,
	Hand,
	Lightbulb,
	MessageSquareText,
	RotateCcw,
	Send,
	Sparkles,
	StickyNote,
	Target,
} from "lucide-react";
import { useI18n } from "@/components/i18n";
import type { SchoolContextValue } from "@/components/school-context";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
	compareTeacherAlerts,
	isManualHelpAlert,
	type AlertSeverity,
	type AlertStatus,
	type CurriculumTopic,
	type SchoolStudent,
	type SchoolSubject,
	type TeacherAlert,
} from "@/src/core";

export interface AlertAnalysisPanelProps {
	alerts: TeacherAlert[];
	students: SchoolStudent[];
	topics: CurriculumTopic[];
	subjects: SchoolSubject[];
	onInspectStudent: (studentId: string) => void;
	onUpdateAlert: SchoolContextValue["updateAlert"];
}

type StatusFilter = AlertStatus | "all";

const SEVERITY_META: Record<
	AlertSeverity,
	{ label: string; bar: string; badge: string }
> = {
	kritisch: {
		label: "Kritisch",
		bar: "bg-[#e4706e]",
		badge: "border-[#e4706e]/40 bg-[#fff3f3] text-[#a62d2b]",
	},
	hoch: {
		label: "Hoch",
		bar: "bg-[#ed9a62]",
		badge: "border-[#ed9a62]/45 bg-[#fff1e8] text-[#9a4d17]",
	},
	mittel: {
		label: "Mittel",
		bar: "bg-[#ed9a62]/80",
		badge: "border-[#ed9a62]/35 bg-[#fff7f1] text-[#8a5111]",
	},
	hinweis: {
		label: "Hinweis",
		bar: "bg-[#3cb7ba]",
		badge: "border-[#3cb7ba]/40 bg-[#ecffff] text-[#1f5c5f]",
	},
};

const STATUS_LABELS: Record<StatusFilter, string> = {
	open: "Offen",
	acknowledged: "Gesehen",
	resolved: "Gelöst",
	all: "Alle",
};

export function AlertAnalysisPanel({
	alerts,
	students,
	topics,
	subjects,
	onInspectStudent,
	onUpdateAlert,
}: AlertAnalysisPanelProps) {
	const { formatTimeAgo } = useI18n();
	const [statusFilter, setStatusFilter] = useState<StatusFilter>("open");

	const studentById = useMemo(
		() => new Map(students.map((s) => [s.id, s])),
		[students],
	);
	const topicById = useMemo(
		() => new Map(topics.map((t) => [t.id, t])),
		[topics],
	);
	const subjectById = useMemo(
		() => new Map(subjects.map((s) => [s.id, s])),
		[subjects],
	);

	const statusCounts = useMemo(() => {
		const counts: Record<StatusFilter, number> = {
			open: 0,
			acknowledged: 0,
			resolved: 0,
			all: alerts.length,
		};
		for (const alert of alerts) {
			counts[alert.status] = (counts[alert.status] ?? 0) + 1;
		}
		return counts;
	}, [alerts]);

	const filteredAlerts = useMemo(() => {
		return alerts
			.filter((alert) => statusFilter === "all" || alert.status === statusFilter)
			.sort(compareTeacherAlerts);
	}, [alerts, statusFilter]);

	return (
		<section className="space-y-4">
			{/* Calm single-row status filter bar */}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div>
					<h2 className="font-title text-xl font-bold tracking-tight text-foreground">
						Handlungsbedarf & Frühwarnungen
					</h2>
					<p className="font-prose text-sm text-muted-foreground">
						Direkte Hilfeanfragen stehen immer zuerst — öffne die Sitzung oder sende dem KI-Tutor einen Impuls.
					</p>
				</div>

				<div
					className="inline-flex flex-wrap items-center gap-1 rounded-full bg-card p-1"
					role="group"
					aria-label="Hinweis-Status filtern"
				>
					{(["open", "acknowledged", "resolved", "all"] as const).map((status) => {
						const active = statusFilter === status;
						return (
							<button
								key={status}
								type="button"
								aria-pressed={active}
								onClick={() => setStatusFilter(status)}
								className={[
									"inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-ui text-xs transition-colors",
									active
										? "bg-background font-semibold text-foreground shadow-xs"
										: "text-muted-foreground hover:text-foreground",
								].join(" ")}
							>
								<span>{STATUS_LABELS[status]}</span>
								<span
									className={[
										"rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold",
										status === "open" && statusCounts.open > 0
											? "bg-[#fff3f3] text-[#a62d2b]"
											: "bg-card text-muted-foreground",
									].join(" ")}
								>
									{statusCounts[status]}
								</span>
							</button>
						);
					})}
				</div>
			</div>

			{/* Alert list or calm empty state */}
			{filteredAlerts.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2 rounded-3xl bg-card px-6 py-10 text-center">
					<span className="flex size-10 items-center justify-center rounded-full bg-[#ecf7f4] text-[#1c6b53]">
						<CheckCircle2 className="size-5" />
					</span>
					<p className="font-prose text-base font-semibold text-foreground">
						{statusFilter === "open"
							? "Aktuell keine offenen Hinweise"
							: "Keine Hinweise in dieser Ansicht"}
					</p>
					<p className="max-w-md font-prose text-sm text-muted-foreground">
						{statusFilter === "open" && statusCounts.all > 0
							? "Alle aktuellen Hinweise sind bereits gesehen oder gelöst."
							: "Alle laufenden Lernsitzungen liegen im ruhigen Bereich."}
					</p>
					{statusFilter !== "all" && statusCounts.all > 0 ? (
						<button
							type="button"
							onClick={() => setStatusFilter("all")}
							className="mt-1 inline-flex items-center rounded-full border border-border bg-background px-4 py-1.5 font-ui text-xs font-medium text-foreground transition-colors hover:bg-accent"
						>
							Alle {statusCounts.all} Hinweise anzeigen
						</button>
					) : null}
				</div>
			) : (
				<div className="space-y-3">
					{filteredAlerts.map((alert) => (
						<AlertCard
							key={alert.id}
							alert={alert}
							student={studentById.get(alert.studentId)}
							topic={topicById.get(alert.topicId)}
							subject={
								subjectById.get(alert.subjectId) ??
								(topicById.get(alert.topicId)
									? subjectById.get(topicById.get(alert.topicId)!.subjectId)
									: undefined)
							}
							relativeTime={formatTimeAgo(alert.updatedAt)}
							onInspectStudent={onInspectStudent}
							onUpdateAlert={onUpdateAlert}
						/>
					))}
				</div>
			)}
		</section>
	);
}

interface AlertCardProps {
	alert: TeacherAlert;
	student?: SchoolStudent;
	topic?: CurriculumTopic;
	subject?: SchoolSubject;
	relativeTime: string;
	onInspectStudent: (studentId: string) => void;
	onUpdateAlert: SchoolContextValue["updateAlert"];
}

function AlertCard({
	alert,
	student,
	topic,
	subject,
	relativeTime,
	onInspectStudent,
	onUpdateAlert,
}: AlertCardProps) {
	const sev = SEVERITY_META[alert.severity];
	const isHelpRequest = isManualHelpAlert(alert);
	const defaultSuggestedImpulse = useMemo(
		() => alert.recommendations.find((r) => Boolean(r.suggestedImpulse))?.suggestedImpulse ?? "",
		[alert.recommendations],
	);

	const [composerOpen, setComposerOpen] = useState(false);
	const [impulseText, setImpulseText] = useState(defaultSuggestedImpulse);
	const [impulseFeedback, setImpulseFeedback] = useState<string | null>(null);
	const [detailsOpen, setDetailsOpen] = useState(false);
	const [noteDraft, setNoteDraft] = useState(alert.teacherNote ?? "");
	const [noteSaved, setNoteSaved] = useState(false);
	const [busyAction, setBusyAction] = useState<string | null>(null);

	const handleToggleComposer = () => {
		setComposerOpen((prev) => {
			const next = !prev;
			if (next && !impulseText.trim() && defaultSuggestedImpulse) {
				setImpulseText(defaultSuggestedImpulse);
			}
			return next;
		});
		setImpulseFeedback(null);
	};

	const handleLoadSuggestedImpulse = (suggested: string) => {
		setImpulseText(suggested);
		setComposerOpen(true);
		setImpulseFeedback(null);
	};

	const handleSendImpulse = async () => {
		const trimmed = impulseText.trim();
		if (!trimmed) return;
		setBusyAction("impulse");
		setImpulseFeedback(null);
		try {
			const ok = await onUpdateAlert(alert.id, {
				status: "acknowledged",
				sendImpulse: trimmed,
			});
			if (ok) {
				setImpulseText("");
				setComposerOpen(false);
				setImpulseFeedback("Impuls gesendet — der KI-Tutor greift ihn im nächsten Zug auf.");
			}
		} finally {
			setBusyAction(null);
		}
	};

	const handleStatusChange = async (nextStatus: AlertStatus) => {
		setBusyAction(nextStatus);
		try {
			await onUpdateAlert(alert.id, { status: nextStatus });
		} finally {
			setBusyAction(null);
		}
	};

	const handleSaveNote = async () => {
		setBusyAction("note");
		setNoteSaved(false);
		try {
			await onUpdateAlert(alert.id, { teacherNote: noteDraft });
			setNoteSaved(true);
			window.setTimeout(() => setNoteSaved(false), 2500);
		} finally {
			setBusyAction(null);
		}
	};

	const hasDetails =
		alert.evidence.length > 0 ||
		alert.recommendations.length > 0 ||
		Boolean(alert.teacherNote);

	return (
		<article
			data-testid={`teacher-alert-${alert.id}`}
			className={[
				"relative overflow-hidden rounded-2xl border bg-background shadow-xs transition-shadow hover:shadow-sm",
				isHelpRequest && alert.status === "open"
					? "border-[#e4706e] ring-1 ring-[#e4706e]/25"
					: "border-border",
			].join(" ")}
		>
			{/* Calm vertical accent bar */}
			<div
				className={`absolute inset-y-0 left-0 w-1.5 ${isHelpRequest ? "bg-[#e4706e]" : sev.bar}`}
				aria-hidden="true"
			/>

			<div className="space-y-3.5 p-5 pl-6">
				{/* Top metadata row */}
				<div className="flex flex-wrap items-center justify-between gap-2">
					<div className="flex flex-wrap items-center gap-2">
						{isHelpRequest ? (
							<span
								data-testid={`help-request-badge-${alert.id}`}
								className="inline-flex items-center gap-1 rounded-full border border-[#e4706e]/50 bg-[#fff3f3] px-2.5 py-0.5 font-ui text-[11px] font-bold tracking-wide text-[#a62d2b]"
							>
								<Hand className="size-3" />
								SOFORTIGE HILFEANFRAGE
							</span>
						) : null}

						<span
							className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-ui text-xs font-medium ${sev.badge}`}
						>
							<AlertTriangle className="size-3" />
							{sev.label}
						</span>

						{alert.status !== "open" ? (
							<span className="inline-flex items-center rounded-full border border-border bg-card px-2.5 py-0.5 font-ui text-xs text-muted-foreground">
								{STATUS_LABELS[alert.status]}
							</span>
						) : null}

						<button
							type="button"
							onClick={() => onInspectStudent(alert.studentId)}
							className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-prose text-base font-semibold text-foreground transition-colors hover:bg-card"
						>
							<span
								className="inline-flex size-6 items-center justify-center rounded-full font-ui text-[10px] font-bold text-white"
								style={{
									backgroundColor: `hsl(${student?.avatarHue ?? 200} 55% 42%)`,
								}}
							>
								{student?.initials ?? "?"}
							</span>
							<span>{student?.name ?? alert.studentId}</span>
						</button>

						<span className="text-muted-foreground/40">·</span>

						<span className="inline-flex items-center gap-1.5 font-prose text-sm text-muted-foreground">
							<span
								className="size-2 shrink-0 rounded-full"
								style={{
									backgroundColor: `hsl(${subject?.hue ?? 200} 58% 46%)`,
								}}
							/>
							{subject ? <span className="font-medium text-foreground/80">{subject.name}</span> : null}
							{subject && topic ? <span>/</span> : null}
							<span className="font-medium text-foreground">
								{topic?.title ?? alert.topicId}
							</span>
						</span>

						{alert.stuckNodeTitle ? (
							<span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 font-ui text-[11px] text-foreground">
								<Target className="size-3 text-[#ed9a62]" />
								{alert.stuckNodeTitle}
							</span>
						) : null}
					</div>

					<div className="flex items-center gap-2.5 font-ui text-xs text-muted-foreground">
						<span className="rounded-full bg-card px-2 py-0.5 font-medium text-foreground">
							Risiko {alert.riskScore}/100
						</span>
						<span>{relativeTime}</span>
					</div>
				</div>

				{/* Concise diagnosis + root cause */}
				<div className="space-y-2">
					<p className="font-prose text-base font-semibold leading-snug text-foreground">
						{alert.summary}
					</p>
					{alert.rootCauseAnalysis ? (
						<div className="flex items-start gap-2 rounded-xl bg-card px-3.5 py-2.5">
							<Lightbulb className="mt-0.5 size-4 shrink-0 text-[#ed9a62]" />
							<p className="font-prose text-sm leading-relaxed text-foreground/90">
								{alert.rootCauseAnalysis}
							</p>
						</div>
					) : null}
				</div>

				{impulseFeedback ? (
					<div className="flex items-center gap-2 rounded-xl border border-[#52b89a]/40 bg-[#ecf7f4] px-3.5 py-2 font-prose text-xs font-medium text-[#1c6b53]">
						<Check className="size-3.5 shrink-0" />
						<span>{impulseFeedback}</span>
					</div>
				) : null}

				{/* 2 clear primary actions + quiet resolve icon + Details disclosure */}
				<div className="flex flex-wrap items-center justify-between gap-2 pt-1">
					<div className="flex flex-wrap items-center gap-2">
						<Link
							href={`/chat/${alert.chatId}`}
							className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-4 py-2 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f]"
						>
							<span>Sitzung öffnen</span>
							<ArrowRight className="size-3.5" />
						</Link>

						<button
							type="button"
							onClick={handleToggleComposer}
							className={[
								"inline-flex items-center gap-1.5 rounded-full border px-4 py-2 font-ui text-xs font-medium transition-colors",
								composerOpen
									? "border-[#297679] bg-[#ecffff] text-[#1f5c5f]"
									: "border-border bg-card text-foreground hover:bg-accent",
							].join(" ")}
						>
							<MessageSquareText className="size-3.5" />
							<span>Tutor-Impuls</span>
						</button>

						{alert.status !== "resolved" ? (
							<button
								type="button"
								disabled={busyAction !== null}
								onClick={() => handleStatusChange("resolved")}
								title="Als gelöst markieren"
								aria-label="Als gelöst markieren"
								className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-colors hover:border-[#52b89a] hover:bg-[#ecf7f4] hover:text-[#1c6b53] disabled:opacity-50"
							>
								<Check className="size-4" />
							</button>
						) : (
							<button
								type="button"
								disabled={busyAction !== null}
								onClick={() => handleStatusChange("open")}
								title="Hinweis wieder öffnen"
								aria-label="Hinweis wieder öffnen"
								className="inline-flex size-8 items-center justify-center rounded-full border border-border bg-background text-muted-foreground transition-colors hover:bg-card hover:text-foreground disabled:opacity-50"
							>
								<RotateCcw className="size-3.5" />
							</button>
						)}
					</div>

					<button
						type="button"
						onClick={() => setDetailsOpen((prev) => !prev)}
						aria-expanded={detailsOpen}
						className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-ui text-xs text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
					>
						<span>Details & Analyse</span>
						{hasDetails && alert.teacherNote ? (
							<span
								className="size-1.5 rounded-full bg-[#ed9a62]"
								aria-label="Lehrkraft-Notiz vorhanden"
							/>
						) : null}
						{detailsOpen ? (
							<ChevronUp className="size-3.5" />
						) : (
							<ChevronDown className="size-3.5" />
						)}
					</button>
				</div>

				{/* Inline Tutor-Impuls Composer */}
				{composerOpen ? (
					<div className="space-y-2.5 rounded-2xl border border-[#3cb7ba]/40 bg-[#ecffff]/50 p-4">
						<label
							htmlFor={`impulse-${alert.id}`}
							className="block font-ui text-xs font-semibold text-[#1f5c5f]"
						>
							Vertraulicher Impuls an den KI-Tutor
						</label>
						<Textarea
							id={`impulse-${alert.id}`}
							value={impulseText}
							onChange={(e) => setImpulseText(e.target.value)}
							rows={3}
							placeholder="z. B. Geh einen Schritt zurück, zeige ein konkretes Beispiel und stelle eine kleine Zwischenfrage…"
							className="rounded-xl bg-background font-prose text-sm"
						/>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<span className="font-prose text-xs text-muted-foreground">
								Unsichtbar für die Schülerin / den Schüler — lenkt den nächsten Schritt des KI-Tutors.
							</span>
							<div className="flex items-center gap-2">
								<Button
									type="button"
									variant="ghost"
									size="sm"
									onClick={() => setComposerOpen(false)}
									className="rounded-full font-ui text-xs"
								>
									Abbrechen
								</Button>
								<button
									type="button"
									disabled={!impulseText.trim() || busyAction === "impulse"}
									onClick={handleSendImpulse}
									className="inline-flex items-center gap-1.5 rounded-full bg-[#297679] px-4 py-1.5 font-ui text-xs font-semibold text-white transition-colors hover:bg-[#1f5c5f] disabled:opacity-50"
								>
									<Send className="size-3.5" />
									{busyAction === "impulse" ? "Sende…" : "Impuls senden"}
								</button>
							</div>
						</div>
					</div>
				) : null}

				{/* Expandable Details & Analyse */}
				{detailsOpen ? (
					<div className="space-y-4 rounded-2xl border border-border bg-card/70 p-4">
						{/* Evidence chips */}
						{alert.evidence.length > 0 ? (
							<div className="space-y-2">
								<h4 className="font-ui text-xs font-semibold uppercase tracking-wider text-muted-foreground">
									Erkannte Signale ({alert.evidence.length})
								</h4>
								<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
									{alert.evidence.map((ev, idx) => (
										<div
											key={`${ev.kind}-${idx}`}
											className="rounded-xl border border-border bg-background px-3 py-2.5"
										>
											<div className="flex items-center justify-between gap-2">
												<span className="font-ui text-xs font-medium text-foreground">
													{ev.label}
												</span>
												<span className="rounded-full bg-card px-2 py-0.5 font-ui text-[11px] font-semibold text-foreground">
													{ev.value}
												</span>
											</div>
											{ev.detail ? (
												<p className="mt-1 font-prose text-xs leading-snug text-muted-foreground">
													{ev.detail}
												</p>
											) : null}
										</div>
									))}
								</div>
							</div>
						) : null}

						{/* Recommendations */}
						{alert.recommendations.length > 0 ? (
							<div className="space-y-2">
								<h4 className="flex items-center gap-1.5 font-ui text-xs font-semibold uppercase tracking-wider text-muted-foreground">
									<Sparkles className="size-3.5 text-[#297679]" />
									Empfohlene Schritte
								</h4>
								<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
									{alert.recommendations.map((rec) => (
										<div
											key={rec.id}
											className="flex items-start justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2.5"
										>
											<div className="min-w-0">
												<p className="font-prose text-sm font-semibold text-foreground">
													{rec.label}
												</p>
												<p className="mt-0.5 font-prose text-xs leading-snug text-muted-foreground">
													{rec.description}
												</p>
											</div>
											{rec.suggestedImpulse ? (
												<button
													type="button"
													onClick={() => handleLoadSuggestedImpulse(rec.suggestedImpulse!)}
													className="shrink-0 rounded-full border border-[#3cb7ba]/45 bg-[#ecffff] px-2.5 py-1 font-ui text-[11px] font-medium text-[#1f5c5f] transition-colors hover:bg-[#3cb7ba]/20"
												>
													Übernehmen
												</button>
											) : null}
										</div>
									))}
								</div>
							</div>
						) : null}

						{/* Lehrkraft-Notiz + Status controls */}
						<div className="space-y-2 border-t border-border/70 pt-3">
							<div className="flex items-center justify-between gap-2">
								<label
									htmlFor={`note-${alert.id}`}
									className="inline-flex items-center gap-1.5 font-ui text-xs font-semibold uppercase tracking-wider text-muted-foreground"
								>
									<StickyNote className="size-3.5" />
									Lehrkraft-Notiz
								</label>
								{alert.status === "open" ? (
									<button
										type="button"
										disabled={busyAction !== null}
										onClick={() => handleStatusChange("acknowledged")}
										className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-ui text-xs text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
									>
										<Eye className="size-3" />
										Als gesehen markieren
									</button>
								) : null}
							</div>
							<Textarea
								id={`note-${alert.id}`}
								value={noteDraft}
								onChange={(e) => setNoteDraft(e.target.value)}
								rows={2}
								placeholder="Interne Beobachtung oder Gesprächsnotiz festhalten…"
								className="rounded-xl bg-background font-prose text-sm"
							/>
							<div className="flex items-center justify-end gap-2">
								{noteSaved ? (
									<span className="font-ui text-xs font-medium text-[#1c6b53]">
										Notiz gespeichert
									</span>
								) : null}
								<Button
									type="button"
									variant="outline"
									size="xs"
									disabled={busyAction === "note"}
									onClick={handleSaveNote}
									className="rounded-full font-ui text-xs"
								>
									{busyAction === "note" ? "Speichere…" : "Notiz speichern"}
								</Button>
							</div>
						</div>
					</div>
				) : null}
			</div>
		</article>
	);
}

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
	AlertTriangle,
	Check,
	CheckCircle2,
	ChevronDown,
	ChevronUp,
	ExternalLink,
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
type SeverityFilter = AlertSeverity | "all";

const SEVERITY_META: Record<
	AlertSeverity,
	{ label: string; bar: string; badge: string; meter: string }
> = {
	kritisch: {
		label: "Kritisch",
		bar: "bg-rose-500",
		badge: "border-rose-500/40 bg-rose-500/15 text-rose-400",
		meter: "bg-rose-500",
	},
	hoch: {
		label: "Hoch",
		bar: "bg-orange-500",
		badge: "border-orange-500/40 bg-orange-500/15 text-orange-400",
		meter: "bg-orange-500",
	},
	mittel: {
		label: "Mittel",
		bar: "bg-amber-500",
		badge: "border-amber-500/40 bg-amber-500/15 text-amber-400",
		meter: "bg-amber-500",
	},
	hinweis: {
		label: "Hinweis",
		bar: "bg-sky-500",
		badge: "border-sky-500/40 bg-sky-500/15 text-sky-400",
		meter: "bg-sky-500",
	},
};

const STATUS_LABELS: Record<StatusFilter, string> = {
	open: "Offen",
	acknowledged: "Gesehen",
	resolved: "Gelöst",
	all: "Alle",
};

const SEVERITY_FILTERS: readonly { value: SeverityFilter; label: string }[] = [
	{ value: "all", label: "Alle" },
	{ value: "kritisch", label: "Kritisch" },
	{ value: "hoch", label: "Hoch" },
	{ value: "mittel", label: "Mittel" },
	{ value: "hinweis", label: "Hinweis" },
];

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
	const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");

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
			.filter((alert) => {
				if (statusFilter !== "all" && alert.status !== statusFilter) return false;
				if (severityFilter !== "all" && alert.severity !== severityFilter) return false;
				return true;
			})
			.sort(compareTeacherAlerts);
	}, [alerts, statusFilter, severityFilter]);

	return (
		<section className="space-y-4">
			{/* Filter bar */}
			<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
				<div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Status-Filter">
					{(["open", "acknowledged", "resolved", "all"] as const).map((status) => {
						const active = statusFilter === status;
						return (
							<button
								key={status}
								type="button"
								aria-pressed={active}
								onClick={() => setStatusFilter(status)}
								className={[
									"inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-ui text-xs transition-colors",
									active
										? "border-foreground/40 bg-accent text-foreground font-medium"
										: "border-transparent bg-background/60 text-muted-foreground hover:bg-accent/60 hover:text-foreground",
								].join(" ")}
							>
								<span>{STATUS_LABELS[status]}</span>
								<span
									className={[
										"rounded-full px-1.5 py-0.5 text-[10px] leading-none",
										active ? "bg-background text-foreground" : "bg-card text-muted-foreground",
									].join(" ")}
								>
									{statusCounts[status]}
								</span>
							</button>
						);
					})}
				</div>

				<div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Schweregrad-Filter">
					<span className="mr-1 font-ui text-xs text-muted-foreground">Priorität:</span>
					{SEVERITY_FILTERS.map((opt) => {
						const active = severityFilter === opt.value;
						return (
							<button
								key={opt.value}
								type="button"
								aria-pressed={active}
								onClick={() => setSeverityFilter(opt.value)}
								className={[
									"rounded-md border px-2.5 py-1 font-ui text-xs transition-colors",
									active
										? "border-foreground/40 bg-accent text-foreground font-medium"
										: "border-border/60 bg-background/40 text-muted-foreground hover:bg-accent/60 hover:text-foreground",
								].join(" ")}
							>
								{opt.label}
							</button>
						);
					})}
				</div>
			</div>

			{/* Alert cards */}
			{filteredAlerts.length === 0 ? (
				<div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card/50 px-6 py-10 text-center">
					<CheckCircle2 className="size-7 text-emerald-400" />
					<p className="font-prose text-base font-medium text-foreground">
						{statusFilter === "open" && severityFilter === "all"
							? "Aktuell keine offenen Frühwarnungen."
							: "Keine Warnungen für diesen Filter."}
					</p>
					<p className="font-prose text-sm text-muted-foreground">
						{statusFilter === "open" && statusCounts.all > 0
							? "Wechsle auf „Gesehen“ oder „Alle“, um bearbeitete Hinweise einzusehen."
							: "Alle beobachteten Lernsitzungen liegen innerhalb deiner Schwellenwerte."}
					</p>
					{statusFilter !== "all" && statusCounts.all > 0 ? (
						<Button
							type="button"
							variant="outline"
							size="sm"
							className="mt-2 font-ui text-xs"
							onClick={() => {
								setStatusFilter("all");
								setSeverityFilter("all");
							}}
						>
							Alle {statusCounts.all} Hinweise anzeigen
						</Button>
					) : null}
				</div>
			) : (
				<div className="space-y-4">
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
	const [composerOpen, setComposerOpen] = useState(false);
	const [impulseText, setImpulseText] = useState("");
	const [impulseFeedback, setImpulseFeedback] = useState<string | null>(null);
	const [noteOpen, setNoteOpen] = useState(Boolean(alert.teacherNote));
	const [noteDraft, setNoteDraft] = useState(alert.teacherNote ?? "");
	const [noteSaved, setNoteSaved] = useState(false);
	const [busyAction, setBusyAction] = useState<string | null>(null);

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
			await onUpdateAlert(alert.id, {
				status: "acknowledged",
				sendImpulse: trimmed,
			});
			setImpulseText("");
			setImpulseFeedback("Impuls gesendet — der KI-Tutor passt sich im nächsten Zug automatisch an.");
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

	return (
		<article
			data-testid={`teacher-alert-${alert.id}`}
			className={[
				"relative overflow-hidden rounded-lg border bg-card shadow-xs",
				isHelpRequest && alert.status === "open"
					? "border-rose-500/60 ring-1 ring-rose-500/35"
					: "border-border",
			].join(" ")}
		>
			{/* Left severity accent bar */}
			<div className={`absolute inset-y-0 left-0 w-1 ${sev.bar}`} aria-hidden="true" />

			<div className="space-y-4 p-4 pl-5">
				{/* Top metadata row */}
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="flex flex-wrap items-center gap-2">
						{isHelpRequest ? (
							<span
								data-testid={`help-request-badge-${alert.id}`}
								className="inline-flex items-center gap-1 rounded-full border border-rose-500/60 bg-rose-500/20 px-2.5 py-0.5 font-ui text-[11px] font-bold tracking-wide text-rose-300"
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
							<span className="inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 font-ui text-xs text-muted-foreground">
								{STATUS_LABELS[alert.status]}
							</span>
						) : null}

						<button
							type="button"
							onClick={() => onInspectStudent(alert.studentId)}
							className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 font-prose text-base font-semibold text-foreground transition-colors hover:bg-accent"
						>
							<span
								className="inline-flex size-5 items-center justify-center rounded-full font-ui text-[10px] font-semibold text-white"
								style={{
									backgroundColor: `hsl(${student?.avatarHue ?? 210} 62% 42%)`,
								}}
							>
								{student?.initials ?? "?"}
							</span>
							<span>{student?.name ?? alert.studentId}</span>
						</button>

						<span className="text-muted-foreground/50">·</span>

						<span className="inline-flex items-center gap-1.5 font-ui text-xs text-muted-foreground">
							<span
								className="size-2 shrink-0 rounded-full"
								style={{
									backgroundColor: `hsl(${subject?.hue ?? 215} 70% 55%)`,
								}}
							/>
							{subject ? <span className="text-foreground/80">{subject.name}</span> : null}
							{subject && topic ? <span>/</span> : null}
							<span className="font-prose text-sm text-foreground">
								{topic?.title ?? alert.topicId}
							</span>
						</span>

						{alert.stuckNodeTitle ? (
							<span className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5 font-ui text-xs text-foreground">
								<Target className="size-3 text-muted-foreground" />
								Knoten: {alert.stuckNodeTitle}
							</span>
						) : null}
					</div>

					{/* Risk score meter + relative timestamp */}
					<div className="flex items-center gap-3">
						<div className="flex items-center gap-2">
							<span className="font-ui text-xs text-muted-foreground">Risiko-Score</span>
							<div className="h-1.5 w-20 overflow-hidden rounded-full bg-background">
								<div
									className={`h-full rounded-full ${sev.meter}`}
									style={{ width: `${Math.max(4, Math.min(100, alert.riskScore))}%` }}
								/>
							</div>
							<span className="font-ui text-xs font-semibold text-foreground">
								{alert.riskScore}/100
							</span>
						</div>
						<span className="font-ui text-xs text-muted-foreground">{relativeTime}</span>
					</div>
				</div>

				{/* Diagnose-Zusammenfassung */}
				<div>
					<p className="font-prose text-base font-medium leading-snug text-foreground">
						{alert.summary}
					</p>
				</div>

				{/* Erkannte Muster (Evidence chips) */}
				{alert.evidence.length > 0 ? (
					<div className="space-y-1.5">
						<h4 className="font-ui text-xs uppercase tracking-wider text-muted-foreground">
							Erkannte Muster
						</h4>
						<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
							{alert.evidence.map((ev, idx) => (
								<div
									key={`${ev.kind}-${idx}`}
									className="rounded-md border border-border/80 bg-background/70 px-3 py-2"
								>
									<div className="flex items-center justify-between gap-2">
										<span className="font-ui text-xs font-medium text-foreground">
											{ev.label}
										</span>
										<span className="rounded bg-card px-1.5 py-0.5 font-ui text-xs font-semibold text-foreground">
											{ev.value}
										</span>
									</div>
									{ev.detail ? (
										<p className="mt-1 font-prose text-sm leading-snug text-muted-foreground">
											{ev.detail}
										</p>
									) : null}
								</div>
							))}
						</div>
					</div>
				) : null}

				{/* Ursachenanalyse (Root Cause) */}
				{alert.rootCauseAnalysis ? (
					<div className="rounded-md border border-border bg-background/90 p-3">
						<div className="mb-1 flex items-center gap-1.5 font-ui text-xs font-medium uppercase tracking-wider text-muted-foreground">
							<Lightbulb className="size-3.5 text-amber-400" />
							Ursachenanalyse
						</div>
						<p className="font-prose text-sm leading-relaxed text-foreground/95">
							{alert.rootCauseAnalysis}
						</p>
					</div>
				) : null}

				{/* Handlungsempfehlungen & Direkte Steuerung */}
				<div className="space-y-3 rounded-md border border-border/70 bg-background/40 p-3">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<span className="inline-flex items-center gap-1.5 font-ui text-xs font-medium uppercase tracking-wider text-muted-foreground">
							<Sparkles className="size-3.5 text-foreground/80" />
							Handlungsempfehlungen & Direkte Steuerung
						</span>
						<Button
							type="button"
							variant="ghost"
							size="xs"
							className="font-ui text-xs text-muted-foreground hover:text-foreground"
							onClick={() => setComposerOpen((prev) => !prev)}
						>
							<MessageSquareText className="size-3" />
							{composerOpen ? "Impuls-Feld schließen" : "Tutor im Hintergrund steuern"}
						</Button>
					</div>

					{alert.recommendations.length > 0 ? (
						<div className="grid grid-cols-1 gap-2 md:grid-cols-2">
							{alert.recommendations.map((rec) => (
								<div
									key={rec.id}
									className="flex items-start justify-between gap-2 rounded-md border border-border/70 bg-card px-3 py-2"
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
										<Button
											type="button"
											variant="outline"
											size="xs"
											className="shrink-0 font-ui text-xs"
											onClick={() => handleLoadSuggestedImpulse(rec.suggestedImpulse!)}
										>
											Übernehmen
										</Button>
									) : null}
								</div>
							))}
						</div>
					) : null}

					{/* Inline Tutor-Steuerung Composer */}
					{composerOpen ? (
						<div className="space-y-2 rounded-md border border-border bg-card p-3">
							<label
								htmlFor={`impulse-${alert.id}`}
								className="block font-ui text-xs font-medium text-foreground"
							>
								Tutor im Hintergrund steuern (vertraulicher Impuls für den nächsten Zug)
							</label>
							<Textarea
								id={`impulse-${alert.id}`}
								value={impulseText}
								onChange={(e) => setImpulseText(e.target.value)}
								rows={3}
								placeholder="z. B. Geh einen Schritt zurück, zeige ein einfaches Alltagsbeispiel und stelle eine kleine Zwischenfrage…"
								className="bg-background font-prose text-sm"
							/>
							<div className="flex flex-wrap items-center justify-between gap-2">
								<span className="font-prose text-xs text-muted-foreground">
									Für die Schülerin / den Schüler unsichtbar — lenkt die nächste Antwort des KI-Tutors.
								</span>
								<Button
									type="button"
									size="sm"
									disabled={!impulseText.trim() || busyAction === "impulse"}
									onClick={handleSendImpulse}
									className="font-ui text-xs"
								>
									<Send className="size-3.5" />
									{busyAction === "impulse" ? "Sende…" : "Impuls an KI-Tutor senden"}
								</Button>
							</div>
						</div>
					) : null}

					{impulseFeedback ? (
						<div className="flex items-center gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 font-prose text-xs text-emerald-400">
							<Check className="size-3.5 shrink-0" />
							<span>{impulseFeedback}</span>
						</div>
					) : null}
				</div>

				{/* Footer action bar */}
				<div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
					<div className="flex flex-wrap items-center gap-2">
						<Button asChild variant="outline" size="sm" className="font-ui text-xs">
							<Link href={`/chat/${alert.chatId}`}>
								<ExternalLink className="size-3.5" />
								Sitzung ansehen
							</Link>
						</Button>

						{alert.status === "open" ? (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={busyAction !== null}
								onClick={() => handleStatusChange("acknowledged")}
								className="font-ui text-xs"
							>
								<Eye className="size-3.5" />
								Als gesehen
							</Button>
						) : null}

						{alert.status !== "resolved" ? (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={busyAction !== null}
								onClick={() => handleStatusChange("resolved")}
								className="font-ui text-xs text-emerald-400 hover:text-emerald-300"
							>
								<CheckCircle2 className="size-3.5" />
								Als gelöst
							</Button>
						) : (
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={busyAction !== null}
								onClick={() => handleStatusChange("open")}
								className="font-ui text-xs"
							>
								<RotateCcw className="size-3.5" />
								Wieder öffnen
							</Button>
						)}
					</div>

					<Button
						type="button"
						variant="ghost"
						size="sm"
						onClick={() => setNoteOpen((prev) => !prev)}
						className="font-ui text-xs text-muted-foreground hover:text-foreground"
					>
						<StickyNote className="size-3.5" />
						Lehrkraft-Notiz
						{alert.teacherNote ? (
							<span className="size-1.5 rounded-full bg-amber-400" aria-label="Notiz vorhanden" />
						) : null}
						{noteOpen ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
					</Button>
				</div>

				{/* Collapsible Lehrkraft-Notiz */}
				{noteOpen ? (
					<div className="space-y-2 rounded-md border border-border/70 bg-background/60 p-3">
						<Textarea
							value={noteDraft}
							onChange={(e) => setNoteDraft(e.target.value)}
							rows={2}
							placeholder="Interne Notiz zur Beobachtung oder zum Gespräch festhalten…"
							className="bg-card font-prose text-sm"
						/>
						<div className="flex items-center justify-end gap-2">
							{noteSaved ? (
								<span className="font-ui text-xs text-emerald-400">Notiz gespeichert</span>
							) : null}
							<Button
								type="button"
								variant="outline"
								size="xs"
								disabled={busyAction === "note"}
								onClick={handleSaveNote}
								className="font-ui text-xs"
							>
								{busyAction === "note" ? "Speichere…" : "Notiz speichern"}
							</Button>
						</div>
					</div>
				) : null}
			</div>
		</article>
	);
}

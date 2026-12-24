/**
 * Teacher intelligence & class analytics — pure browser-safe aggregations over
 * SchoolState and ClassOverview:
 *   - Alert priority sorting (open manual help requests ALWAYS first)
 *   - Class-wide misconception & bottleneck radar for next-lesson board review
 *   - Per-topic completion, accuracy, confidence, and time-budget metrics
 *   - Ready-to-share German Markdown lesson briefing generator
 */

import {
	ALERT_SEVERITY_RANK,
	type AlertSeverity,
	type AlertStatus,
	type ClassOverview,
	type CurriculumTopic,
	type SchoolState,
	type StruggleSignalKind,
	type TeacherAlert,
} from "./school.ts";

// ─── Public analytics contracts ─────────────────────────────────────────────

export interface MisconceptionCluster {
	id: string;
	topicId: string;
	topicTitle: string;
	subjectId: string;
	subjectName: string;
	subjectHue: number;
	patternTitle: string;
	affectedStudents: Array<{
		id: string;
		name: string;
		severity: AlertSeverity;
		riskScore: number;
	}>;
	averageRiskScore: number;
	recommendedBoardAction: string;
}

export interface TopicClassMetrics {
	topicId: string;
	topicTitle: string;
	subjectId: string;
	subjectName: string;
	subjectHue: number;
	startedCount: number;
	completedCount: number;
	strugglingCount: number;
	averageProgressPercent: number;
	averageAccuracy: number | null;
	averageConfidence: number | null;
	averageActiveMinutes: number;
	estimatedMinutes: number;
}

// ─── Alert priority sorting ─────────────────────────────────────────────────

const ALERT_STATUS_RANK: Readonly<Record<AlertStatus, number>> = {
	open: 3,
	acknowledged: 2,
	resolved: 1,
};

const SIGNAL_PATTERN_LABELS: Readonly<Record<StruggleSignalKind, string>> = {
	help_requested: "Direkte Hilfeanfrage im Unterricht",
	repeated_errors: "Wiederholte Fehler in Aufgaben",
	low_confidence: "Geringe Sicherheit & Verunsicherung",
	node_stagnation: "Stagnation am aktuellen Lernschritt",
	slow_progress: "Verlangsamter Lernfortschritt",
	high_clarification_friction: "Hoher Klärungs- & Rückfragebedarf",
	dismissed_questions: "Übersprungene Verständnisfragen",
};

const SEVERITY_LABELS: Readonly<Record<AlertSeverity, string>> = {
	kritisch: "Kritisch",
	hoch: "Hoch",
	mittel: "Mittel",
	hinweis: "Hinweis",
};

/** Returns true when the alert originated from a student's manual help request. */
export function isManualHelpAlert(alert: Pick<TeacherAlert, "signals">): boolean {
	return alert.signals.includes("help_requested");
}

/**
 * Canonical alert comparator:
 *   1. Open manual `help_requested` alerts ALWAYS come first (rank 1)
 *   2. Status (`open` > `acknowledged` > `resolved`)
 *   3. Severity (`kritisch` > `hoch` > `mittel` > `hinweis`)
 *   4. `riskScore` desc
 *   5. `updatedAt` desc
 */
export function compareTeacherAlerts(a: TeacherAlert, b: TeacherAlert): number {
	const aOpenHelp = a.status === "open" && isManualHelpAlert(a) ? 1 : 0;
	const bOpenHelp = b.status === "open" && isManualHelpAlert(b) ? 1 : 0;
	if (bOpenHelp !== aOpenHelp) return bOpenHelp - aOpenHelp;

	const statusDiff = ALERT_STATUS_RANK[b.status] - ALERT_STATUS_RANK[a.status];
	if (statusDiff !== 0) return statusDiff;

	const sevDiff = ALERT_SEVERITY_RANK[b.severity] - ALERT_SEVERITY_RANK[a.severity];
	if (sevDiff !== 0) return sevDiff;

	if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore;

	return b.updatedAt.localeCompare(a.updatedAt);
}

/** Return a new array of teacher alerts ordered by `compareTeacherAlerts`. */
export function sortTeacherAlerts(alerts: readonly TeacherAlert[]): TeacherAlert[] {
	return [...alerts].sort(compareTeacherAlerts);
}

// ─── Misconception Radar ────────────────────────────────────────────────────

function normalizeForMatch(text: string): string {
	return text
		.toLowerCase()
		.replace(/ä/g, "ae")
		.replace(/ö/g, "oe")
		.replace(/ü/g, "ue")
		.replace(/ß/g, "ss");
}

function findMatchedMisconception(
	topic: CurriculumTopic | undefined,
	alerts: readonly TeacherAlert[],
	patternTitle: string,
): string | null {
	const misconceptions = topic?.teacherGuidance.commonMisconceptions ?? [];
	if (misconceptions.length === 0) return null;

	const combinedAnalysis = alerts
		.map((a) => `${a.rootCauseAnalysis} ${a.summary} ${a.stuckNodeTitle ?? ""}`)
		.join(" ");

	// 1. Direct inclusion in rootCauseAnalysis (produced by struggle-detector)
	for (const misconception of misconceptions) {
		if (combinedAnalysis.includes(misconception)) {
			return misconception;
		}
	}

	// 2. Token overlap between patternTitle / analysis and known misconceptions
	const haystack = normalizeForMatch(`${patternTitle} ${combinedAnalysis}`);
	let best: { text: string; hits: number } | null = null;
	for (const misconception of misconceptions) {
		const tokens = normalizeForMatch(misconception)
			.replace(/[^a-z0-9]+/g, " ")
			.split(" ")
			.filter((t) => t.length >= 5);
		let hits = 0;
		for (const tok of tokens) {
			if (haystack.includes(tok.slice(0, 6))) hits++;
		}
		if (hits >= 2 && (!best || hits > best.hits)) {
			best = { text: misconception, hits };
		}
	}
	return best?.text ?? null;
}

function buildRecommendedBoardAction(params: {
	topic: CurriculumTopic | undefined;
	topicTitle: string;
	patternTitle: string;
	signals: Set<StruggleSignalKind>;
	affectedCount: number;
	alerts: readonly TeacherAlert[];
}): string {
	const { topic, topicTitle, patternTitle, signals, affectedCount, alerts } = params;
	const studentScope =
		affectedCount > 1
			? `${affectedCount} Lernende betroffen — ideal als 5-Minuten-Plenumsphase`
			: "gezielt im Einstieg aufgreifen und kurz an der Tafel sichern";

	const matchedMisconception = findMatchedMisconception(topic, alerts, patternTitle);
	if (matchedMisconception) {
		return `Tafel-Impuls (${studentScope}): Das Fehlkonzept „${matchedMisconception}“ an einem klaren Gegenbeispiel gemeinsam entlarven und eine Merkregel festhalten.`;
	}

	if (signals.has("help_requested")) {
		return `Sofort-Klärung (${studentScope}): Offene Schülerfragen zu „${patternTitle}“ in „${topicTitle}“ direkt zu Stundenbeginn an der Tafel durchsprechen und einen Muster-Lösungsweg sichern.`;
	}

	if (signals.has("repeated_errors") || signals.has("node_stagnation")) {
		return `Tafel-Einstieg (${studentScope}): „${patternTitle}“ in „${topicTitle}“ Schritt für Schritt an einem einfachen Zahlen- oder Alltagsbeispiel gemeinsam vorrechnen und typische Fehlerquellen farbig markieren.`;
	}

	if (signals.has("slow_progress") || signals.has("high_clarification_friction")) {
		return `Tempo & Struktur anpassen (${studentScope}): „${patternTitle}“ in zwei kleine Teilaufgaben zerlegen, Schlüsselbegriffe gemeinsam an der Tafel klären und mit kurzer Partner-Übung festigen.`;
	}

	if (signals.has("low_confidence") || signals.has("dismissed_questions")) {
		return `Sicherheit aufbauen (${studentScope}): Mit einer gut lösbaren Aufwärmaufgabe zu „${patternTitle}“ im Plenum starten, Lösungswege laut denken und kleine Erfolge sichtbar machen.`;
	}

	return `Wiederholungs-Impuls (${studentScope}): Kernidee von „${patternTitle}“ (${topicTitle}) gemeinsam an der Tafel rekapitulieren und eine gemeinsame Kontrollfrage stellen.`;
}

function slugifyClusterKey(raw: string): string {
	return normalizeForMatch(raw)
		.replace(/[^a-z0-9]+/g, "_")
		.replace(/^_+|_+$/g, "")
		.slice(0, 48);
}

/**
 * Group open and acknowledged alerts by `(topicId, stuckNodeTitle || primarySignal)`
 * to surface recurring stumbling blocks & misconceptions for the next lesson.
 * Sorted by affected student count desc, then `averageRiskScore` desc.
 */
export function computeClassMisconceptionRadar(
	state: SchoolState,
	overview: ClassOverview,
): MisconceptionCluster[] {
	const classStudentIds = new Set(overview.students.map((s) => s.studentId));
	const studentById = new Map(state.students.map((s) => [s.id, s]));
	const topicById = new Map(state.topics.map((t) => [t.id, t]));
	const subjectById = new Map(state.subjects.map((s) => [s.id, s]));

	interface ClusterBucket {
		id: string;
		topicId: string;
		patternTitle: string;
		alerts: TeacherAlert[];
		signals: Set<StruggleSignalKind>;
		studentsById: Map<
			string,
			{ id: string; name: string; severity: AlertSeverity; riskScore: number }
		>;
	}

	const buckets = new Map<string, ClusterBucket>();

	for (const alert of state.alerts) {
		if (alert.status !== "open" && alert.status !== "acknowledged") continue;
		if (classStudentIds.size > 0 && !classStudentIds.has(alert.studentId)) continue;

		const stuckTitle = alert.stuckNodeTitle?.trim() || "";
		const primarySignal: StruggleSignalKind = alert.signals[0] ?? "repeated_errors";
		const groupToken = stuckTitle ? normalizeForMatch(stuckTitle) : primarySignal;
		const groupKey = `${alert.topicId}::${groupToken}`;
		const patternTitle = stuckTitle || SIGNAL_PATTERN_LABELS[primarySignal];

		let bucket = buckets.get(groupKey);
		if (!bucket) {
			bucket = {
				id: `cluster_${alert.topicId}_${slugifyClusterKey(groupToken) || "pattern"}`,
				topicId: alert.topicId,
				patternTitle,
				alerts: [],
				signals: new Set<StruggleSignalKind>(),
				studentsById: new Map(),
			};
			buckets.set(groupKey, bucket);
		}

		bucket.alerts.push(alert);
		for (const sig of alert.signals) bucket.signals.add(sig);

		const studentName = studentById.get(alert.studentId)?.name ?? alert.studentId;
		const prev = bucket.studentsById.get(alert.studentId);
		if (
			!prev ||
			ALERT_SEVERITY_RANK[alert.severity] > ALERT_SEVERITY_RANK[prev.severity] ||
			(ALERT_SEVERITY_RANK[alert.severity] === ALERT_SEVERITY_RANK[prev.severity] &&
				alert.riskScore > prev.riskScore)
		) {
			bucket.studentsById.set(alert.studentId, {
				id: alert.studentId,
				name: studentName,
				severity: alert.severity,
				riskScore: alert.riskScore,
			});
		}
	}

	const clusters: MisconceptionCluster[] = [];
	for (const bucket of buckets.values()) {
		const topic = topicById.get(bucket.topicId);
		const subjectId = topic?.subjectId || bucket.alerts[0]?.subjectId || "";
		const subject = subjectById.get(subjectId);
		const topicTitle = topic?.title ?? bucket.topicId;

		const affectedStudents = [...bucket.studentsById.values()].sort((a, b) => {
			const sevDiff = ALERT_SEVERITY_RANK[b.severity] - ALERT_SEVERITY_RANK[a.severity];
			if (sevDiff !== 0) return sevDiff;
			if (b.riskScore !== a.riskScore) return b.riskScore - a.riskScore;
			return a.name.localeCompare(b.name, "de");
		});

		const averageRiskScore =
			affectedStudents.length > 0
				? Math.round(
						affectedStudents.reduce((sum, s) => sum + s.riskScore, 0) /
							affectedStudents.length,
					)
				: 0;

		clusters.push({
			id: bucket.id,
			topicId: bucket.topicId,
			topicTitle,
			subjectId,
			subjectName: subject?.name ?? topic?.category ?? "Allgemein",
			subjectHue: subject?.hue ?? 215,
			patternTitle: bucket.patternTitle,
			affectedStudents,
			averageRiskScore,
			recommendedBoardAction: buildRecommendedBoardAction({
				topic,
				topicTitle,
				patternTitle: bucket.patternTitle,
				signals: bucket.signals,
				affectedCount: affectedStudents.length,
				alerts: bucket.alerts,
			}),
		});
	}

	return clusters.sort((a, b) => {
		const countDiff = b.affectedStudents.length - a.affectedStudents.length;
		if (countDiff !== 0) return countDiff;
		if (b.averageRiskScore !== a.averageRiskScore) return b.averageRiskScore - a.averageRiskScore;
		return a.topicTitle.localeCompare(b.topicTitle, "de");
	});
}

// ─── Per-Topic Class Metrics ────────────────────────────────────────────────

/**
 * Summarize per-topic completion, accuracy, confidence, struggling count, and
 * average active study minutes vs `estimatedMinutes` across the active class.
 */
export function computeTopicClassMetrics(
	state: SchoolState,
	overview: ClassOverview,
): TopicClassMetrics[] {
	const classId = overview.classId || state.activeClassId || state.classes[0]?.id || "";
	const classTopics = (
		classId ? state.topics.filter((t) => t.classId === classId) : state.topics
	)
		.slice()
		.sort((a, b) => a.order - b.order);

	const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
	const studentIds =
		overview.students.length > 0
			? overview.students.map((s) => s.studentId)
			: Object.keys(overview.matrix);

	return classTopics.map((topic) => {
		const subject = subjectById.get(topic.subjectId);
		let startedCount = 0;
		let completedCount = 0;
		let strugglingCount = 0;
		let progressSum = 0;
		let progressCells = 0;
		let accuracySum = 0;
		let accuracyCount = 0;
		let confidenceSum = 0;
		let confidenceCount = 0;
		let activeMinutesSum = 0;
		let activeMinutesCount = 0;

		for (const studentId of studentIds) {
			const cell = overview.matrix[studentId]?.[topic.id];
			if (!cell) continue;

			const started =
				cell.status === "completed" ||
				cell.status === "in_progress" ||
				cell.status === "struggling" ||
				cell.activeMinutes > 0 ||
				cell.percentComplete > 0;
			if (started) startedCount++;
			if (cell.status === "completed") completedCount++;
			if (cell.status === "struggling") strugglingCount++;

			if (cell.status !== "locked") {
				progressSum += cell.percentComplete;
				progressCells++;
			}

			if (cell.accuracy !== null) {
				accuracySum += cell.accuracy;
				accuracyCount++;
			}
			if (cell.avgConfidence !== null) {
				confidenceSum += cell.avgConfidence;
				confidenceCount++;
			}
			if (cell.activeMinutes > 0) {
				activeMinutesSum += cell.activeMinutes;
				activeMinutesCount++;
			}
		}

		return {
			topicId: topic.id,
			topicTitle: topic.title,
			subjectId: topic.subjectId,
			subjectName: subject?.name ?? topic.category ?? "Allgemein",
			subjectHue: subject?.hue ?? 215,
			startedCount,
			completedCount,
			strugglingCount,
			averageProgressPercent: progressCells > 0 ? Math.round(progressSum / progressCells) : 0,
			averageAccuracy:
				accuracyCount > 0 ? Math.round((accuracySum / accuracyCount) * 1000) / 1000 : null,
			averageConfidence:
				confidenceCount > 0 ? Math.round((confidenceSum / confidenceCount) * 100) / 100 : null,
			averageActiveMinutes:
				activeMinutesCount > 0 ? Math.round(activeMinutesSum / activeMinutesCount) : 0,
			estimatedMinutes: topic.estimatedMinutes,
		};
	});
}

// ─── Lesson Briefing Markdown Generator ─────────────────────────────────────

function formatGermanDateTime(date: Date): string {
	const dd = String(date.getDate()).padStart(2, "0");
	const mm = String(date.getMonth() + 1).padStart(2, "0");
	const yyyy = date.getFullYear();
	const hh = String(date.getHours()).padStart(2, "0");
	const min = String(date.getMinutes()).padStart(2, "0");
	return `${dd}.${mm}.${yyyy}, ${hh}:${min} Uhr`;
}

function escapeMarkdownCell(text: string): string {
	return text.replace(/\|/g, "\\|").replace(/\r?\n/g, " ").trim();
}

/**
 * Generate a ready-to-print/share German Klassen- & Unterrichtsbericht (Markdown).
 */
export function buildLessonBriefingMarkdown(
	state: SchoolState,
	overview: ClassOverview,
	generatedAt: Date = new Date(),
): string {
	const classId = overview.classId || state.activeClassId || state.classes[0]?.id || "";
	const schoolClass = state.classes.find((c) => c.id === classId) ?? state.classes[0];
	const studentById = new Map(state.students.map((s) => [s.id, s]));
	const topicById = new Map(state.topics.map((t) => [t.id, t]));
	const subjectById = new Map(state.subjects.map((s) => [s.id, s]));

	const className = schoolClass?.name ?? (classId || "Klasse");
	const schoolMeta = [schoolClass?.schoolType, schoolClass?.gradeLevel].filter(Boolean).join(" · ");
	const teacherName = schoolClass?.teacherName || "Lehrkraft";

	const sortedOpenAlerts = sortTeacherAlerts(overview.openAlerts);
	const clusters = computeClassMisconceptionRadar(state, overview);
	const topicMetrics = computeTopicClassMetrics(state, overview);

	const lines: string[] = [];

	// Header & KPIs
	lines.push(`# Klassen- & Unterrichtsbericht — ${className}`);
	lines.push("");
	if (schoolMeta) {
		lines.push(`- **Schule / Jahrgang:** ${schoolMeta}`);
	}
	lines.push(`- **Lehrkraft:** ${teacherName}`);
	lines.push(`- **Erstellt am:** ${formatGermanDateTime(generatedAt)}`);
	lines.push(`- **Aktive Schüler:innen:** ${overview.kpis.activeStudents} / ${overview.kpis.totalStudents}`);
	lines.push(`- **Ø Klassenfortschritt:** ${overview.kpis.averageProgressPercent} %`);
	lines.push(
		`- **Offene Warnungen:** ${overview.kpis.openAlertsCount} (${overview.kpis.criticalAlertsCount} kritisch)`,
	);
	lines.push(`- **Abgeschlossene Module:** ${overview.kpis.completedModulesCount}`);
	lines.push("");

	// Section 1: Immediate Action Needed
	lines.push("## Sofortiger Handlungsbedarf (Offene Warnungen & Hilfeanfragen)");
	lines.push("");
	if (sortedOpenAlerts.length === 0) {
		lines.push("Aktuell liegen keine offenen Frühwarnungen oder Hilfeanfragen vor.");
		lines.push("");
	} else {
		for (const alert of sortedOpenAlerts) {
			const studentName = studentById.get(alert.studentId)?.name ?? alert.studentId;
			const topic = topicById.get(alert.topicId);
			const subjectName = subjectById.get(topic?.subjectId ?? alert.subjectId)?.name;
			const topicLabel = subjectName
				? `${subjectName} / ${topic?.title ?? alert.topicId}`
				: topic?.title ?? alert.topicId;
			const helpPrefix = isManualHelpAlert(alert) ? "[SOFORTIGE HILFEANFRAGE] " : "";
			const sevLabel = SEVERITY_LABELS[alert.severity];
			lines.push(
				`- **${helpPrefix}${studentName}** — *${topicLabel}* (${sevLabel}, Risiko ${alert.riskScore}/100)`,
			);
			if (alert.summary) {
				lines.push(`  - Befund: ${alert.summary}`);
			}
			if (alert.rootCauseAnalysis) {
				lines.push(`  - Ursache: ${alert.rootCauseAnalysis}`);
			}
			if (alert.recommendations[0]) {
				lines.push(`  - Empfehlung: **${alert.recommendations[0].label}** — ${alert.recommendations[0].description}`);
			}
		}
		lines.push("");
	}

	// Section 2: Misconception Radar
	lines.push("## Fehlvorstellungs-Radar für die nächste Unterrichtsstunde");
	lines.push("");
	if (clusters.length === 0) {
		lines.push("Keine wiederkehrenden Stolpersteine oder Fehlvorstellungen erkannt.");
		lines.push("");
	} else {
		for (const cluster of clusters) {
			const studentList = cluster.affectedStudents
				.map((s) => `${s.name} (${SEVERITY_LABELS[s.severity]}, ${s.riskScore}/100)`)
				.join(", ");
			lines.push(
				`### ${cluster.subjectName}: ${cluster.patternTitle} (*${cluster.topicTitle}*)`,
			);
			lines.push(
				`- **Betroffene Schüler:innen (${cluster.affectedStudents.length}):** ${studentList}`,
			);
			lines.push(`- **Ø Risiko-Score:** ${cluster.averageRiskScore}/100`);
			lines.push(`- **Tafel-Empfehlung:** ${cluster.recommendedBoardAction}`);
			lines.push("");
		}
	}

	// Section 3: Topic Overview
	lines.push("## Themen-Übersicht (Fortschritt, Genauigkeit, Zeitbedarf)");
	lines.push("");
	if (topicMetrics.length === 0) {
		lines.push("Derzeit sind keine Lernplan-Themen für diese Klasse hinterlegt.");
		lines.push("");
	} else {
		lines.push(
			"| Fach | Thema | Gestartet / Fertig / Hilfe | Ø Fortschritt | Ø Genauigkeit | Ø Sicherheit | Ø Zeit vs. Richtwert |",
		);
		lines.push("| --- | --- | --- | ---: | ---: | ---: | ---: |");
		for (const metric of topicMetrics) {
			const accText =
				metric.averageAccuracy !== null ? `${Math.round(metric.averageAccuracy * 100)} %` : "—";
			const confText =
				metric.averageConfidence !== null
					? `${metric.averageConfidence.toFixed(1).replace(".", ",")}/5`
					: "—";
			const timeText =
				metric.averageActiveMinutes > 0
					? `${metric.averageActiveMinutes} / ${metric.estimatedMinutes} Min.`
					: `0 / ${metric.estimatedMinutes} Min.`;
			lines.push(
				`| ${escapeMarkdownCell(metric.subjectName)} | ${escapeMarkdownCell(metric.topicTitle)} | ${metric.startedCount} / ${metric.completedCount} / ${metric.strugglingCount} | ${metric.averageProgressPercent} % | ${accText} | ${confText} | ${timeText} |`,
			);
		}
		lines.push("");
	}

	// Section 4: Individual Support & Enrichment
	lines.push("## Individuelle Förderung & Vertiefung (Schüler:innen-Status)");
	lines.push("");
	if (overview.students.length === 0) {
		lines.push("Keine Schüler:innen in dieser Klasse eingetragen.");
		lines.push("");
	} else {
		const orderedStudents = [...overview.students].sort((a, b) => {
			if (b.openAlertCount !== a.openAlertCount) return b.openAlertCount - a.openAlertCount;
			return a.averageProgressPercent - b.averageProgressPercent;
		});

		lines.push(
			"| Schüler:in | Status | Ø Fortschritt | Fertige Module | Lernzeit / Ziel | Warnungen | Lehrkraft-Hinweis |",
		);
		lines.push("| --- | --- | ---: | ---: | ---: | ---: | --- |");
		for (const stu of orderedStudents) {
			const profile = studentById.get(stu.studentId);
			const statusLabel =
				stu.openAlertCount > 0 || stu.strugglingTopics > 0
					? "Förderbedarf"
					: stu.averageProgressPercent >= 75
						? "Vertiefung möglich"
						: "Im Plan";
			const note = profile?.teacherNote?.trim() ? escapeMarkdownCell(profile.teacherNote) : "—";
			lines.push(
				`| ${escapeMarkdownCell(stu.name)} | ${statusLabel} | ${stu.averageProgressPercent} % | ${stu.completedTopics} | ${stu.activeMinutes} / ${stu.weeklyGoalMinutes} Min. | ${stu.openAlertCount} | ${note} |`,
			);
		}
		lines.push("");
	}

	return lines.join("\n");
}

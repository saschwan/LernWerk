/**
 * Struggle & slow-progress diagnostic engine.
 *
 * Pure browser-safe analyzer over native ChatRecord transcripts, PlanTrees,
 * quiz/probe/explain toolResult answers, and side-question clarification
 * threads. Produces evidence-backed German alerts and actionable teacher
 * recommendations.
 */

import type { ChatRecord } from "./contracts/chat.ts";
import { derivePlanStatusesLh } from "./contracts/plan.ts";
import type { LhMarkerMessage } from "./native-messages.ts";
import { QUESTION_TOOLS } from "./pending.ts";
import {
	computeActiveMinutesFromRecord,
	DEFAULT_ALERT_HOOK_CONFIG,
	normalizeConfidenceToFiveScale,
	readQuestionAnswerFromMessage,
	sanitizeAlertHookConfig,
	type AlertEvidence,
	type AlertHookConfig,
	type AlertRecommendation,
	type AlertSeverity,
	type CurriculumTopic,
	type SchoolStudent,
	type StruggleSignalKind,
} from "./school.ts";

// ─── Extracted session metrics & analysis result ────────────────────────────

export interface SessionMetrics {
	totalQuestions: number;
	gradedQuestions: number;
	correctAnswers: number;
	wrongAnswers: number;
	maxWrongStreak: number;
	currentWrongStreak: number;
	accuracy: number | null;
	avgConfidence: number | null;
	lowConfidenceCount: number;
	uncertaintyPhraseHits: number;
	dismissedCount: number;
	sideQuestionCount: number;
	maxSideQuestionsPerThread: number;
	activeMinutes: number;
	planTotalNodes: number;
	planVisitedNodes: number;
	maxChecksOnSingleNode: number;
	stuckNodeId: string | null;
	stuckNodeTitle: string | null;
	wrongTopicsExcerpt: string[];
}

export interface StruggleAnalysis {
	severity: AlertSeverity;
	riskScore: number;
	signals: StruggleSignalKind[];
	stuckNodeId?: string;
	stuckNodeTitle?: string;
	summary: string;
	rootCauseAnalysis: string;
	evidence: AlertEvidence[];
	recommendations: AlertRecommendation[];
	metrics: SessionMetrics;
}

const QUESTION_TOOL_SET = new Set<string>(QUESTION_TOOLS);

const UNCERTAINTY_PATTERNS: readonly RegExp[] = [
	/\bverstehe\b.{0,24}\bnicht\b/i,
	/\bkapier\w*\b.{0,20}\bnicht\b/i,
	/\bkeine\s+ahnung\b/i,
	/\bbin\b.{0,18}\bunsicher\b/i,
	/\bkomme\s+nicht\s+weiter\b/i,
	/\bhilf\s+mir\b/i,
	/\bblicke\s+nicht\s+durch\b/i,
	/\bzu\s+schwer\b/i,
	/\bverwirrt\b/i,
	/\brate\s+nur\b/i,
	/\bgeraten\b/i,
	/\bwei(?:ß|ss)\s+nicht\b/i,
	/\bh(?:ä|ae)nge\s+fest\b/i,
	/\bsteh\w*\s+auf\s+dem\s+schlauch\b/i,
	/\bmacht\s+keinen\s+sinn\b/i,
	/\bergibt\s+keinen\s+sinn\b/i,
	/\bdon'?t\s+understand\b/i,
	/\bno\s+idea\b/i,
	/\bconfused\b/i,
	/\bi'?m\s+stuck\b/i,
];

const GERMAN_STOPWORDS = new Set<string>([
	"aber",
	"alle",
	"also",
	"auch",
	"beim",
	"dass",
	"dein",
	"dem",
	"denn",
	"deren",
	"diese",
	"diesem",
	"diesen",
	"dieser",
	"dieses",
	"doch",
	"dort",
	"durch",
	"eine",
	"einem",
	"einen",
	"einer",
	"eines",
	"etwas",
	"fuer",
	"gegen",
	"gibt",
	"haben",
	"hier",
	"immer",
	"kann",
	"kein",
	"keine",
	"komme",
	"machen",
	"mehr",
	"mein",
	"mich",
	"muss",
	"nach",
	"nicht",
	"noch",
	"oder",
	"ohne",
	"sehr",
	"sein",
	"sich",
	"sind",
	"soll",
	"sondern",
	"ueber",
	"unter",
	"vom",
	"waren",
	"weil",
	"wenn",
	"werden",
	"wird",
	"wieder",
	"zwischen",
]);

function countUncertaintyHits(text: string): number {
	let hits = 0;
	for (const pattern of UNCERTAINTY_PATTERNS) {
		if (pattern.test(text)) hits++;
	}
	return hits;
}

function extractUserTextFromContent(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	const chunks: string[] = [];
	for (const block of content) {
		if (typeof block === "object" && block !== null && (block as { type?: unknown }).type === "text") {
			const text = (block as { text?: unknown }).text;
			if (typeof text === "string") chunks.push(text);
		}
	}
	return chunks.join(" ");
}

interface QuestionCallMeta {
	toolName: string;
	nodeId?: string;
	question?: string;
}

/**
 * Extract factual learning metrics from a single ChatRecord.
 */
export function extractSessionMetrics(
	record: ChatRecord,
	nowMs?: number,
	lowConfidenceThreshold: number = DEFAULT_ALERT_HOOK_CONFIG.lowConfidenceThreshold,
): SessionMetrics {
	const callById = new Map<string, QuestionCallMeta>();
	const checksByNode = new Map<string, number>();
	const wrongByNode = new Map<string, number>();
	const validNodeIds = new Set(record.tree?.nodes.map((n) => n.id) ?? []);

	let totalQuestions = 0;
	let gradedQuestions = 0;
	let correctAnswers = 0;
	let wrongAnswers = 0;
	let maxWrongStreak = 0;
	let currentWrongStreak = 0;
	let confidenceSum = 0;
	let confidenceCount = 0;
	let lowConfidenceCount = 0;
	let uncertaintyPhraseHits = 0;
	let dismissedCount = 0;
	let lastWrongNodeId: string | null = null;
	const wrongTopicsExcerpt: string[] = [];
	const learnerTexts: string[] = [];

	// 1. Walk messages in chronological order
	for (const msg of record.messages) {
		if (msg.role === "user") {
			const text = extractUserTextFromContent(msg.content);
			if (text.trim()) {
				learnerTexts.push(text);
				uncertaintyPhraseHits += countUncertaintyHits(text);
			}
			continue;
		}

		if (msg.role === "custom") {
			const marker = msg as LhMarkerMessage;
			if (marker.customType === "problem-dismissed") {
				dismissedCount++;
			} else if (marker.customType === "practice-thinking" && typeof marker.content === "string") {
				learnerTexts.push(marker.content);
				uncertaintyPhraseHits += countUncertaintyHits(marker.content);
			}
			continue;
		}

		if (msg.role === "assistant" && Array.isArray(msg.content)) {
			for (const block of msg.content) {
				if (block.type !== "toolCall" || !QUESTION_TOOL_SET.has(block.name)) continue;
				const args = (block.arguments ?? {}) as { nodeId?: unknown; question?: unknown };
				const nodeId = typeof args.nodeId === "string" && (validNodeIds.size === 0 || validNodeIds.has(args.nodeId))
					? args.nodeId
					: undefined;
				const question = typeof args.question === "string" ? args.question.trim() : undefined;
				callById.set(block.id, { toolName: block.name, nodeId, question });
				if (nodeId) {
					checksByNode.set(nodeId, (checksByNode.get(nodeId) ?? 0) + 1);
				}
			}
			continue;
		}

		if (msg.role === "toolResult") {
			const ans = readQuestionAnswerFromMessage(msg);
			if (!ans) continue;
			const callMeta = callById.get(msg.toolCallId);
			totalQuestions++;

			if (ans.dismissed) {
				dismissedCount++;
				continue;
			}

			const thinking = [ans.thinking, ans.note, ans.readingThinking, ans.text]
				.filter((s): s is string => typeof s === "string" && s.trim().length > 0)
				.join(" ");
			if (thinking) {
				learnerTexts.push(thinking);
				uncertaintyPhraseHits += countUncertaintyHits(thinking);
			}

			if (typeof ans.confidence === "number" && Number.isFinite(ans.confidence)) {
				const normalized = normalizeConfidenceToFiveScale(ans.confidence);
				confidenceSum += normalized;
				confidenceCount++;
				if (normalized <= lowConfidenceThreshold) {
					lowConfidenceCount++;
				}
			}

			const isWrong = ans.dontKnow === true || ans.correct === false;
			const isCorrect = ans.dontKnow !== true && ans.correct === true;
			if (isWrong || isCorrect) {
				gradedQuestions++;
				if (isCorrect) {
					correctAnswers++;
					currentWrongStreak = 0;
				} else {
					wrongAnswers++;
					currentWrongStreak++;
					if (currentWrongStreak > maxWrongStreak) maxWrongStreak = currentWrongStreak;
					if (callMeta?.nodeId) {
						wrongByNode.set(callMeta.nodeId, (wrongByNode.get(callMeta.nodeId) ?? 0) + 1);
						lastWrongNodeId = callMeta.nodeId;
					}
					const qText = (typeof ans.questionText === "string" && ans.questionText.trim()) || callMeta?.question || "";
					const snippet = thinking ? `${qText} (${thinking})`.trim() : qText;
					if (snippet && wrongTopicsExcerpt.length < 4) {
						wrongTopicsExcerpt.push(snippet.slice(0, 180));
					}
				}
			}
		}
	}

	// 2. Side-question clarification threads
	let sideQuestionCount = 0;
	let maxSideQuestionsPerThread = 0;
	for (const thread of record.sideChats ?? []) {
		const userTurns = thread.messages.filter((m) => m.role === "user");
		sideQuestionCount += userTurns.length;
		if (userTurns.length > maxSideQuestionsPerThread) {
			maxSideQuestionsPerThread = userTurns.length;
		}
		for (const ut of userTurns) {
			if (ut.text.trim()) {
				learnerTexts.push(ut.text);
				uncertaintyPhraseHits += countUncertaintyHits(ut.text);
			}
		}
	}

	// 3. Plan tree & node stagnation
	const planTotalNodes = record.tree?.nodes.length ?? 0;
	const statuses = record.tree ? derivePlanStatusesLh(record.tree, record.messages) : null;
	const planVisitedNodes = statuses?.visited.size ?? 0;

	let maxChecksOnSingleNode = 0;
	let stuckNodeId: string | null = null;
	for (const [nodeId, count] of checksByNode.entries()) {
		const prevWrong = stuckNodeId ? wrongByNode.get(stuckNodeId) ?? 0 : -1;
		const thisWrong = wrongByNode.get(nodeId) ?? 0;
		const isCurrent = statuses?.current === nodeId;
		const prevIsCurrent = statuses?.current === stuckNodeId;

		if (
			count > maxChecksOnSingleNode ||
			(count === maxChecksOnSingleNode &&
				(thisWrong > prevWrong || (thisWrong === prevWrong && isCurrent && !prevIsCurrent)))
		) {
			maxChecksOnSingleNode = count;
			stuckNodeId = nodeId;
		}
	}
	if (!stuckNodeId) {
		stuckNodeId = lastWrongNodeId ?? statuses?.current ?? null;
	}
	const stuckNodeTitle =
		stuckNodeId && record.tree
			? record.tree.nodes.find((n) => n.id === stuckNodeId)?.title ?? null
			: null;

	// 4. Active study time (respect optional nowMs if the session is actively running with only createdAt)
	let activeMinutes = computeActiveMinutesFromRecord(record);
	if (activeMinutes === 0 && typeof nowMs === "number" && Number.isFinite(nowMs)) {
		const created = Date.parse(record.createdAt);
		if (Number.isFinite(created) && nowMs > created) {
			activeMinutes = Math.max(1, Math.round(Math.min(nowMs - created, 15 * 60_000) / 60_000));
		}
	}

	const accuracy = gradedQuestions > 0 ? Math.round((correctAnswers / gradedQuestions) * 1000) / 1000 : null;
	const avgConfidence = confidenceCount > 0 ? Math.round((confidenceSum / confidenceCount) * 100) / 100 : null;

	return {
		totalQuestions,
		gradedQuestions,
		correctAnswers,
		wrongAnswers,
		maxWrongStreak,
		currentWrongStreak,
		accuracy,
		avgConfidence,
		lowConfidenceCount,
		uncertaintyPhraseHits,
		dismissedCount,
		sideQuestionCount,
		maxSideQuestionsPerThread,
		activeMinutes,
		planTotalNodes,
		planVisitedNodes,
		maxChecksOnSingleNode,
		stuckNodeId,
		stuckNodeTitle,
		wrongTopicsExcerpt,
	};
}

// ─── Misconception & prerequisite matching ──────────────────────────────────

function normalizeTokens(text: string): string[] {
	return text
		.toLowerCase()
		.replace(/ä/g, "ae")
		.replace(/ö/g, "oe")
		.replace(/ü/g, "ue")
		.replace(/ß/g, "ss")
		.replace(/[^a-z0-9]+/g, " ")
		.split(" ")
		.filter((tok) => tok.length >= 4 && !GERMAN_STOPWORDS.has(tok));
}

function matchMisconceptions(record: ChatRecord, metrics: SessionMetrics, topic?: CurriculumTopic): string[] {
	const misconceptions = topic?.teacherGuidance.commonMisconceptions ?? [];
	if (misconceptions.length === 0) return [];

	const corpusParts: string[] = [
		...metrics.wrongTopicsExcerpt,
		...(metrics.stuckNodeTitle ? [metrics.stuckNodeTitle] : []),
	];
	for (const thread of record.sideChats ?? []) {
		for (const m of thread.messages) {
			if (m.role === "user") corpusParts.push(m.text);
		}
	}
	for (const msg of record.messages) {
		if (msg.role === "user") {
			corpusParts.push(extractUserTextFromContent(msg.content));
		}
	}

	const corpusTokens = normalizeTokens(corpusParts.join(" "));
	if (corpusTokens.length === 0) return [];

	const matched: Array<{ text: string; score: number }> = [];
	for (const misconception of misconceptions) {
		const mTokens = normalizeTokens(misconception);
		let overlap = 0;
		for (const mt of mTokens) {
			const stem = mt.slice(0, 6);
			if (corpusTokens.some((ct) => ct === mt || (stem.length >= 5 && (ct.startsWith(stem) || mt.startsWith(ct.slice(0, 6)))))) {
				overlap++;
			}
		}
		if (overlap >= 1) {
			matched.push({ text: misconception, score: overlap });
		}
	}

	matched.sort((a, b) => b.score - a.score);
	return matched.slice(0, 2).map((m) => m.text);
}

function prerequisiteTitlesForNode(record: ChatRecord, nodeId: string | null): string[] {
	if (!nodeId || !record.tree) return [];
	const byId = new Map(record.tree.nodes.map((n) => [n.id, n.title]));
	const titles: string[] = [];
	for (const edge of record.tree.edges) {
		if (edge.to === nodeId) {
			const title = byId.get(edge.from);
			if (title) titles.push(title);
		}
	}
	return titles;
}

function severityFromRiskScore(score: number): AlertSeverity {
	if (score >= 75) return "kritisch";
	if (score >= 50) return "hoch";
	if (score >= 30) return "mittel";
	return "hinweis";
}

function formatGermanDecimal(n: number): string {
	return n.toFixed(1).replace(".", ",");
}

// ─── Main analyzer ──────────────────────────────────────────────────────────

export function analyzeSessionStruggle(params: {
	record: ChatRecord;
	topic?: CurriculumTopic;
	student?: SchoolStudent;
	config?: AlertHookConfig;
	nowMs?: number;
}): StruggleAnalysis | null {
	const { record, topic, student, nowMs } = params;
	const cfg = sanitizeAlertHookConfig(params.config ?? DEFAULT_ALERT_HOOK_CONFIG);
	const metrics = extractSessionMetrics(record, nowMs, cfg.lowConfidenceThreshold);

	const signals: StruggleSignalKind[] = [];
	const evidence: AlertEvidence[] = [];
	let score = 0;

	// Signal 1: repeated_errors
	const hitWrongStreak = metrics.maxWrongStreak >= cfg.wrongAnswerStreakThreshold;
	const hitLowAccuracy =
		metrics.gradedQuestions >= 3 && metrics.accuracy !== null && metrics.accuracy <= cfg.lowAccuracyThreshold;
	if (hitWrongStreak || hitLowAccuracy) {
		signals.push("repeated_errors");
		score += 26;
		if (metrics.currentWrongStreak >= cfg.wrongAnswerStreakThreshold) score += 10;
		if (metrics.maxWrongStreak >= cfg.wrongAnswerStreakThreshold + 1) score += 8;
		if (metrics.accuracy !== null && metrics.accuracy <= 0.35) score += 8;

		const accuracyPct = metrics.accuracy !== null ? Math.round(metrics.accuracy * 100) : 0;
		evidence.push({
			kind: "repeated_errors",
			label: "Wiederholte Fehler",
			detail: hitWrongStreak
				? `${metrics.maxWrongStreak} falsche Antworten in Folge (${metrics.wrongAnswers} von ${metrics.gradedQuestions} Aufgaben falsch).`
				: `Trefferquote bei nur ${accuracyPct} % (${metrics.wrongAnswers} von ${metrics.gradedQuestions} Aufgaben falsch).`,
			value: hitWrongStreak ? `${metrics.maxWrongStreak}× in Folge` : `${accuracyPct} % richtig`,
		});
	}

	// Signal 2: low_confidence
	const hitLowAvgConfidence =
		metrics.avgConfidence !== null && metrics.avgConfidence <= cfg.lowConfidenceThreshold;
	const hitRepeatedLowConfidence = metrics.lowConfidenceCount >= 2;
	const hitUncertaintyBurst =
		metrics.uncertaintyPhraseHits >= 2 &&
		(metrics.avgConfidence === null || metrics.avgConfidence <= cfg.lowConfidenceThreshold + 0.8);
	if (hitLowAvgConfidence || hitRepeatedLowConfidence || hitUncertaintyBurst) {
		signals.push("low_confidence");
		score += 18;
		if (metrics.avgConfidence !== null && metrics.avgConfidence <= 1.8) score += 8;
		if (metrics.uncertaintyPhraseHits >= 2) score += 6;

		const confText =
			metrics.avgConfidence !== null ? `Ø ${formatGermanDecimal(metrics.avgConfidence)} / 5` : `${metrics.uncertaintyPhraseHits} Hinweise`;
		evidence.push({
			kind: "low_confidence",
			label: "Geringe Sicherheit",
			detail:
				metrics.avgConfidence !== null
					? `Durchschnittliche Selbsteinschätzung liegt bei ${formatGermanDecimal(metrics.avgConfidence)} von 5${
							metrics.uncertaintyPhraseHits > 0
								? ` (${metrics.uncertaintyPhraseHits} sprachliche Unsicherheitssignale erkannt).`
								: "."
					  }`
					: `${metrics.uncertaintyPhraseHits} ausdrückliche Unsicherheits- oder Überforderungshinweise im Gespräch.`,
			value: confText,
		});
	}

	// Signal 3: node_stagnation
	const stagnationApplies =
		metrics.maxChecksOnSingleNode >= cfg.nodeStagnationChecks &&
		(metrics.wrongAnswers > 0 || metrics.accuracy === null || metrics.accuracy < 1);
	if (stagnationApplies) {
		signals.push("node_stagnation");
		score += 22;
		if (metrics.maxChecksOnSingleNode >= cfg.nodeStagnationChecks + 1) score += 8;

		const nodeLabel = metrics.stuckNodeTitle ?? metrics.stuckNodeId ?? "einem Lernschritt";
		evidence.push({
			kind: "node_stagnation",
			label: "Stagnation am Lernschritt",
			detail: `Bereits ${metrics.maxChecksOnSingleNode} Prüfungen auf „${nodeLabel}“ ohne sicheren Übergang zum nächsten Schritt.`,
			value: `${metrics.maxChecksOnSingleNode} Checks`,
		});
	}

	// Signal 4: slow_progress
	const estimatedMinutes = topic?.estimatedMinutes ?? 25;
	const progressRatio =
		metrics.planTotalNodes > 0 ? metrics.planVisitedNodes / metrics.planTotalNodes : 0;
	const slowThresholdMinutes = Math.round(estimatedMinutes * cfg.slowProgressMinutesMultiplier);
	const hitSlowTime =
		metrics.activeMinutes >= slowThresholdMinutes && (metrics.planTotalNodes === 0 || progressRatio < 0.75);
	const hitZeroAdvanceSlow =
		metrics.activeMinutes >= Math.round(estimatedMinutes * 0.85) &&
		metrics.planTotalNodes >= 3 &&
		metrics.planVisitedNodes === 0 &&
		metrics.totalQuestions >= 2;
	if (hitSlowTime || hitZeroAdvanceSlow) {
		signals.push("slow_progress");
		score += 24;
		if (metrics.activeMinutes >= Math.round(estimatedMinutes * (cfg.slowProgressMinutesMultiplier + 0.35))) {
			score += 8;
		}
		if (metrics.planTotalNodes >= 2 && metrics.planVisitedNodes === 0) {
			score += 4;
		}

		const progressPct = Math.round(progressRatio * 100);
		evidence.push({
			kind: "slow_progress",
			label: "Verlangsamter Lernfortschritt",
			detail: `${metrics.activeMinutes} Min. aktive Lernzeit (Richtwert: ${estimatedMinutes} Min.) bei erst ${progressPct} % abgeschlossenen Plan-Schritten.`,
			value: `${metrics.activeMinutes} Min. / ${progressPct} %`,
		});
	}

	// Signal 5: high_clarification_friction
	const hitSideBurst =
		metrics.sideQuestionCount >= cfg.sideQuestionBurstThreshold ||
		metrics.maxSideQuestionsPerThread >= cfg.sideQuestionBurstThreshold;
	if (hitSideBurst) {
		signals.push("high_clarification_friction");
		score += 20;
		if (
			metrics.sideQuestionCount >= cfg.sideQuestionBurstThreshold + 2 ||
			metrics.maxSideQuestionsPerThread >= cfg.sideQuestionBurstThreshold
		) {
			score += 8;
		}

		evidence.push({
			kind: "high_clarification_friction",
			label: "Hoher Klärungsbedarf",
			detail: `${metrics.sideQuestionCount} Rückfragen in Neben-Threads (maximal ${metrics.maxSideQuestionsPerThread} in einem Abschnitt) deuten auf Verständnisbarrieren hin.`,
			value: `${metrics.sideQuestionCount} Rückfragen`,
		});
	}

	// Signal 6: dismissed_questions
	if (metrics.dismissedCount >= cfg.dismissedQuestionsThreshold) {
		signals.push("dismissed_questions");
		score += 18;
		if (metrics.dismissedCount >= cfg.dismissedQuestionsThreshold + 1) score += 8;

		evidence.push({
			kind: "dismissed_questions",
			label: "Übersprungene Aufgaben",
			detail: `${metrics.dismissedCount} Verständnisfragen wurden abgebrochen oder übersprungen — mögliches Vermeidungsverhalten bei Überforderung.`,
			value: `${metrics.dismissedCount}× übersprungen`,
		});
	}

	if (signals.length === 0) return null;

	// Synergy bonus when several independent signals converge
	if (signals.length >= 4) score += 10;
	else if (signals.length >= 3) score += 6;

	const riskScore = Math.max(1, Math.min(100, Math.round(score)));
	const severity = severityFromRiskScore(riskScore);

	// Build German summary, root-cause diagnosis, and actionable recommendations
	const studentName = student?.name ?? "Die Schülerin / der Schüler";
	const topicTitle = topic?.title ?? record.title;
	const focusLabel = metrics.stuckNodeTitle ? `„${metrics.stuckNodeTitle}“` : `„${topicTitle}“`;

	const signalShortLabels: Record<StruggleSignalKind, string> = {
		repeated_errors: "wiederholte Fehler",
		low_confidence: "geringe Sicherheit",
		node_stagnation: "Stagnation am aktuellen Lernschritt",
		slow_progress: "verlangsamter Fortschritt",
		high_clarification_friction: "hoher Rückfragebedarf",
		dismissed_questions: "übersprungene Aufgaben",
		help_requested: "direkte Hilfeanfrage",
	};

	const primarySymptoms = signals.slice(0, 2).map((s) => signalShortLabels[s]).join(" und ");
	const summary = `${studentName} zeigt ${primarySymptoms} bei ${focusLabel} (${topicTitle}).`;

	const matchedMisconceptions = matchMisconceptions(record, metrics, topic);
	const prereqTitles = prerequisiteTitlesForNode(record, metrics.stuckNodeId);

	const rootParts: string[] = [];
	if (metrics.stuckNodeTitle) {
		rootParts.push(`Der Engpass liegt im Lernschritt „${metrics.stuckNodeTitle}“ innerhalb von „${topicTitle}“.`);
	} else {
		rootParts.push(`Im Thema „${topicTitle}“ treten deutliche Lernhürden auf.`);
	}

	if (matchedMisconceptions.length > 0) {
		rootParts.push(
			`Die Antworten und Rückfragen passen zum bekannten Fehlkonzept: ${matchedMisconceptions.map((m) => `„${m}“`).join("; ")}.`,
		);
	}

	if (prereqTitles.length > 0) {
		rootParts.push(
			`Möglicherweise fehlt noch Sicherheit bei der vorgelagerten Grundlage ${prereqTitles.map((t) => `„${t}“`).join(" bzw. ")}.`,
		);
	}

	if (signals.includes("slow_progress") && signals.includes("high_clarification_friction")) {
		rootParts.push(
			`Die Kombination aus ${metrics.activeMinutes} Min. Lernzeit und ${metrics.sideQuestionCount} Nebenfragen spricht für eine zu hohe kognitive Last pro Schritt.`,
		);
	} else if (signals.includes("low_confidence") && signals.includes("dismissed_questions")) {
		rootParts.push(
			`Das Überspringen von ${metrics.dismissedCount} Fragen zusammen mit niedriger Selbsteinschätzung weist auf Verunsicherung hin.`,
		);
	} else if (signals.includes("repeated_errors")) {
		rootParts.push(
			`${metrics.wrongAnswers} von ${metrics.gradedQuestions} bearbeiteten Aufgaben wurden falsch gelöst (max. ${metrics.maxWrongStreak} in Folge).`,
		);
	}

	const rootCauseAnalysis = rootParts.join(" ");

	// Tailored German recommendations
	const recommendations: AlertRecommendation[] = [];

	const impulseTarget = metrics.stuckNodeTitle ?? topicTitle;
	const misconceptionHint = matchedMisconceptions[0]
		? ` Gehe gezielt auf das Fehlkonzept „${matchedMisconceptions[0]}“ ein und nutze ein sehr anschauliches Alltags- oder Zahlenbeispiel.`
		: " Zerlege den Schritt in zwei ganz kleine Teilfragen mit einem konkreten, anschaulichen Beispiel.";

	recommendations.push({
		id: `rec_impulse_${record.id}`,
		actionType: "send_impulse",
		label: "Tutor-Impuls senden",
		description: `Dem KI-Tutor eine gezielte Hilfestellung für ${focusLabel} mitgeben.`,
		suggestedImpulse: `Bitte geh mit ${student?.name.split(" ")[0] ?? "dem Lernenden"} bei „${impulseTarget}“ einen Schritt zurück.${misconceptionHint} Bestärke kleine Fortschritte explizit.`,
	});

	if (
		(signals.includes("repeated_errors") || signals.includes("node_stagnation") || signals.includes("slow_progress")) &&
		topic?.difficulty !== "basis"
	) {
		recommendations.push({
			id: `rec_basis_${record.id}`,
			actionType: "switch_to_basis",
			label: "Auf Basis-Niveau umstellen",
			description: "Schwierigkeitsgrad für dieses Thema individuell auf „Basis“ absenken und kleinere Zwischenschritte aktivieren.",
		});
	}

	if (
		(signals.includes("repeated_errors") || signals.includes("slow_progress")) &&
		topic?.teacherGuidance.allowPracticeMode !== false
	) {
		recommendations.push({
			id: `rec_practice_${record.id}`,
			actionType: "start_practice",
			label: "Gezielte Übungs-Session starten",
			description: `Eine geführte Übungsphase mit kleinen Aufgaben zu ${focusLabel} anstoßen.`,
		});
	}

	if (
		severity === "kritisch" ||
		severity === "hoch" ||
		signals.includes("low_confidence") ||
		signals.includes("dismissed_questions")
	) {
		recommendations.push({
			id: `rec_checkin_${record.id}`,
			actionType: "check_in",
			label: "Kurzes 1:1-Gespräch führen",
			description: `Persönlich nachfragen, was bei ${focusLabel} gerade blockiert, und kurz gemeinsam das Kernprinzip klären.`,
		});
	}

	return {
		severity,
		riskScore,
		signals,
		...(metrics.stuckNodeId ? { stuckNodeId: metrics.stuckNodeId } : {}),
		...(metrics.stuckNodeTitle ? { stuckNodeTitle: metrics.stuckNodeTitle } : {}),
		summary,
		rootCauseAnalysis,
		evidence,
		recommendations,
		metrics,
	};
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CURRENT_CHAT_VERSION, type ChatRecord } from "../src/core/contracts/chat.ts";
import type { PlanTree } from "../src/core/contracts/plan.ts";
import type { LhMessage } from "../src/core/native-messages.ts";
import type { QuestionAnswerData } from "../src/core/question-core.ts";
import {
	DEFAULT_ALERT_HOOK_CONFIG,
	type CurriculumTopic,
	type SchoolStudent,
} from "../src/core/school.ts";
import { analyzeSessionStruggle, extractSessionMetrics } from "../src/core/struggle-detector.ts";

const BASE_TS = Date.parse("2026-12-24T10:00:00Z");

const SAMPLE_TREE: PlanTree = {
	version: 1,
	nodes: [
		{ id: "n1", title: "Normalparabel" },
		{ id: "n2", title: "Scheitelpunktform & Vorzeichen" },
		{ id: "n3", title: "Streckfaktor a" },
		{ id: "n4", title: "Quadratische Ergänzung" },
	],
	edges: [
		{ from: "n1", to: "n2" },
		{ from: "n2", to: "n3" },
		{ from: "n3", to: "n4" },
	],
};

const SAMPLE_TOPIC: CurriculumTopic = {
	id: "top_test",
	subjectId: "subj_mathe",
	classId: "cls_9b",
	order: 1,
	title: "Quadratische Funktionen",
	category: "Analysis",
	description: "Parabeln verstehen",
	estimatedMinutes: 25,
	difficulty: "mittel",
	prerequisites: [],
	releaseStatus: "recommended",
	teacherGuidance: {
		learningObjectives: ["Scheitelpunkt ablesen"],
		keyConcepts: ["Scheitelpunktform", "Vorzeichenwechsel"],
		commonMisconceptions: [
			"Vorzeichenwechsel in der Klammer (x - d)² führt häufig zur Verwechslung von +d und -d",
		],
		pedagogicalHints: "Nullstelle der Klammer prüfen lassen",
		targetGrade: "9. Klasse",
		socraticStrictness: "ausgewogen",
		allowPracticeMode: true,
	},
	createdAt: new Date(BASE_TS).toISOString(),
	updatedAt: new Date(BASE_TS).toISOString(),
};

const SAMPLE_STUDENT: SchoolStudent = {
	id: "stu_test",
	name: "Lea Sommer",
	initials: "LS",
	avatarHue: 200,
	classId: "cls_9b",
	teacherNote: "",
	weeklyGoalMinutes: 90,
	streakDays: 3,
	topicOverrides: {},
	impulses: [],
};

function makeQuizPair(opts: {
	id: string;
	nodeId: string;
	question: string;
	correct?: boolean;
	confidence?: number;
	thinking?: string;
	dismissed?: boolean;
	dontKnow?: boolean;
	offsetMin: number;
}): [LhMessage, LhMessage] {
	const callId = `call_${opts.id}`;
	const askTs = BASE_TS + opts.offsetMin * 60_000;
	const ansTs = askTs + 2 * 60_000;

	const assistant: LhMessage = {
		id: `msg_${opts.id}_a`,
		role: "assistant",
		content: [
			{ type: "text", text: "Prüfen wir dein Verständnis." },
			{
				type: "toolCall",
				id: callId,
				name: "quiz",
				arguments: {
					type: "check",
					nodeId: opts.nodeId,
					question: opts.question,
					options: [
						{ label: "A", value: "a" },
						{ label: "B", value: "b" },
					],
					explanation: "Erklärung",
					correctAnswer: "a",
				},
			},
		],
		api: "test",
		provider: "test",
		model: "test",
		usage: {
			input: 0,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
		},
		stopReason: "toolUse",
		timestamp: askTs,
	} as LhMessage;

	const details: QuestionAnswerData = {
		kind: "quiz",
		tool: "quiz",
		questionText: opts.question,
		dontKnow: opts.dontKnow === true,
		answers: [],
		...(opts.thinking ? { thinking: opts.thinking } : {}),
		...(opts.confidence !== undefined ? { confidence: opts.confidence } : {}),
		...(opts.correct !== undefined ? { correct: opts.correct } : {}),
		...(opts.dismissed ? { dismissed: true } : {}),
		answeredAt: new Date(ansTs).toISOString(),
	};

	const result: LhMessage = {
		id: `msg_${opts.id}_r`,
		role: "toolResult",
		toolCallId: callId,
		toolName: "quiz",
		content: [{ type: "text", text: JSON.stringify(details) }],
		details: details as never,
		isError: false,
		timestamp: ansTs,
	} as LhMessage;

	return [assistant, result];
}

function makeRecord(messages: LhMessage[], extra?: Partial<ChatRecord>): ChatRecord {
	const lastTs = messages.at(-1)?.timestamp ?? BASE_TS;
	return {
		id: "chat_test",
		title: "Test Session",
		createdAt: new Date(BASE_TS).toISOString(),
		updatedAt: new Date(lastTs).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: SAMPLE_TREE,
		messages,
		...extra,
	};
}

describe("struggle-detector automated signals", () => {
	it("returns null on a healthy session with solid progress and confidence", () => {
		const record = makeRecord([
			...makeQuizPair({ id: "q1", nodeId: "n1", question: "Scheitelpunkt f(x)=x²?", correct: true, confidence: 90, offsetMin: 1 }),
			...makeQuizPair({ id: "q2", nodeId: "n2", question: "Verschiebung?", correct: true, confidence: 70, offsetMin: 6 }),
			...makeQuizPair({ id: "q3", nodeId: "n3", question: "Streckfaktor?", correct: true, confidence: 90, offsetMin: 11 }),
		]);

		const analysis = analyzeSessionStruggle({
			record,
			topic: SAMPLE_TOPIC,
			student: SAMPLE_STUDENT,
			config: DEFAULT_ALERT_HOOK_CONFIG,
		});
		assert.equal(analysis, null);
	});

	it("detects repeated_errors and matches common misconceptions + prerequisite nodes", () => {
		const record = makeRecord([
			...makeQuizPair({ id: "q1", nodeId: "n1", question: "Normalparabel", correct: true, confidence: 70, offsetMin: 1 }),
			...makeQuizPair({
				id: "q2",
				nodeId: "n2",
				question: "Scheitelpunkt bei (x - 3)²?",
				correct: false,
				confidence: 70,
				thinking: "Bei der Klammer mit Minus ist das Vorzeichen doch negativ",
				offsetMin: 5,
			}),
			...makeQuizPair({
				id: "q3",
				nodeId: "n2",
				question: "Scheitelpunkt bei (x + 2)²?",
				correct: false,
				confidence: 50,
				offsetMin: 9,
			}),
		]);

		const analysis = analyzeSessionStruggle({
			record,
			topic: SAMPLE_TOPIC,
			student: SAMPLE_STUDENT,
		});

		assert.ok(analysis);
		assert.ok(analysis.signals.includes("repeated_errors"));
		assert.equal(analysis.stuckNodeId, "n2");
		assert.equal(analysis.stuckNodeTitle, "Scheitelpunktform & Vorzeichen");
		assert.match(analysis.rootCauseAnalysis, /Vorzeichenwechsel/i);
		assert.match(analysis.rootCauseAnalysis, /Normalparabel/);
		assert.ok(analysis.recommendations.some((r) => r.actionType === "send_impulse" && r.suggestedImpulse));
		assert.ok(analysis.recommendations.some((r) => r.actionType === "switch_to_basis"));
	});

	it("detects low_confidence via native 0..100 confidence, 1..5 confidence, and German uncertainty phrases", () => {
		const record = makeRecord([
			{ id: "u1", role: "user", content: "Ich verstehe das nicht und komme nicht weiter.", timestamp: BASE_TS } as LhMessage,
			...makeQuizPair({
				id: "q1",
				nodeId: "n1",
				question: "Testfrage",
				correct: true,
				confidence: 30, // maps to 2.2 on 1..5 scale
				thinking: "Ich bin mir total unsicher und rate nur.",
				offsetMin: 2,
			}),
			...makeQuizPair({
				id: "q2",
				nodeId: "n2",
				question: "Zweite Frage",
				correct: true,
				confidence: 1.5, // direct 1..5 scale
				offsetMin: 6,
			}),
		]);

		const metrics = extractSessionMetrics(record);
		assert.equal(metrics.lowConfidenceCount, 2);
		assert.ok(metrics.uncertaintyPhraseHits >= 2);
		assert.ok(metrics.avgConfidence !== null && metrics.avgConfidence <= 2.2);

		const analysis = analyzeSessionStruggle({ record, topic: SAMPLE_TOPIC, student: SAMPLE_STUDENT });
		assert.ok(analysis);
		assert.ok(analysis.signals.includes("low_confidence"));
		assert.ok(analysis.evidence.some((e) => e.kind === "low_confidence"));
		assert.ok(analysis.recommendations.some((r) => r.actionType === "check_in"));
	});

	it("detects node_stagnation when 3+ checks pile up on a single node without mastery", () => {
		const record = makeRecord([
			...makeQuizPair({ id: "q1", nodeId: "n2", question: "Check 1", correct: false, confidence: 50, offsetMin: 1 }),
			...makeQuizPair({ id: "q2", nodeId: "n2", question: "Check 2", correct: true, confidence: 50, offsetMin: 5 }),
			...makeQuizPair({ id: "q3", nodeId: "n2", question: "Check 3", correct: false, confidence: 50, offsetMin: 9 }),
		]);

		const analysis = analyzeSessionStruggle({ record, topic: SAMPLE_TOPIC, student: SAMPLE_STUDENT });
		assert.ok(analysis);
		assert.ok(analysis.signals.includes("node_stagnation"));
		assert.equal(analysis.metrics.maxChecksOnSingleNode, 3);
		assert.equal(analysis.stuckNodeId, "n2");
	});

	it("detects slow_progress when active minutes exceed topic estimate * multiplier with low progress", () => {
		// estimatedMinutes = 25, multiplier = 1.4 -> threshold = 35 min
		const record = makeRecord([
			{ id: "u1", role: "user", content: "Start", timestamp: BASE_TS } as LhMessage,
			{ id: "u2", role: "user", content: "Noch am Anfang", timestamp: BASE_TS + 12 * 60_000 } as LhMessage,
			{ id: "u3", role: "user", content: "Immer noch", timestamp: BASE_TS + 24 * 60_000 } as LhMessage,
			...makeQuizPair({ id: "q1", nodeId: "n1", question: "Erste Frage", correct: true, confidence: 70, offsetMin: 36 }),
			{ id: "u4", role: "user", content: "Weiter", timestamp: BASE_TS + 42 * 60_000 } as LhMessage,
		]);

		const analysis = analyzeSessionStruggle({ record, topic: SAMPLE_TOPIC, student: SAMPLE_STUDENT });
		assert.ok(analysis);
		assert.ok(analysis.signals.includes("slow_progress"));
		assert.ok(analysis.metrics.activeMinutes >= 35);
	});

	it("detects high_clarification_friction from side-chat bursts", () => {
		const record = makeRecord(
			[...makeQuizPair({ id: "q1", nodeId: "n1", question: "Frage 1", correct: true, confidence: 70, offsetMin: 2 })],
			{
				sideChats: [
					{
						id: "side_1",
						anchor: { messageId: "msg_q1_a", partId: "msg_q1_a-t0", blockIndex: 0, blockText: "Text" },
						open: true,
						createdAt: new Date(BASE_TS + 60_000).toISOString(),
						messages: [
							{ id: "s1", role: "user", text: "Was bedeutet das?", at: new Date(BASE_TS + 60_000).toISOString() },
							{ id: "s2", role: "assistant", text: "Antwort 1", at: new Date(BASE_TS + 70_000).toISOString() },
							{ id: "s3", role: "user", text: "Und warum gilt das hier?", at: new Date(BASE_TS + 90_000).toISOString() },
							{ id: "s4", role: "assistant", text: "Antwort 2", at: new Date(BASE_TS + 100_000).toISOString() },
							{ id: "s5", role: "user", text: "Kannst du noch ein Beispiel geben?", at: new Date(BASE_TS + 120_000).toISOString() },
						],
					},
				],
			},
		);

		const analysis = analyzeSessionStruggle({ record, topic: SAMPLE_TOPIC, student: SAMPLE_STUDENT });
		assert.ok(analysis);
		assert.ok(analysis.signals.includes("high_clarification_friction"));
		assert.equal(analysis.metrics.sideQuestionCount, 3);
		assert.equal(analysis.metrics.maxSideQuestionsPerThread, 3);
	});

	it("detects dismissed_questions from both dismissed quizzes and practice problem-dismissed markers", () => {
		const record = makeRecord([
			...makeQuizPair({ id: "q1", nodeId: "n1", question: "Übersprungen 1", dismissed: true, offsetMin: 1 }),
			{
				id: "m_dismiss",
				role: "custom",
				customType: "problem-dismissed",
				content: "",
				display: true,
				details: { problemCallId: "prob_1" },
				timestamp: BASE_TS + 5 * 60_000,
			} as LhMessage,
		]);

		const analysis = analyzeSessionStruggle({ record, topic: SAMPLE_TOPIC, student: SAMPLE_STUDENT });
		assert.ok(analysis);
		assert.ok(analysis.signals.includes("dismissed_questions"));
		assert.equal(analysis.metrics.dismissedCount, 2);
	});

	it("escalates to kritisch when multiple strong struggle signals combine", () => {
		const record = makeRecord([
			...makeQuizPair({ id: "q1", nodeId: "n2", question: "F1", correct: false, confidence: 0, thinking: "Ich verstehe das nicht", offsetMin: 1 }),
			...makeQuizPair({ id: "q2", nodeId: "n2", question: "F2", correct: false, confidence: 0, thinking: "Ich komme nicht weiter", offsetMin: 12 }),
			...makeQuizPair({ id: "q3", nodeId: "n2", question: "F3", correct: false, confidence: 0, offsetMin: 24 }),
			...makeQuizPair({ id: "q4", nodeId: "n2", question: "F4", dismissed: true, offsetMin: 36 }),
			...makeQuizPair({ id: "q5", nodeId: "n2", question: "F5", dismissed: true, offsetMin: 42 }),
		]);

		const analysis = analyzeSessionStruggle({ record, topic: SAMPLE_TOPIC, student: SAMPLE_STUDENT });
		assert.ok(analysis);
		assert.equal(analysis.severity, "kritisch");
		assert.ok(analysis.riskScore >= 75);
		assert.ok(analysis.signals.length >= 4);
		assert.match(analysis.summary, /Lea Sommer/);
	});
});

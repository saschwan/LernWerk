/**
 * Demo classroom seeder — Swiss 4th Grade Primarschule (Lehrplan 21, Zyklus 2).
 *
 * Seeds three realistic classes:
 *  - Klasse 4b (cls_4b): Populated 4th-grade class (Frau Dr. Weber) with full
 *    13-topic Swiss 4th grade syllabus, 5 students with individualized topic
 *    assignments, authentic 4th-grade transcripts, evidence-backed struggle
 *    alerts, and distinct per-student Knowledge Graphs.
 *  - Klasse 4a (class_4a): Fresh-start 4th-grade class with full syllabus and
 *    3 students (Lena, Noah, Sofia) assigned 3 starter topics (0 % progress,
 *    0 chats, empty personal Knowledge Graphs).
 *  - Klasse 5a (class_5a): Empty class (Herr Keller) with 0 students and 0
 *    topics so teachers can test choosing a syllabus from scratch.
 */

import { CURRENT_CHAT_VERSION, type ChatRecord, type SideChatThread } from "./contracts/chat.ts";
import type { GraphChain, GraphNode } from "./contracts/graph.ts";
import type { PlanTree } from "./contracts/plan.ts";
import type { LhMessage } from "./native-messages.ts";
import { compactAnswerForModel, type QuestionAnswerData } from "./question-core.ts";
import type { SourceOrganization } from "./source-organization.ts";
import {
	DEFAULT_ALERT_HOOK_CONFIG,
	type SchoolClass,
	type SchoolState,
	type SchoolStudent,
	type SessionSchoolLink,
	type TeacherAlert,
} from "./school.ts";
import { analyzeSessionStruggle } from "./struggle-detector.ts";
import { instantiateSyllabusForClass } from "./syllabus.ts";

export interface DemoClassroomSeed {
	schoolState: SchoolState;
	demoChats: ChatRecord[];
	demoGraphNodes: GraphNode[];
	demoGraphChains: GraphChain[];
	demoOrganization: SourceOrganization;
}

const ZERO_USAGE = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 0,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
} as const;

function userMsg(id: string, text: string, ts: number): LhMessage {
	return { id, role: "user", content: text, timestamp: ts } as LhMessage;
}

function assistantTextMsg(id: string, text: string, ts: number): LhMessage {
	return {
		id,
		role: "assistant",
		content: [{ type: "text", text }],
		api: "demo-seed",
		provider: "demo",
		model: "school-tutor",
		usage: ZERO_USAGE,
		stopReason: "stop",
		timestamp: ts,
	} as LhMessage;
}

interface QuizStepSpec {
	prefix: string;
	nodeId: string;
	introText: string;
	question: string;
	options: Array<{ label: string; value: string }>;
	correctValue: string;
	selectedValue?: string;
	explanation: string;
	confidence?: number;
	thinking?: string;
	dontKnow?: boolean;
	dismissed?: boolean;
	askTs: number;
	answerTs: number;
}

function quizStepMessages(spec: QuizStepSpec): [LhMessage, LhMessage] {
	const callId = `call_${spec.prefix}`;
	const assistant: LhMessage = {
		id: `msg_${spec.prefix}_a`,
		role: "assistant",
		content: [
			{ type: "text", text: spec.introText },
			{
				type: "toolCall",
				id: callId,
				name: "quiz",
				arguments: {
					type: "check",
					nodeId: spec.nodeId,
					question: spec.question,
					options: spec.options,
					explanation: spec.explanation,
					correctAnswer: spec.correctValue,
				},
			},
		],
		api: "demo-seed",
		provider: "demo",
		model: "school-tutor",
		usage: ZERO_USAGE,
		stopReason: "toolUse",
		timestamp: spec.askTs,
	} as LhMessage;

	const correctIdx = spec.options.findIndex((o) => o.value === spec.correctValue) + 1;
	const selectedIdx = spec.selectedValue
		? spec.options.findIndex((o) => o.value === spec.selectedValue) + 1
		: 0;
	const selectedOpt = selectedIdx > 0 ? spec.options[selectedIdx - 1] : undefined;

	const answerData: QuestionAnswerData = spec.dismissed
		? {
				kind: "quiz",
				tool: "quiz",
				questionType: "check",
				questionText: spec.question,
				options: spec.options.map((o, i) => ({ index: i + 1, label: o.label })),
				dontKnow: false,
				answers: [],
				dismissed: true,
				answeredAt: new Date(spec.answerTs).toISOString(),
			}
		: {
				kind: "quiz",
				tool: "quiz",
				questionType: "check",
				questionText: spec.question,
				options: spec.options.map((o, i) => ({ index: i + 1, label: o.label })),
				dontKnow: spec.dontKnow === true,
				answers:
					!spec.dontKnow && selectedOpt
						? [{ label: selectedOpt.label, value: selectedOpt.value, index: selectedIdx }]
						: [],
				...(spec.thinking ? { thinking: spec.thinking } : {}),
				...(spec.confidence !== undefined && !spec.dontKnow ? { confidence: spec.confidence } : {}),
				correct: spec.dontKnow ? false : spec.selectedValue === spec.correctValue,
				correctIndices: correctIdx > 0 ? [correctIdx] : [],
				explanation: spec.explanation,
				answeredAt: new Date(spec.answerTs).toISOString(),
			};

	const result: LhMessage = {
		id: `msg_${spec.prefix}_r`,
		role: "toolResult",
		toolCallId: callId,
		toolName: "quiz",
		content: [{ type: "text", text: JSON.stringify(compactAnswerForModel(answerData)) }],
		details: answerData as never,
		isError: false,
		timestamp: spec.answerTs,
	} as LhMessage;

	return [assistant, result];
}

export function buildDemoClassroomSeed(now: Date = new Date()): DemoClassroomSeed {
	const nowMs = now.getTime();
	const nowIso = now.toISOString();
	const minsAgo = (m: number) => nowMs - m * 60_000;
	const hoursAgoIso = (h: number) => new Date(nowMs - h * 3_600_000).toISOString();
	const daysAgoIso = (d: number) => new Date(nowMs - d * 86_400_000).toISOString();

	// 1. Instantiate Swiss 4th Grade Syllabus (LP21) for Klasse 4b and Klasse 4a
	const syl4b = instantiateSyllabusForClass({
		presetId: "lp21-ch-4",
		classId: "cls_4b",
		idPrefix: "top_4b",
		nowIso: daysAgoIso(14),
	})!;
	const syl4a = instantiateSyllabusForClass({
		presetId: "lp21-ch-4",
		classId: "class_4a",
		idPrefix: "top_4a",
		nowIso: daysAgoIso(5),
	})!;

	const subjects = syl4b.subjects;
	const topics = [...syl4b.topics, ...syl4a.topics];
	const t4b = syl4b.topicIdBySlug;
	const t4a = syl4a.topicIdBySlug;

	// 2. Classes
	const class4b: SchoolClass = {
		id: "cls_4b",
		name: "Klasse 4b",
		schoolType: "Primarschule Zürich",
		gradeLevel: "4. Klasse",
		teacherName: "Frau Dr. Weber",
		subjectIds: subjects.map((s) => s.id),
		syllabusId: "lp21-ch-4",
	};

	const class4a: SchoolClass = {
		id: "class_4a",
		name: "Klasse 4a",
		schoolType: "Primarschule Zürich (Neustart)",
		gradeLevel: "4. Klasse",
		teacherName: "Frau Dr. Weber",
		subjectIds: subjects.map((s) => s.id),
		syllabusId: "lp21-ch-4",
	};

	const class5a: SchoolClass = {
		id: "class_5a",
		name: "Klasse 5a",
		schoolType: "Primarschule (Leer)",
		gradeLevel: "5. Klasse",
		teacherName: "Herr Keller",
		subjectIds: [],
	};

	// 3. Students with individualized topic assignments from the Swiss 4th grade syllabus
	const students: SchoolStudent[] = [
		{
			id: "stu_mia",
			name: "Mia Weber",
			initials: "MW",
			avatarHue: 340,
			classId: "cls_4b",
			teacherNote:
				"Sehr neugierig in NMG (Wasserkreislauf souverän). Beim schriftlichen Subtrahieren verwechselt sie beim Borgen noch oft oben/unten.",
			weeklyGoalMinutes: 90,
			streakDays: 4,
			assignedTopicIds: [
				t4b.ma_zahlen!,
				t4b.ma_addsub!,
				t4b.de_sachtext!,
				t4b.nmg_wasser!,
				t4b.nmg_wald!,
			],
			topicOverrides: {
				[t4b.ma_zahlen!]: {
					completedGoalIds: syl4b.topics
						.find((t) => t.id === t4b.ma_zahlen)!
						.goals!.map((g) => g.id),
				},
			},
			impulses: [],
		},
		{
			id: "stu_lukas",
			name: "Lukas Brenner",
			initials: "LB",
			avatarHue: 205,
			classId: "cls_4b",
			teacherNote:
				"Begeistert von Technik & Stromkreisen, stellt viele neugierige Rückfragen. Braucht beim Runden grosser Zahlen noch ruhige Zwischenschritte.",
			weeklyGoalMinutes: 80,
			streakDays: 3,
			assignedTopicIds: [
				t4b.ma_zahlen!,
				t4b.ma_groessen!,
				t4b.nmg_wasser!,
				t4b.nmg_strom!,
				t4b.mi_algorithmen!,
			],
			topicOverrides: {
				[t4b.nmg_strom!]: { unlocked: true },
			},
			impulses: [],
		},
		{
			id: "stu_amina",
			name: "Amina Kaya",
			initials: "AK",
			avatarHue: 155,
			classId: "cls_4b",
			teacherNote:
				"Arbeitet sehr selbstständig und sicher. Bereit für schriftliche Multiplikation/Division und vertiefende Schweizer Geografie.",
			weeklyGoalMinutes: 110,
			streakDays: 6,
			assignedTopicIds: [
				t4b.ma_zahlen!,
				t4b.ma_addsub!,
				t4b.ma_muldiv!,
				t4b.de_sachtext!,
				t4b.nmg_schweiz!,
			],
			topicOverrides: {
				[t4b.ma_muldiv!]: { unlocked: true },
			},
			impulses: [],
		},
		{
			id: "stu_jonas",
			name: "Jonas Lindner",
			initials: "JL",
			avatarHue: 42,
			classId: "cls_4b",
			teacherNote:
				"Gute Fortschritte bei Wortarten und Wald-Themen; arbeitet gleichmässig und aufmerksam.",
			weeklyGoalMinutes: 85,
			streakDays: 2,
			assignedTopicIds: [
				t4b.ma_zahlen!,
				t4b.de_wortarten!,
				t4b.nmg_wald!,
				t4b.mi_algorithmen!,
			],
			topicOverrides: {},
			impulses: [],
		},
		{
			id: "stu_klara",
			name: "Klara Hofstetter",
			initials: "KH",
			avatarHue: 285,
			classId: "cls_4b",
			teacherNote:
				"Stark in Medien & Informatik (Algorithmen). Überspringt in Mathe manchmal Aufgaben, wenn sie unsicher ist — kurz ermutigen.",
			weeklyGoalMinutes: 90,
			streakDays: 5,
			assignedTopicIds: [
				t4b.ma_zahlen!,
				t4b.ma_addsub!,
				t4b.de_sachtext!,
				t4b.mi_algorithmen!,
			],
			topicOverrides: {
				[t4b.ma_zahlen!]: {
					completedGoalIds: syl4b.topics
						.find((t) => t.id === t4b.ma_zahlen)!
						.goals!.map((g) => g.id),
				},
			},
			impulses: [],
		},
		// Fresh-start Klasse 4a (assigned 3 starter topics, 0 % progress, 0 graph nodes)
		{
			id: "stu_lena",
			name: "Lena Frei",
			initials: "LF",
			avatarHue: 190,
			classId: "class_4a",
			teacherNote: "Neustart-Klasse 4a — beginnt mit Zahlenraum, Sachtexten und Wasserkreislauf.",
			weeklyGoalMinutes: 80,
			streakDays: 0,
			assignedTopicIds: [t4a.ma_zahlen!, t4a.de_sachtext!, t4a.nmg_wasser!],
			topicOverrides: {},
			impulses: [],
		},
		{
			id: "stu_noah",
			name: "Noah Keller",
			initials: "NK",
			avatarHue: 140,
			classId: "class_4a",
			teacherNote: "Neustart-Klasse 4a — Startthemen aus Mathematik, Deutsch und NMG zugewiesen.",
			weeklyGoalMinutes: 80,
			streakDays: 0,
			assignedTopicIds: [t4a.ma_zahlen!, t4a.de_wortarten!, t4a.nmg_wasser!],
			topicOverrides: {},
			impulses: [],
		},
		{
			id: "stu_sofia",
			name: "Sofia Meier",
			initials: "SM",
			avatarHue: 315,
			classId: "class_4a",
			teacherNote: "Neustart-Klasse 4a — Startthemen inklusive Algorithmen im Alltag zugewiesen.",
			weeklyGoalMinutes: 90,
			streakDays: 0,
			assignedTopicIds: [t4a.ma_zahlen!, t4a.nmg_wasser!, t4a.mi_algorithmen!],
			topicOverrides: {},
			impulses: [],
		},
	];

	// 4. PlanTrees for 4th grade demo chats
	const treeAddSub: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "Stellengerecht untereinander schreiben", summary: "Einer unter Einer, Zehner unter Zehner" },
			{ id: "n2", title: "Borgen & Übertrag beim Subtrahieren", summary: "Entbündeln statt grösser minus kleiner" },
			{ id: "n3", title: "Über Nullen hinweg rechnen", summary: "Aufgaben wie 4'005 − 1'678 sicher lösen" },
			{ id: "n4", title: "Überschlag & Plus-Gegenprobe", summary: "Resultat selbst kontrollieren" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
			{ from: "n3", to: "n4" },
		],
	};

	const treeZahlen: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "Stellenwerttafel bis 1'000'000", summary: "HT, ZT, T, H, Z, E sicher lesen" },
			{ id: "n2", title: "Zahlen am Zahlenstrahl vergleichen", summary: "Nachbartausender finden" },
			{ id: "n3", title: "Auf Tausender runden", summary: "Hunderterstelle korrekt prüfen" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
		],
	};

	const treeWasser: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "Verdunstung durch Sonnenwärme", summary: "Flüssiges Wasser wird unsichtbarer Dampf" },
			{ id: "n2", title: "Kondensation & Wolkenbildung", summary: "Winzige Tröpfchen in kalter Höhenluft" },
			{ id: "n3", title: "Regen, Schnee & Grundwasser", summary: "Rückweg über Boden und Bäche zum See" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
		],
	};

	const treeStrom: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "Geschlossener Stromkreis", summary: "Beide Pole und beide Lämpchen-Kontakte verbinden" },
			{ id: "n2", title: "Leiter und Nichtleiter", summary: "Metalle vs. Kunststoff unterscheiden" },
			{ id: "n3", title: "Schalter & Sicherheit", summary: "Kreis unterbrechen und Gefahren kennen" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
		],
	};

	const treeSachtext: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "W-Fragen am Text klären", summary: "Wer, was, wo, warum im Text finden" },
			{ id: "n2", title: "Schlüsselwörter auswählen", summary: "Nur 2–4 tragende Wörter je Absatz" },
			{ id: "n3", title: "Eigene Zusammenfassung", summary: "Hauptidee in eigenen Sätzen erklären" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
		],
	};

	const treeSchweiz: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "Himmelsrichtungen & Legende", summary: "Kartenfarben und Richtungen deuten" },
			{ id: "n2", title: "Jura, Mittelland & Alpen", summary: "Die drei Grosslandschaften unterscheiden" },
			{ id: "n3", title: "Flüsse & Kantone", summary: "Warum Rhein und Aare nach Norden fliessen" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
		],
	};

	const treeWald: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "Stockwerke des Waldes", summary: "Vom Waldboden bis zur Baumkrone" },
			{ id: "n2", title: "Nahrungskette & Gleichgewicht", summary: "Pflanzen, Tiere und Bodenlebewesen" },
			{ id: "n3", title: "Schutzwald & Sauerstoff", summary: "Warum der Wald für uns wichtig ist" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
		],
	};

	const treeWortarten: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "Nomen & Artikelprobe", summary: "Konkrete und abstrakte Nomen grossschreiben" },
			{ id: "n2", title: "Verben & Grundform", summary: "Tuwörter über die Personalform erkennen" },
			{ id: "n3", title: "Adjektive & Steigerung", summary: "Wiewörter gezielt einsetzen" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
		],
	};

	const treeAlgo: PlanTree = {
		version: 1,
		nodes: [
			{ id: "n1", title: "Eindeutige Schrittfolgen", summary: "Roboter-Anweisungen präzise formulieren" },
			{ id: "n2", title: "Schleifen (Wiederholungen)", summary: "Gleiche Schritte geschickt bündeln" },
			{ id: "n3", title: "Wenn-dann-Regeln", summary: "Entscheidungen im Ablauf einbauen" },
		],
		edges: [
			{ from: "n1", to: "n2" },
			{ from: "n2", to: "n3" },
		],
	};

	// 5. Authentic 4th-grade ChatRecords
	// 5a. Mia — Schriftliche Addition & Subtraktion (STRUGGLING: Borgen misconception, repeated errors, low confidence, stagnation)
	const chatMiaMathe: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_mia_mathe",
		title: "Mia · Schriftliche Subtraktion",
		kind: "teach",
		tree: treeAddSub,
		createdAt: hoursAgoIso(3),
		updatedAt: new Date(minsAgo(18)).toISOString(),
		messages: [
			userMsg("msg_mia_m0", "Ich möchte schriftliches Subtrahieren mit Borgen üben.", minsAgo(48)),
			...quizStepMessages({
				prefix: "mia_m1",
				nodeId: "n1",
				introText: "Super! Zuerst schauen wir, wie wir 4'325 − 1'214 untereinanderschreiben.",
				question: "Welche Ziffer steht bei 4'325 − 1'214 direkt unter der 5?",
				options: [
					{ label: "Die 4 (Einer unter Einer)", value: "4" },
					{ label: "Die 1 (Tausender unter Einer)", value: "1" },
					{ label: "Die 2 (Hunderter unter Einer)", value: "2" },
				],
				correctValue: "4",
				selectedValue: "4",
				explanation: "Genau! Wir schreiben immer rechtsbündig: Einer unter Einer.",
				confidence: 4,
				askTs: minsAgo(46),
				answerTs: minsAgo(44),
			}),
			...quizStepMessages({
				prefix: "mia_m2",
				nodeId: "n2",
				introText: "Jetzt kommt eine Aufgabe mit Borgen: 642 − 217.",
				question: "Bei den Einern steht oben 2 und unten 7. Was ist der richtige Schritt?",
				options: [
					{ label: "Ich rechne einfach 7 − 2 = 5", value: "swap" },
					{ label: "Ich borge 1 Zehner (= 10 Einer) und rechne 12 − 7 = 5", value: "borrow" },
					{ label: "Ich schreibe eine 0 hin", value: "zero" },
				],
				correctValue: "borrow",
				selectedValue: "swap",
				explanation: "Wenn oben weniger Einer sind als unten, tauschen wir 1 Zehner in 10 Einer ein: 12 − 7 = 5.",
				confidence: 2,
				thinking: "Ich dachte, man zieht immer die kleinere Zahl von der grösseren ab.",
				askTs: minsAgo(40),
				answerTs: minsAgo(36),
			}),
			...quizStepMessages({
				prefix: "mia_m3",
				nodeId: "n2",
				introText: "Stell dir 53 Franken vor und du kaufst etwas für 18 Franken. Probieren wir es mit 53 − 18!",
				question: "Was ergibt 53 − 18?",
				options: [
					{ label: "45", value: "45" },
					{ label: "35", value: "35" },
					{ label: "41", value: "41" },
				],
				correctValue: "35",
				selectedValue: "45",
				explanation: "Du hast 1 Zehner geborgt, also bleiben oben nur noch 4 Zehner: 4 − 1 = 3 → 35.",
				confidence: 1,
				thinking: "Bei den Einern habe ich 13 − 8 = 5 gerechnet, aber bei den Zehnern wieder 5 − 1 = 4.",
				askTs: minsAgo(32),
				answerTs: minsAgo(26),
			}),
			...quizStepMessages({
				prefix: "mia_m4",
				nodeId: "n2",
				introText: "Kein Problem, schauen wir noch einmal ganz langsam auf den geborgten Zehner bei 84 − 29.",
				question: "Wie viele Zehner bleiben von der 8 übrig, nachdem wir 1 Zehner an die Einer geborgt haben?",
				options: [
					{ label: "7 Zehner", value: "7" },
					{ label: "8 Zehner", value: "8" },
					{ label: "9 Zehner", value: "9" },
				],
				correctValue: "7",
				dontKnow: true,
				explanation: "Aus 8 Zehnern werden 7 Zehner, weil wir 1 Zehner als 10 Einer hinübergegeben haben.",
				askTs: minsAgo(23),
				answerTs: minsAgo(19),
			}),
		],
	};

	// 5b. Mia — Wasserkreislauf & Wetter (COMPLETED — Mia shines in NMG!)
	const chatMiaWasser: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_mia_wasser",
		title: "Mia · Wasserkreislauf & Wetter",
		kind: "teach",
		tree: treeWasser,
		createdAt: hoursAgoIso(6),
		updatedAt: hoursAgoIso(4),
		messages: [
			userMsg("msg_mia_w0", "Wohin verschwindet eigentlich das Wasser aus einer Pfütze in der Sonne?", minsAgo(305)),
			...quizStepMessages({
				prefix: "mia_w1",
				nodeId: "n1",
				introText: "Super Frage! Die Sonne erwärmt die Pfütze.",
				question: "Was passiert mit dem Wasser in der warmen Sonne?",
				options: [
					{ label: "Es verdunstet zu unsichtbarem Wasserdampf in der Luft", value: "evap" },
					{ label: "Es löst sich für immer in Nichts auf", value: "gone" },
				],
				correctValue: "evap",
				selectedValue: "evap",
				explanation: "Genau! Wasser geht nie verloren — es wird zu unsichtbarem Wasserdampf.",
				confidence: 5,
				askTs: minsAgo(302),
				answerTs: minsAgo(299),
			}),
			...quizStepMessages({
				prefix: "mia_w2",
				nodeId: "n2",
				introText: "Jetzt steigt der Wasserdampf hoch hinauf in die kühle Luft.",
				question: "Woraus bestehen sichtbare Wolken am Himmel?",
				options: [
					{ label: "Aus Millionen winziger Wassertröpfchen oder Eiskristalle", value: "droplets" },
					{ label: "Aus weisser Watte", value: "cotton" },
				],
				correctValue: "droplets",
				selectedValue: "droplets",
				explanation: "Richtig! Durch Kondensation entstehen unzählige winzige Tröpfchen.",
				confidence: 5,
				askTs: minsAgo(296),
				answerTs: minsAgo(293),
			}),
			...quizStepMessages({
				prefix: "mia_w3",
				nodeId: "n3",
				introText: "Schliesslich fällt Regen auf die Berge und Wiesen.",
				question: "Wie wird aus Regenwasser sauberes Grundwasser?",
				options: [
					{ label: "Es versickert langsam durch Erde, Sand und Kies wie durch einen Filter", value: "filter" },
					{ label: "Es springt direkt wieder in die Wolke", value: "jump" },
				],
				correctValue: "filter",
				selectedValue: "filter",
				explanation: "Perfekt erklärt! Erde und Kies reinigen das Wasser auf dem Weg ins Grundwasser.",
				confidence: 5,
				askTs: minsAgo(291),
				answerTs: minsAgo(289),
			}),
			assistantTextMsg("msg_mia_w_end", "Grossartig, Mia! Du kennst alle Stationen des Wasserkreislaufs.", minsAgo(288)),
		],
	};

	// 5c. Lukas — Zahlenraum bis 1'000'000 (STRUGGLING: high clarification friction + slow progress)
	const lukasSideChats: SideChatThread[] = [
		{
			id: "side_luk_1",
			anchor: { messageId: "msg_luk_z2_a", partId: "msg_luk_z2_a-t0", blockIndex: 0, blockText: "Auf Tausender runden" },
			open: false,
			createdAt: new Date(minsAgo(52)).toISOString(),
			messages: [
				{ id: "sm_l1", role: "user", text: "Welche Ziffer muss ich anschauen, wenn ich auf Tausender runde?", at: new Date(minsAgo(52)).toISOString() },
				{ id: "sm_l2", role: "assistant", text: "Immer die Stelle rechts daneben: beim Runden auf Tausender schaust du die Hunderter an.", at: new Date(minsAgo(51)).toISOString() },
			],
		},
		{
			id: "side_luk_2",
			anchor: { messageId: "msg_luk_z2_a", partId: "msg_luk_z2_a-t0", blockIndex: 0, blockText: "Nachbartausender" },
			open: false,
			createdAt: new Date(minsAgo(44)).toISOString(),
			messages: [
				{ id: "sm_l3", role: "user", text: "Was wenn in der Zahl eine 0 bei den Tausendern steht, wie 40'620?", at: new Date(minsAgo(44)).toISOString() },
				{ id: "sm_l4", role: "assistant", text: "Dann liegt 40'620 zwischen 40'000 und 41'000 — wegen der 6 bei den Hundertern rundest du auf 41'000.", at: new Date(minsAgo(43)).toISOString() },
			],
		},
		{
			id: "side_luk_3",
			anchor: { messageId: "msg_luk_z3_a", partId: "msg_luk_z3_a-t0", blockIndex: 0, blockText: "Rundungsregel bei 5" },
			open: false,
			createdAt: new Date(minsAgo(35)).toISOString(),
			messages: [
				{ id: "sm_l5", role: "user", text: "Runde ich bei einer 5 wirklich immer auf?", at: new Date(minsAgo(35)).toISOString() },
				{ id: "sm_l6", role: "assistant", text: "Ja! Ab 5 (5, 6, 7, 8, 9) runden wir auf, bei 0 bis 4 runden wir ab.", at: new Date(minsAgo(34)).toISOString() },
			],
		},
		{
			id: "side_luk_4",
			anchor: { messageId: "msg_luk_z3_a", partId: "msg_luk_z3_a-t0", blockIndex: 0, blockText: "Zahlen mit Nullen" },
			open: false,
			createdAt: new Date(minsAgo(27)).toISOString(),
			messages: [
				{ id: "sm_l7", role: "user", text: "Warum darf ich die Null in 40'502 nicht weglassen?", at: new Date(minsAgo(27)).toISOString() },
				{ id: "sm_l8", role: "assistant", text: "Die Null hält die Stelle frei! Ohne sie würde aus 40'502 eine viel kleinere Zahl.", at: new Date(minsAgo(26)).toISOString() },
			],
		},
	];

	const chatLukasZahlen: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_lukas_zahlen",
		title: "Lukas · Zahlenraum bis 1'000'000",
		kind: "teach",
		tree: treeZahlen,
		sideChats: lukasSideChats,
		createdAt: hoursAgoIso(2),
		updatedAt: new Date(minsAgo(20)).toISOString(),
		messages: [
			userMsg("msg_luk_z0", "Wie funktionieren grosse Zahlen bis zu einer Million?", minsAgo(70)),
			...quizStepMessages({
				prefix: "luk_z1",
				nodeId: "n1",
				introText: "Schauen wir uns die Zahl 340'520 in der Stellenwerttafel an.",
				question: "Welchen Wert hat die Ziffer 4 in 340'520?",
				options: [
					{ label: "40'000 (4 Zehntausender)", value: "40000" },
					{ label: "4'000 (4 Tausender)", value: "4000" },
					{ label: "400 (4 Hunderter)", value: "400" },
				],
				correctValue: "40000",
				selectedValue: "40000",
				explanation: "Super! Die 4 steht an der Zehntausender-Stelle (ZT).",
				confidence: 3,
				askTs: minsAgo(66),
				answerTs: minsAgo(58),
			}),
			...quizStepMessages({
				prefix: "luk_z2",
				nodeId: "n2",
				introText: "Nun schauen wir, wo 38'490 auf dem Zahlenstrahl liegt.",
				question: "Welcher Tausender liegt näher bei 38'490?",
				options: [
					{ label: "38'000", value: "38000" },
					{ label: "39'000", value: "39000" },
				],
				correctValue: "38000",
				selectedValue: "39000",
				explanation: "Bei den Hundertern steht eine 4 (490 < 500), darum ist 38'000 näher!",
				confidence: 2,
				thinking: "Wegen der 9 bei den Zehnern dachte ich, man muss aufrunden.",
				askTs: minsAgo(50),
				answerTs: minsAgo(38),
			}),
			...quizStepMessages({
				prefix: "luk_z3",
				nodeId: "n2",
				introText: "Versuchen wir noch eine: 64'480 auf Tausender gerundet.",
				question: "Auf welche Stelle schaust du beim Runden von 64'480 auf Tausender?",
				options: [
					{ label: "Auf die Hunderterstelle (die 4) → 64'000", value: "64000" },
					{ label: "Auf die Zehnerstelle (die 8) → 65'000", value: "65000" },
				],
				correctValue: "64000",
				selectedValue: "65000",
				explanation: "Die 8 steht nur bei den Zehnern; für Tausender zählt allein die Hunderterstelle (4 → abrunden).",
				confidence: 2,
				askTs: minsAgo(30),
				answerTs: minsAgo(22),
			}),
		],
	};

	// 5d. Lukas — Strom & einfache Stromkreise (IN PROGRESS — strong enthusiasm)
	const chatLukasStrom: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_lukas_strom",
		title: "Lukas · Strom & Stromkreise",
		kind: "teach",
		tree: treeStrom,
		createdAt: hoursAgoIso(5),
		updatedAt: hoursAgoIso(3),
		messages: [
			userMsg("msg_luk_s0", "Warum leuchtet ein Lämpchen nicht mit nur einem Kabel?", minsAgo(260)),
			...quizStepMessages({
				prefix: "luk_s1",
				nodeId: "n1",
				introText: "Spannende Forscherfrage! Strom braucht immer einen geschlossenen Weg.",
				question: "Was braucht eine Batterie, damit das Lämpchen leuchtet?",
				options: [
					{ label: "Einen geschlossenen Kreis vom Pluspol über beide Lämpchen-Kontakte zum Minuspol", value: "closed" },
					{ label: "Nur ein einziges Kabel vom Pluspol zum Lämpchen", value: "one" },
				],
				correctValue: "closed",
				selectedValue: "closed",
				explanation: "Genau! Nur in einem geschlossenen Stromkreis kann Strom fliessen.",
				confidence: 5,
				askTs: minsAgo(255),
				answerTs: minsAgo(250),
			}),
			...quizStepMessages({
				prefix: "luk_s2",
				nodeId: "n2",
				introText: "Jetzt testen wir verschiedene Materialien aus dem Schulzimmer.",
				question: "Welche zwei Dinge leiten elektrischen Strom gut?",
				options: [
					{ label: "Kupferdraht und Büroklammer aus Metall", value: "metal" },
					{ label: "Holzlineal und Radiergummi", value: "wood" },
				],
				correctValue: "metal",
				selectedValue: "metal",
				explanation: "Richtig! Metalle sind Leiter, Holz und Kunststoff sind Nichtleiter (Isolatoren).",
				confidence: 5,
				askTs: minsAgo(240),
				answerTs: minsAgo(234),
			}),
		],
	};

	// 5e. Amina — Zahlenraum, Schriftliche Add/Sub, Sachtexte, Schweiz (COMPLETED across subjects!)
	const chatAminaZahlen: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_amina_zahlen",
		title: "Amina · Zahlenraum bis 1'000'000",
		kind: "teach",
		tree: treeZahlen,
		createdAt: daysAgoIso(3),
		updatedAt: daysAgoIso(2),
		messages: [
			userMsg("msg_ami_z0", "Ich möchte grosse Zahlen bis zur Million sicher ordnen und runden.", minsAgo(3600)),
			...quizStepMessages({
				prefix: "ami_z1",
				nodeId: "n1",
				introText: "Starten wir mit der Stellenwerttafel!",
				question: "Wie schreibt man «dreihundertfünftausendundvierzig» in Ziffern?",
				options: [
					{ label: "305'040", value: "305040" },
					{ label: "350'400", value: "350400" },
				],
				correctValue: "305040",
				selectedValue: "305040",
				explanation: "Perfekt! Jede Null hält ihre Stelle sauber frei.",
				confidence: 5,
				askTs: minsAgo(3595),
				answerTs: minsAgo(3590),
			}),
			...quizStepMessages({
				prefix: "ami_z2",
				nodeId: "n2",
				introText: "Weiter zum Zahlenstrahl.",
				question: "Welche Zahl liegt genau in der Mitte zwischen 400'000 und 500'000?",
				options: [
					{ label: "450'000", value: "450000" },
					{ label: "405'000", value: "405000" },
				],
				correctValue: "450000",
				selectedValue: "450000",
				explanation: "Genau richtig!",
				confidence: 5,
				askTs: minsAgo(3585),
				answerTs: minsAgo(3580),
			}),
			...quizStepMessages({
				prefix: "ami_z3",
				nodeId: "n3",
				introText: "Zum Abschluss das Runden.",
				question: "Was ergibt 748'620 gerundet auf Tausender?",
				options: [
					{ label: "749'000", value: "749000" },
					{ label: "748'000", value: "748000" },
				],
				correctValue: "749000",
				selectedValue: "749000",
				explanation: "Top! Wegen der 6 bei den Hundertern rundest du auf.",
				confidence: 5,
				askTs: minsAgo(3575),
				answerTs: minsAgo(3570),
			}),
		],
	};

	const chatAminaAddSub: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_amina_addsub",
		title: "Amina · Schriftliche Add. & Sub.",
		kind: "teach",
		tree: treeAddSub,
		createdAt: daysAgoIso(2),
		updatedAt: daysAgoIso(1),
		messages: [
			userMsg("msg_ami_a0", "Ich übe schriftliches Subtrahieren über Nullen hinweg.", minsAgo(1800)),
			...quizStepMessages({
				prefix: "ami_a1",
				nodeId: "n1",
				introText: "Kurzer Startcheck zur Stellenausrichtung.",
				question: "Was ergibt 3'485 + 2'736?",
				options: [
					{ label: "6'221", value: "6221" },
					{ label: "5'121", value: "5121" },
				],
				correctValue: "6221",
				selectedValue: "6221",
				explanation: "Alle Überträge stimmen!",
				confidence: 5,
				askTs: minsAgo(1795),
				answerTs: minsAgo(1790),
			}),
			...quizStepMessages({
				prefix: "ami_a2",
				nodeId: "n2",
				introText: "Jetzt mit Borgen.",
				question: "Was ergibt 742 − 368?",
				options: [
					{ label: "374", value: "374" },
					{ label: "426", value: "426" },
				],
				correctValue: "374",
				selectedValue: "374",
				explanation: "Sicher geborgt!",
				confidence: 5,
				askTs: minsAgo(1785),
				answerTs: minsAgo(1780),
			}),
			...quizStepMessages({
				prefix: "ami_a3",
				nodeId: "n3",
				introText: "Jetzt über zwei Nullen: 4'005 − 1'678.",
				question: "Was ergibt 4'005 − 1'678?",
				options: [
					{ label: "2'327", value: "2327" },
					{ label: "3'673", value: "3673" },
				],
				correctValue: "2327",
				selectedValue: "2327",
				explanation: "Exzellent gelöst!",
				confidence: 5,
				askTs: minsAgo(1775),
				answerTs: minsAgo(1770),
			}),
			...quizStepMessages({
				prefix: "ami_a4",
				nodeId: "n4",
				introText: "Letzter Schritt: Gegenprobe.",
				question: "Welche Plusrechnung kontrolliert 4'005 − 1'678 = 2'327?",
				options: [
					{ label: "2'327 + 1'678 = 4'005", value: "ok" },
					{ label: "4'005 + 1'678 = 5'683", value: "no" },
				],
				correctValue: "ok",
				selectedValue: "ok",
				explanation: "Richtig! Mit der Gegenprobe bist du immer sicher.",
				confidence: 5,
				askTs: minsAgo(1765),
				answerTs: minsAgo(1760),
			}),
		],
	};

	const chatAminaSachtext: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_amina_sachtext",
		title: "Amina · Sachtexte lesen",
		kind: "teach",
		tree: treeSachtext,
		createdAt: hoursAgoIso(12),
		updatedAt: hoursAgoIso(10),
		messages: [
			userMsg("msg_ami_d0", "Wie erkenne ich die wichtigsten Schlüsselwörter in einem Sachtext über den Steinbock?", minsAgo(700)),
			...quizStepMessages({
				prefix: "ami_d1",
				nodeId: "n1",
				introText: "Lies den Abschnitt über die Hufe des Alpensteinbocks.",
				question: "Welche W-Frage beantwortet der Satz «Steinböcke klettern mit weichen Hufsohlen an steilen Felswänden»?",
				options: [
					{ label: "Wie können Steinböcke an steilen Felsen klettern?", value: "wie" },
					{ label: "Wann gehen sie schlafen?", value: "wann" },
				],
				correctValue: "wie",
				selectedValue: "wie",
				explanation: "Genau richtig!",
				confidence: 5,
				askTs: minsAgo(695),
				answerTs: minsAgo(690),
			}),
			...quizStepMessages({
				prefix: "ami_d2",
				nodeId: "n2",
				introText: "Wähle jetzt die besten Schlüsselwörter.",
				question: "Welche Markierung hilft beim Nacherzählen am meisten?",
				options: [
					{ label: "Nur 3 Schlüsselwörter: «Steinbock», «weiche Hufsohlen», «Felswände»", value: "few" },
					{ label: "Den ganzen Absatz gelb anstreichen", value: "all" },
				],
				correctValue: "few",
				selectedValue: "few",
				explanation: "Stark! Wenige Schlüsselwörter geben dir sofort Überblick.",
				confidence: 5,
				askTs: minsAgo(685),
				answerTs: minsAgo(680),
			}),
			...quizStepMessages({
				prefix: "ami_d3",
				nodeId: "n3",
				introText: "Zum Schluss fassen wir zusammen.",
				question: "Was gehört in eine gute Zusammenfassung?",
				options: [
					{ label: "Die Hauptidee kurz in eigenen Worten", value: "own" },
					{ label: "Jedes einzelne Beispiel wortwörtlich abschreiben", value: "copy" },
				],
				correctValue: "own",
				selectedValue: "own",
				explanation: "Perfekt!",
				confidence: 5,
				askTs: minsAgo(675),
				answerTs: minsAgo(670),
			}),
		],
	};

	const chatAminaSchweiz: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_amina_schweiz",
		title: "Amina · Mein Kanton & die Schweiz",
		kind: "teach",
		tree: treeSchweiz,
		createdAt: hoursAgoIso(6),
		updatedAt: hoursAgoIso(4),
		messages: [
			userMsg("msg_ami_ch0", "Warum fliesst der Rhein auf der Karte eigentlich nach Norden?", minsAgo(360)),
			...quizStepMessages({
				prefix: "ami_ch1",
				nodeId: "n1",
				introText: "Super Beobachtung! Schauen wir zuerst auf die Kartenfarben.",
				question: "Woran erkennst du auf einer Schweizer Schulkarte hohe Gebirge?",
				options: [
					{ label: "An braunen und weissen Höhenfarben", value: "brown" },
					{ label: "An hellgrünen Flächen", value: "green" },
				],
				correctValue: "brown",
				selectedValue: "brown",
				explanation: "Genau! Grün ist tiefes Land, Braun und Weiss sind hohe Berge.",
				confidence: 5,
				askTs: minsAgo(355),
				answerTs: minsAgo(350),
			}),
			...quizStepMessages({
				prefix: "ami_ch2",
				nodeId: "n2",
				introText: "Jetzt zu den drei Grosslandschaften.",
				question: "Welche drei Grosslandschaften prägen die Schweiz?",
				options: [
					{ label: "Jura, Mittelland und Alpen", value: "jma" },
					{ label: "Wüste, Steppe und Küste", value: "wsk" },
				],
				correctValue: "jma",
				selectedValue: "jma",
				explanation: "Richtig! Und die meisten Menschen wohnen im flacheren Mittelland.",
				confidence: 5,
				askTs: minsAgo(345),
				answerTs: minsAgo(340),
			}),
			...quizStepMessages({
				prefix: "ami_ch3",
				nodeId: "n3",
				introText: "Jetzt zurück zu deiner Rhein-Frage!",
				question: "Warum fliesst der Rhein Richtung Norden (auf der Karte «nach oben»)?",
				options: [
					{ label: "Weil Wasser immer bergab fliesst — von den hohen Alpen ins tiefere Tiefland im Norden", value: "downhill" },
					{ label: "Weil Flüsse auf Karten immer nach oben fliessen", value: "up" },
				],
				correctValue: "downhill",
				selectedValue: "downhill",
				explanation: "Perfekt begründet! Norden bedeutet nicht «bergauf».",
				confidence: 5,
				askTs: minsAgo(335),
				answerTs: minsAgo(330),
			}),
		],
	};

	// 5f. Jonas — Lebensraum Wald & Wortarten (IN PROGRESS, steady)
	const chatJonasWald: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_jonas_wald",
		title: "Jonas · Lebensraum Wald",
		kind: "teach",
		tree: treeWald,
		createdAt: hoursAgoIso(7),
		updatedAt: hoursAgoIso(5),
		messages: [
			userMsg("msg_jon_w0", "Welche Tiere leben in den verschiedenen Stockwerken des Waldes?", minsAgo(410)),
			...quizStepMessages({
				prefix: "jon_w1",
				nodeId: "n1",
				introText: "Schauen wir vom Waldboden nach oben bis in die Baumkronen.",
				question: "In welcher Schicht leben Regenwürmer und zersetzen altes Laub?",
				options: [
					{ label: "In der Bodenschicht", value: "soil" },
					{ label: "In der Baumkrone", value: "crown" },
				],
				correctValue: "soil",
				selectedValue: "soil",
				explanation: "Genau! Sie machen aus altem Laub nährstoffreichen Humus.",
				confidence: 4,
				askTs: minsAgo(405),
				answerTs: minsAgo(400),
			}),
			...quizStepMessages({
				prefix: "jon_w2",
				nodeId: "n2",
				introText: "Weiter zur Nahrungskette im Wald.",
				question: "Was passiert, wenn es im Wald plötzlich gar keine Füchse und Eulen mehr gibt?",
				options: [
					{ label: "Mäuse vermehren sich sehr stark und fressen viele junge Baumsprossen", value: "balance" },
					{ label: "Der Wald verändert sich überhaupt nicht", value: "none" },
				],
				correctValue: "balance",
				selectedValue: "balance",
				explanation: "Gut erkannt! Auch Raubtiere halten den Wald im Gleichgewicht.",
				confidence: 4,
				askTs: minsAgo(390),
				answerTs: minsAgo(385),
			}),
		],
	};

	const chatJonasWortarten: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_jonas_wortarten",
		title: "Jonas · Wortarten",
		kind: "teach",
		tree: treeWortarten,
		createdAt: hoursAgoIso(4),
		updatedAt: hoursAgoIso(3),
		messages: [
			userMsg("msg_jon_d0", "Warum ist «die Freude» ein Nomen?", minsAgo(230)),
			...quizStepMessages({
				prefix: "jon_d1",
				nodeId: "n1",
				introText: "Probieren wir die Artikelprobe (der, die, das)!",
				question: "Welches dieser Wörter ist ebenfalls ein Nomen und wird grossgeschrieben?",
				options: [
					{ label: "Mut (der Mut)", value: "mut" },
					{ label: "mutig", value: "mutig" },
				],
				correctValue: "mut",
				selectedValue: "mut",
				explanation: "Genau! Auch Gefühle und Gedanken sind Nomen, wenn ein Artikel davorpasst.",
				confidence: 4,
				askTs: minsAgo(225),
				answerTs: minsAgo(220),
			}),
		],
	};

	// 5g. Klara — Schriftliche Add/Sub (STRUGGLING: dismissed questions + Borgen confusion) + Algorithmen (COMPLETED)
	const chatKlaraMathe: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_klara_mathe",
		title: "Klara · Schriftliche Subtraktion",
		kind: "teach",
		tree: treeAddSub,
		createdAt: hoursAgoIso(2),
		updatedAt: new Date(minsAgo(15)).toISOString(),
		messages: [
			userMsg("msg_kla_m0", "Ich übe Minusrechnen über Nullen.", minsAgo(45)),
			...quizStepMessages({
				prefix: "kla_m1",
				nodeId: "n2",
				introText: "Probieren wir 502 − 148.",
				question: "Woher borgen wir bei 502 − 148 für die Einer, wenn bei den Zehnern eine 0 steht?",
				options: [
					{ label: "Vom Hunderter: aus 50 Zehnern werden 49 Zehner und 12 Einer", value: "borrow100" },
					{ label: "Ich lasse die 0 einfach stehen und rechne 8 − 2", value: "skip0" },
				],
				correctValue: "borrow100",
				selectedValue: "skip0",
				explanation: "Wenn bei den Zehnern 0 steht, borgen wir beim Hunderter — aus der 0 wird dann eine 9.",
				confidence: 2,
				askTs: minsAgo(42),
				answerTs: minsAgo(38),
			}),
			...quizStepMessages({
				prefix: "kla_m2",
				nodeId: "n3",
				introText: "Versuchen wir es noch einmal mit 400 − 125.",
				question: "Was ergibt 400 − 125?",
				options: [
					{ label: "275", value: "275" },
					{ label: "325", value: "325" },
				],
				correctValue: "275",
				dismissed: true,
				explanation: "Mit 400 − 100 = 300 und 300 − 25 = 275 klappt es super.",
				askTs: minsAgo(32),
				answerTs: minsAgo(28),
			}),
			...quizStepMessages({
				prefix: "kla_m3",
				nodeId: "n3",
				introText: "Kein Stress! Schauen wir auf 300 − 150 als leichte Brücke.",
				question: "Was ergibt 300 − 150?",
				options: [
					{ label: "150", value: "150" },
					{ label: "250", value: "250" },
				],
				correctValue: "150",
				dismissed: true,
				explanation: "Die Hälfte von 300 ist 150.",
				askTs: minsAgo(22),
				answerTs: minsAgo(16),
			}),
		],
	};

	const chatKlaraAlgo: ChatRecord = {
		version: CURRENT_CHAT_VERSION,
		id: "chat_demo_klara_algo",
		title: "Klara · Algorithmen im Alltag",
		kind: "teach",
		tree: treeAlgo,
		createdAt: daysAgoIso(1),
		updatedAt: hoursAgoIso(8),
		messages: [
			userMsg("msg_kla_i0", "Wie erkläre ich einem Roboter genau, wie man ein Quadrat läuft?", minsAgo(506)),
			...quizStepMessages({
				prefix: "kla_i1",
				nodeId: "n1",
				introText: "Ein Roboter macht alles ganz wörtlich.",
				question: "Warum reicht der Befehl «Lauf ein Quadrat» für einen Roboter nicht?",
				options: [
					{ label: "Er braucht genaue Einzelschritte wie «3 Schritte vorwärts, rechts drehen»", value: "steps" },
					{ label: "Roboter kennen keine Formen", value: "none" },
				],
				correctValue: "steps",
				selectedValue: "steps",
				explanation: "Genau! Ein Algorithmus ist eine eindeutige Schrittfolge.",
				confidence: 5,
				askTs: minsAgo(503),
				answerTs: minsAgo(500),
			}),
			...quizStepMessages({
				prefix: "kla_i2",
				nodeId: "n2",
				introText: "Jetzt verkürzen wir die Anleitung elegant!",
				question: "Wie schreibt man das Quadrat mit einer Schleife?",
				options: [
					{ label: "Wiederhole 4-mal: (3 Schritte vorwärts, 90° rechts drehen)", value: "loop" },
					{ label: "Wiederhole 4-mal: 3 Schritte vorwärts", value: "line" },
				],
				correctValue: "loop",
				selectedValue: "loop",
				explanation: "Klasse! Die Schleife spart Schreibarbeit und bleibt völlig klar.",
				confidence: 5,
				askTs: minsAgo(498),
				answerTs: minsAgo(495),
			}),
			...quizStepMessages({
				prefix: "kla_i3",
				nodeId: "n3",
				introText: "Zum Schluss eine Wenn-dann-Regel.",
				question: "Wann zieht der Roboter bei «Wenn es regnet, dann nimm den Schirm» den Schirm mit?",
				options: [
					{ label: "Nur wenn die Bedingung «es regnet» wahr ist", value: "cond" },
					{ label: "Immer, auch bei Sonnenschein", value: "always" },
				],
				correctValue: "cond",
				selectedValue: "cond",
				explanation: "Perfekt gelöst, Klara!",
				confidence: 5,
				askTs: minsAgo(493),
				answerTs: minsAgo(490),
			}),
		],
	};

	const demoChats: ChatRecord[] = [
		chatMiaMathe,
		chatMiaWasser,
		chatLukasZahlen,
		chatLukasStrom,
		chatAminaZahlen,
		chatAminaAddSub,
		chatAminaSachtext,
		chatAminaSchweiz,
		chatJonasWald,
		chatJonasWortarten,
		chatKlaraMathe,
		chatKlaraAlgo,
	];

	// 6. Session links (12 links for Klasse 4b; 0 for fresh-start Klasse 4a)
	const sessionLinks: Record<string, SessionSchoolLink> = {
		chat_demo_mia_mathe: {
			chatId: "chat_demo_mia_mathe",
			studentId: "stu_mia",
			topicId: t4b.ma_addsub!,
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatMiaMathe.createdAt,
		},
		chat_demo_mia_wasser: {
			chatId: "chat_demo_mia_wasser",
			studentId: "stu_mia",
			topicId: t4b.nmg_wasser!,
			subjectId: "subj_nmg",
			mode: "teach",
			startedAt: chatMiaWasser.createdAt,
		},
		chat_demo_lukas_zahlen: {
			chatId: "chat_demo_lukas_zahlen",
			studentId: "stu_lukas",
			topicId: t4b.ma_zahlen!,
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatLukasZahlen.createdAt,
		},
		chat_demo_lukas_strom: {
			chatId: "chat_demo_lukas_strom",
			studentId: "stu_lukas",
			topicId: t4b.nmg_strom!,
			subjectId: "subj_nmg",
			mode: "teach",
			startedAt: chatLukasStrom.createdAt,
		},
		chat_demo_amina_zahlen: {
			chatId: "chat_demo_amina_zahlen",
			studentId: "stu_amina",
			topicId: t4b.ma_zahlen!,
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatAminaZahlen.createdAt,
		},
		chat_demo_amina_addsub: {
			chatId: "chat_demo_amina_addsub",
			studentId: "stu_amina",
			topicId: t4b.ma_addsub!,
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatAminaAddSub.createdAt,
		},
		chat_demo_amina_sachtext: {
			chatId: "chat_demo_amina_sachtext",
			studentId: "stu_amina",
			topicId: t4b.de_sachtext!,
			subjectId: "subj_deutsch",
			mode: "teach",
			startedAt: chatAminaSachtext.createdAt,
		},
		chat_demo_amina_schweiz: {
			chatId: "chat_demo_amina_schweiz",
			studentId: "stu_amina",
			topicId: t4b.nmg_schweiz!,
			subjectId: "subj_nmg",
			mode: "teach",
			startedAt: chatAminaSchweiz.createdAt,
		},
		chat_demo_jonas_wald: {
			chatId: "chat_demo_jonas_wald",
			studentId: "stu_jonas",
			topicId: t4b.nmg_wald!,
			subjectId: "subj_nmg",
			mode: "teach",
			startedAt: chatJonasWald.createdAt,
		},
		chat_demo_jonas_wortarten: {
			chatId: "chat_demo_jonas_wortarten",
			studentId: "stu_jonas",
			topicId: t4b.de_wortarten!,
			subjectId: "subj_deutsch",
			mode: "teach",
			startedAt: chatJonasWortarten.createdAt,
		},
		chat_demo_klara_mathe: {
			chatId: "chat_demo_klara_mathe",
			studentId: "stu_klara",
			topicId: t4b.ma_addsub!,
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatKlaraMathe.createdAt,
		},
		chat_demo_klara_algo: {
			chatId: "chat_demo_klara_algo",
			studentId: "stu_klara",
			topicId: t4b.mi_algorithmen!,
			subjectId: "subj_mi",
			mode: "teach",
			startedAt: chatKlaraAlgo.createdAt,
		},
	};

	// 7. Evidence-backed Alerts derived via analyzeSessionStruggle
	const alerts: TeacherAlert[] = [];
	const chatsById = Object.fromEntries(demoChats.map((c) => [c.id, c]));
	for (const link of Object.values(sessionLinks)) {
		const chat = chatsById[link.chatId];
		const student = students.find((s) => s.id === link.studentId);
		const topic = topics.find((t) => t.id === link.topicId);
		if (!chat || !student || !topic) continue;
		const analysis = analyzeSessionStruggle({
			record: chat,
			student,
			topic,
			config: DEFAULT_ALERT_HOOK_CONFIG,
		});
		if (analysis) {
			alerts.push({
				id: `alert_demo_${link.studentId}_${link.topicId}`,
				studentId: student.id,
				topicId: topic.id,
				subjectId: topic.subjectId,
				chatId: chat.id,
				severity: analysis.severity,
				status: "open",
				riskScore: analysis.riskScore,
				signals: analysis.signals,
				...(analysis.stuckNodeId ? { stuckNodeId: analysis.stuckNodeId } : {}),
				...(analysis.stuckNodeTitle ? { stuckNodeTitle: analysis.stuckNodeTitle } : {}),
				summary: analysis.summary,
				rootCauseAnalysis: analysis.rootCauseAnalysis,
				evidence: analysis.evidence,
				recommendations: analysis.recommendations,
				createdAt: chat.updatedAt,
				updatedAt: chat.updatedAt,
			});
		}
	}

	// 8. Per-student Knowledge Graph nodes & chains (distinct per student!)
	//    Each node's provenance points strictly to the student's own session(s),
	//    so filtering by studentId produces each learner's genuine personal graph.
	const demoGraphNodes: GraphNode[] = [
		// ── Mia's personal graph (6 nodes across Mathe & NMG Wasserkreislauf) ──
		{
			id: "n_demo_mia_1",
			name: "Stellengerecht untereinander",
			statement: "Beim schriftlichen Rechnen stehen Einer unter Einern, Zehner unter Zehnern und Hunderter unter Hundertern.",
			aliases: ["Rechtsbündig schreiben"],
			createdAt: hoursAgoIso(3),
			provenance: [{ chatId: "chat_demo_mia_mathe", messageId: "msg_mia_m1_a" }],
		},
		{
			id: "n_demo_mia_2",
			name: "Zehner borgen (Entbündeln)",
			statement: "Reicht die obere Ziffer beim Subtrahieren nicht aus, wird 1 Zehner in 10 Einer umgetauscht.",
			aliases: ["Borgen beim Subtrahieren"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_mia_mathe", messageId: "msg_mia_m2_a" }],
		},
		{
			id: "n_demo_mia_3",
			name: "Verdunstung durch Sonnenwärme",
			statement: "Sonnenwärme erwärmt Wasser aus Seen und Pfützen, sodass es als unsichtbarer Wasserdampf aufsteigt.",
			aliases: ["Verdunsten"],
			createdAt: hoursAgoIso(5),
			provenance: [{ chatId: "chat_demo_mia_wasser", messageId: "msg_mia_w1_a" }],
		},
		{
			id: "n_demo_mia_4",
			name: "Kondensation & Wolkenbildung",
			statement: "In der kühlen Höhenluft kühlt Wasserdampf ab und bildet Millionen winziger, sichtbarer Wassertröpfchen.",
			aliases: ["Wolken aus Tröpfchen"],
			createdAt: hoursAgoIso(5),
			provenance: [{ chatId: "chat_demo_mia_wasser", messageId: "msg_mia_w2_a" }],
		},
		{
			id: "n_demo_mia_5",
			name: "Niederschlag (Regen & Schnee)",
			statement: "Werden die Wassertröpfchen in einer Wolke zu schwer, fallen sie als Regen oder bei Kälte als Schnee auf die Erde.",
			aliases: ["Regen und Schnee"],
			createdAt: hoursAgoIso(5),
			provenance: [{ chatId: "chat_demo_mia_wasser", messageId: "msg_mia_w3_a" }],
		},
		{
			id: "n_demo_mia_6",
			name: "Grundwasser & Bodenfilter",
			statement: "Regenwasser versickert durch Erde, Sand und Kies, wird dabei natürlich gereinigt und fliesst zurück in Bäche und Seen.",
			aliases: ["Versickerung"],
			createdAt: hoursAgoIso(4),
			provenance: [{ chatId: "chat_demo_mia_wasser", messageId: "msg_mia_w_end" }],
		},

		// ── Lukas's personal graph (6 nodes across Mathe Zahlenraum & NMG Strom) ──
		{
			id: "n_demo_luk_1",
			name: "Stellenwerttafel bis 1'000'000",
			statement: "Jede Stelle (E, Z, H, T, ZT, HT) verzehnfacht den Wert einer Ziffer von rechts nach links.",
			aliases: ["Zehntausender & Hunderttausender"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_lukas_zahlen", messageId: "msg_luk_z1_a" }],
		},
		{
			id: "n_demo_luk_2",
			name: "Null als Platzhalter",
			statement: "Eine Null im Inneren einer Zahl wie 40'502 hält eine unbesetzte Stelle frei und darf nicht weggelassen werden.",
			aliases: ["Platzhalter-Null"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_lukas_zahlen", messageId: "msg_luk_z2_a" }],
		},
		{
			id: "n_demo_luk_3",
			name: "Prüfstelle beim Runden",
			statement: "Beim Runden auf Tausender entscheidet allein die Hunderterstelle (0–4 abrunden, 5–9 aufrunden).",
			aliases: ["Rundungsregel Tausender"],
			createdAt: hoursAgoIso(1),
			provenance: [{ chatId: "chat_demo_lukas_zahlen", messageId: "msg_luk_z3_a" }],
		},
		{
			id: "n_demo_luk_4",
			name: "Geschlossener Stromkreis",
			statement: "Ein Lämpchen leuchtet nur, wenn ein geschlossener Weg vom Pluspol über beide Lämpchen-Kontakte zum Minuspol besteht.",
			aliases: ["Stromkreis"],
			createdAt: hoursAgoIso(4),
			provenance: [{ chatId: "chat_demo_lukas_strom", messageId: "msg_luk_s1_a" }],
		},
		{
			id: "n_demo_luk_5",
			name: "Elektrische Leiter (Metalle)",
			statement: "Metalle wie Kupfer, Eisen und Aluminium lassen elektrischen Strom gut durch.",
			aliases: ["Leiter"],
			createdAt: hoursAgoIso(4),
			provenance: [{ chatId: "chat_demo_lukas_strom", messageId: "msg_luk_s2_a" }],
		},
		{
			id: "n_demo_luk_6",
			name: "Nichtleiter (Isolatoren)",
			statement: "Kunststoff, Holz und Gummi leiten keinen Strom und schützen uns als Kabelummantelung.",
			aliases: ["Isolatoren"],
			createdAt: hoursAgoIso(3),
			provenance: [{ chatId: "chat_demo_lukas_strom", messageId: "msg_luk_s2_a" }],
		},

		// ── Amina's personal graph (8 nodes across MA, DE, NMG Schweiz) ──
		{
			id: "n_demo_ami_1",
			name: "Millionenraum & Stellenwert",
			statement: "Sechsstellige Zahlen bis 1'000'000 lassen sich mit Tausender-Apostroph klar lesen und am Zahlenstrahl ordnen.",
			aliases: ["Zahlen bis 1 Million"],
			createdAt: daysAgoIso(2),
			provenance: [{ chatId: "chat_demo_amina_zahlen", messageId: "msg_ami_z1_a" }],
		},
		{
			id: "n_demo_ami_2",
			name: "Subtrahieren über Nullen",
			statement: "Beim Borgen über Nullen wie in 4'005 − 1'678 wird vom nächstgrösseren Stellenwert entbündelt.",
			aliases: ["Entbündeln über Null"],
			createdAt: daysAgoIso(1),
			provenance: [{ chatId: "chat_demo_amina_addsub", messageId: "msg_ami_a3_a" }],
		},
		{
			id: "n_demo_ami_3",
			name: "Plus-Gegenprobe",
			statement: "Jede schriftliche Subtraktion lässt sich durch Addition von Ergebnis und abgezogener Zahl überprüfen.",
			aliases: ["Umkehraufgabe"],
			createdAt: daysAgoIso(1),
			provenance: [{ chatId: "chat_demo_amina_addsub", messageId: "msg_ami_a4_a" }],
		},
		{
			id: "n_demo_ami_4",
			name: "W-Fragen & Schlüsselwörter",
			statement: "Pro Absatz genügen 2 bis 4 Schlüsselwörter, um die wichtigsten Antworten aus einem Sachtext festzuhalten.",
			aliases: ["Text erschliessen"],
			createdAt: hoursAgoIso(11),
			provenance: [{ chatId: "chat_demo_amina_sachtext", messageId: "msg_ami_d2_a" }],
		},
		{
			id: "n_demo_ami_5",
			name: "Eigene Zusammenfassung",
			statement: "Eine gute Zusammenfassung gibt die Hauptaussage kurz in eigenen Worten wieder, ohne abzuschreiben.",
			aliases: ["Sachtext zusammenfassen"],
			createdAt: hoursAgoIso(10),
			provenance: [{ chatId: "chat_demo_amina_sachtext", messageId: "msg_ami_d3_a" }],
		},
		{
			id: "n_demo_ami_6",
			name: "Kartenfarben & Höhenstufen",
			statement: "Auf Schulkarten zeigen grüne Farben tiefes Land, während Braun und Weiss hohe Gebirge markieren.",
			aliases: ["Kartenlegende"],
			createdAt: hoursAgoIso(5),
			provenance: [{ chatId: "chat_demo_amina_schweiz", messageId: "msg_ami_ch1_a" }],
		},
		{
			id: "n_demo_ami_7",
			name: "Jura, Mittelland & Alpen",
			statement: "Die Schweiz gliedert sich in drei Grosslandschaften; im flacheren Mittelland wohnen die meisten Menschen.",
			aliases: ["Grosslandschaften der Schweiz"],
			createdAt: hoursAgoIso(5),
			provenance: [{ chatId: "chat_demo_amina_schweiz", messageId: "msg_ami_ch2_a" }],
		},
		{
			id: "n_demo_ami_8",
			name: "Fliessrichtung nach Gefälle",
			statement: "Flüsse wie Rhein und Aare fliessen von den hohen Alpen talwärts ins tiefere Tiefland nach Norden — Norden bedeutet nicht bergauf.",
			aliases: ["Rhein fliesst nach Norden"],
			createdAt: hoursAgoIso(4),
			provenance: [{ chatId: "chat_demo_amina_schweiz", messageId: "msg_ami_ch3_a" }],
		},

		// ── Jonas's personal graph (4 nodes across NMG Wald & DE Wortarten) ──
		{
			id: "n_demo_jon_1",
			name: "Stockwerke des Waldes",
			statement: "Der Wald gliedert sich von unten nach oben in Boden-, Kraut-, Strauch- und Baumschicht mit je eigenen Bewohnern.",
			aliases: ["Waldschichten"],
			createdAt: hoursAgoIso(6),
			provenance: [{ chatId: "chat_demo_jonas_wald", messageId: "msg_jon_w1_a" }],
		},
		{
			id: "n_demo_jon_2",
			name: "Zersetzer & Humus",
			statement: "Regenwürmer, Käfer und Pilze verwandeln altes Laub am Waldboden in fruchtbare Humuserde.",
			aliases: ["Bodenlebewesen"],
			createdAt: hoursAgoIso(6),
			provenance: [{ chatId: "chat_demo_jonas_wald", messageId: "msg_jon_w1_a" }],
		},
		{
			id: "n_demo_jon_3",
			name: "Gleichgewicht in der Nahrungskette",
			statement: "Pflanzen, Pflanzenfresser und Raubtiere wie Fuchs oder Eule halten das Gleichgewicht im Wald stabil.",
			aliases: ["Nahrungskette Wald"],
			createdAt: hoursAgoIso(5),
			provenance: [{ chatId: "chat_demo_jonas_wald", messageId: "msg_jon_w2_a" }],
		},
		{
			id: "n_demo_jon_4",
			name: "Artikelprobe für Nomen",
			statement: "Passt der, die oder das vor ein Wort (auch bei Gefühlen wie «der Mut»), ist es ein Nomen und wird grossgeschrieben.",
			aliases: ["Abstrakte Nomen"],
			createdAt: hoursAgoIso(3),
			provenance: [{ chatId: "chat_demo_jonas_wortarten", messageId: "msg_jon_d1_a" }],
		},

		// ── Klara's personal graph (4 nodes across MI Algorithmen & Mathe) ──
		{
			id: "n_demo_kla_1",
			name: "Algorithmus als Schrittfolge",
			statement: "Ein Algorithmus beschreibt eine Aufgabe in eindeutigen, geordneten Einzelschritten ohne Rätselraten.",
			aliases: ["Schritt-für-Schritt-Anleitung"],
			createdAt: hoursAgoIso(9),
			provenance: [{ chatId: "chat_demo_klara_algo", messageId: "msg_kla_i1_a" }],
		},
		{
			id: "n_demo_kla_2",
			name: "Schleife (Wiederholung)",
			statement: "Eine Schleife fasst wiederkehrende Befehle mit einer festen Wiederholungszahl kompakt zusammen.",
			aliases: ["Wiederholung"],
			createdAt: hoursAgoIso(8),
			provenance: [{ chatId: "chat_demo_klara_algo", messageId: "msg_kla_i2_a" }],
		},
		{
			id: "n_demo_kla_3",
			name: "Wenn-dann-Verzweigung",
			statement: "Eine Wenn-dann-Regel führt einen Schritt nur dann aus, wenn die geprüfte Bedingung zutrifft.",
			aliases: ["Bedingung"],
			createdAt: hoursAgoIso(8),
			provenance: [{ chatId: "chat_demo_klara_algo", messageId: "msg_kla_i3_a" }],
		},
		{
			id: "n_demo_kla_4",
			name: "Borgen über Nullen",
			statement: "Steht bei den Zehnern eine Null, wird vom Hunderter entbündelt, sodass aus 0 zunächst 9 Zehner werden.",
			aliases: ["Null beim Subtrahieren"],
			createdAt: hoursAgoIso(1),
			provenance: [{ chatId: "chat_demo_klara_mathe", messageId: "msg_kla_m1_a" }],
		},
	];

	const demoGraphChains: GraphChain[] = [
		// Mia's chains
		{
			id: "arg_demo_mia_1",
			premises: ["n_demo_mia_1"],
			conclusion: "n_demo_mia_2",
			provenance: [{ chatId: "chat_demo_mia_mathe", messageId: "" }],
			createdAt: hoursAgoIso(2),
		},
		{
			id: "arg_demo_mia_2",
			premises: ["n_demo_mia_3"],
			conclusion: "n_demo_mia_4",
			provenance: [{ chatId: "chat_demo_mia_wasser", messageId: "" }],
			createdAt: hoursAgoIso(5),
		},
		{
			id: "arg_demo_mia_3",
			premises: ["n_demo_mia_4"],
			conclusion: "n_demo_mia_5",
			provenance: [{ chatId: "chat_demo_mia_wasser", messageId: "" }],
			createdAt: hoursAgoIso(5),
		},
		{
			id: "arg_demo_mia_4",
			premises: ["n_demo_mia_5"],
			conclusion: "n_demo_mia_6",
			provenance: [{ chatId: "chat_demo_mia_wasser", messageId: "" }],
			createdAt: hoursAgoIso(4),
		},
		// Lukas's chains
		{
			id: "arg_demo_luk_1",
			premises: ["n_demo_luk_1"],
			conclusion: "n_demo_luk_2",
			provenance: [{ chatId: "chat_demo_lukas_zahlen", messageId: "" }],
			createdAt: hoursAgoIso(2),
		},
		{
			id: "arg_demo_luk_2",
			premises: ["n_demo_luk_1"],
			conclusion: "n_demo_luk_3",
			provenance: [{ chatId: "chat_demo_lukas_zahlen", messageId: "" }],
			createdAt: hoursAgoIso(1),
		},
		{
			id: "arg_demo_luk_3",
			premises: ["n_demo_luk_4", "n_demo_luk_5"],
			conclusion: "n_demo_luk_6",
			provenance: [{ chatId: "chat_demo_lukas_strom", messageId: "" }],
			createdAt: hoursAgoIso(3),
		},
		// Amina's chains
		{
			id: "arg_demo_ami_1",
			premises: ["n_demo_ami_1"],
			conclusion: "n_demo_ami_2",
			provenance: [{ chatId: "chat_demo_amina_addsub", messageId: "" }],
			createdAt: daysAgoIso(1),
		},
		{
			id: "arg_demo_ami_2",
			premises: ["n_demo_ami_2"],
			conclusion: "n_demo_ami_3",
			provenance: [{ chatId: "chat_demo_amina_addsub", messageId: "" }],
			createdAt: daysAgoIso(1),
		},
		{
			id: "arg_demo_ami_3",
			premises: ["n_demo_ami_4"],
			conclusion: "n_demo_ami_5",
			provenance: [{ chatId: "chat_demo_amina_sachtext", messageId: "" }],
			createdAt: hoursAgoIso(10),
		},
		{
			id: "arg_demo_ami_4",
			premises: ["n_demo_ami_6", "n_demo_ami_7"],
			conclusion: "n_demo_ami_8",
			provenance: [{ chatId: "chat_demo_amina_schweiz", messageId: "" }],
			createdAt: hoursAgoIso(4),
		},
		// Jonas's chains
		{
			id: "arg_demo_jon_1",
			premises: ["n_demo_jon_1", "n_demo_jon_2"],
			conclusion: "n_demo_jon_3",
			provenance: [{ chatId: "chat_demo_jonas_wald", messageId: "" }],
			createdAt: hoursAgoIso(5),
		},
		// Klara's chains
		{
			id: "arg_demo_kla_1",
			premises: ["n_demo_kla_1"],
			conclusion: "n_demo_kla_2",
			provenance: [{ chatId: "chat_demo_klara_algo", messageId: "" }],
			createdAt: hoursAgoIso(8),
		},
		{
			id: "arg_demo_kla_2",
			premises: ["n_demo_kla_1"],
			conclusion: "n_demo_kla_3",
			provenance: [{ chatId: "chat_demo_klara_algo", messageId: "" }],
			createdAt: hoursAgoIso(8),
		},
	];

	// 9. SourceOrganization folders per subject + placements for all demo chats
	const demoOrganization: SourceOrganization = {
		version: 1,
		folders: subjects.map((subj) => ({
			id: subj.folderId!,
			name: subj.name,
			parentId: null,
			createdAt: daysAgoIso(14),
		})),
		placements: Object.fromEntries(
			Object.values(sessionLinks).map((link) => {
				const subj = subjects.find((s) => s.id === link.subjectId);
				return [link.chatId, { folderId: subj?.folderId ?? null }];
			}),
		),
	};

	const schoolState: SchoolState = {
		version: 1,
		activeRole: "teacher",
		activeClassId: class4b.id,
		activeStudentId: "stu_mia",
		classes: [class4b, class4a, class5a],
		subjects,
		students,
		topics,
		sessionLinks,
		alerts,
		hookConfig: { ...DEFAULT_ALERT_HOOK_CONFIG },
		seededDemo: true,
		updatedAt: nowIso,
	};

	return {
		schoolState,
		demoChats,
		demoGraphNodes,
		demoGraphChains,
		demoOrganization,
	};
}

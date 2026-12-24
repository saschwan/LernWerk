/**
 * Demo classroom seeder — Klasse 9b (Humboldt-Gymnasium, Frau Dr. Weber).
 *
 * Pure browser-safe builder: constructs authentic German school state,
 * native v2 ChatRecord transcripts with PlanTrees, quiz tool calls/results
 * and side-chat threads, a rich 24-node / 18-chain knowledge graph, and
 * subject-based SourceOrganization folders. Alerts are derived directly via
 * analyzeSessionStruggle so every alert is 100 % backed by transcript evidence.
 */

import { CURRENT_CHAT_VERSION, type ChatRecord, type SideChatThread } from "./contracts/chat.ts";
import type { GraphChain, GraphNode } from "./contracts/graph.ts";
import type { PlanTree } from "./contracts/plan.ts";
import type { LhMessage } from "./native-messages.ts";
import { compactAnswerForModel, type QuestionAnswerData } from "./question-core.ts";
import type { SourceOrganization } from "./source-organization.ts";
import {
	DEFAULT_ALERT_HOOK_CONFIG,
	type CurriculumTopic,
	type SchoolClass,
	type SchoolState,
	type SchoolStudent,
	type SchoolSubject,
	type SessionSchoolLink,
	type TeacherAlert,
} from "./school.ts";
import { analyzeSessionStruggle } from "./struggle-detector.ts";

export interface DemoClassroomSeed {
	schoolState: SchoolState;
	demoChats: ChatRecord[];
	demoGraphNodes: GraphNode[];
	demoGraphChains: GraphChain[];
	demoOrganization: SourceOrganization;
}

// ─── Helpers for constructing valid native v2 ChatRecords ───────────────────

const ZERO_USAGE = {
	input: 0,
	output: 0,
	cacheRead: 0,
	cacheWrite: 0,
	totalTokens: 0,
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
} as const;

function userMsg(id: string, text: string, ts: number): LhMessage {
	return {
		id,
		role: "user",
		content: text,
		timestamp: ts,
	} as LhMessage;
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

// ─── Main demo classroom builder ────────────────────────────────────────────

export function buildDemoClassroomSeed(now: Date = new Date()): DemoClassroomSeed {
	const nowMs = now.getTime();
	const nowIso = now.toISOString();
	const minsAgo = (m: number) => nowMs - m * 60_000;
	const hoursAgoIso = (h: number) => new Date(nowMs - h * 3_600_000).toISOString();
	const daysAgoIso = (d: number) => new Date(nowMs - d * 86_400_000).toISOString();

	// 1. Class
	const schoolClass: SchoolClass = {
		id: "cls_9b",
		name: "Klasse 9b",
		schoolType: "Humboldt-Gymnasium",
		gradeLevel: "9. Klasse",
		teacherName: "Frau Dr. Weber",
		subjectIds: ["subj_mathe", "subj_physik", "subj_bio", "subj_geschichte"],
	};

	// 2. Subjects (linked to SourceFolders)
	const subjects: SchoolSubject[] = [
		{
			id: "subj_mathe",
			name: "Mathematik",
			shortCode: "MA",
			hue: 215,
			icon: "sigma",
			folderId: "folder_subj_mathe",
			description: "Quadratische Funktionen, Parabeln, Gleichungen und analytisches Problemlösen.",
		},
		{
			id: "subj_physik",
			name: "Physik",
			shortCode: "PH",
			hue: 275,
			icon: "atom",
			folderId: "folder_subj_physik",
			description: "Mechanik, Newtonsche Axiome, Kräftezerlegung und Energieerhaltung.",
		},
		{
			id: "subj_bio",
			name: "Biologie",
			shortCode: "BI",
			hue: 145,
			icon: "leaf",
			folderId: "folder_subj_bio",
			description: "Stoffwechselprozesse der Zelle: Fotosynthese, Zellatmung und Energiefluss.",
		},
		{
			id: "subj_geschichte",
			name: "Geschichte",
			shortCode: "GE",
			hue: 35,
			icon: "landmark",
			folderId: "folder_subj_geschichte",
			description: "Demokratie und Krise im 19. und 20. Jahrhundert — Industrialisierung bis Weimar.",
		},
	];

	// 3. Eight Curriculum Topics (2 per subject)
	const topics: CurriculumTopic[] = [
		{
			id: "top_mathe_quad",
			subjectId: "subj_mathe",
			classId: "cls_9b",
			order: 1,
			title: "Quadratische Funktionen & Scheitelpunktform",
			category: "Analysis & Funktionen",
			description:
				"Entdecke, wie die Parameter a, d und e eine Parabel im Koordinatensystem verschieben, strecken oder spiegeln, und lies den Scheitelpunkt sicher ab.",
			estimatedMinutes: 30,
			difficulty: "mittel",
			prerequisites: [],
			releaseStatus: "recommended",
			teacherGuidance: {
				learningObjectives: [
					"Den Scheitelpunkt S(d|e) direkt aus f(x) = a(x - d)² + e ablesen",
					"Wirkung des Streckfaktors a auf Öffnungsrichtung und Breite erklären",
					"Normalform durch quadratische Ergänzung in die Scheitelpunktform überführen",
				],
				keyConcepts: ["Normalparabel", "Scheitelpunktform", "Vorzeichenwechsel bei d", "Streckfaktor a", "Quadratische Ergänzung"],
				commonMisconceptions: [
					"Vorzeichenwechsel in der Klammer (x - d)²: Lernende lesen bei (x - 3)² fälschlicherweise x = -3 statt x = +3 ab",
					"Verwechslung von Streckung (|a| > 1 macht die Parabel schmaler) und Stauchung (0 < |a| < 1 macht sie breiter)",
					"Vergessen der Rücksubtraktion bei der quadratischen Ergänzung",
				],
				pedagogicalHints:
					"Beginne immer mit der Frage: Für welches x wird die Klammer (x - d) gleich Null? Das löst den Vorzeichenfehler nachhaltiger als Auswendiglernen.",
				targetGrade: "9. Klasse",
				socraticStrictness: "ausgewogen",
				allowPracticeMode: true,
			},
			createdAt: daysAgoIso(14),
			updatedAt: daysAgoIso(2),
		},
		{
			id: "top_mathe_pq",
			subjectId: "subj_mathe",
			classId: "cls_9b",
			order: 2,
			title: "Quadratische Gleichungen & pq-Formel",
			category: "Algebra",
			description:
				"Löse quadratische Gleichungen systematisch, leite die pq-Formel aus der quadratischen Ergänzung her und deute die Diskriminante geometrisch.",
			estimatedMinutes: 35,
			difficulty: "erweitert",
			prerequisites: ["top_mathe_quad"],
			releaseStatus: "available",
			teacherGuidance: {
				learningObjectives: [
					"Gleichungen vor Anwendung der pq-Formel normieren (Koeffizient vor x² gleich 1)",
					"Anzahl der Nullstellen mithilfe der Diskriminante D = (p/2)² - q vorhersagen",
					"Satz vom Nullprodukt bei fehlendem Absolutglied nutzen",
				],
				keyConcepts: ["Normalform x² + px + q = 0", "pq-Formel", "Diskriminante", "Nullstellen"],
				commonMisconceptions: [
					"Anwenden der pq-Formel ohne vorherige Division durch a",
					"Vorzeichenfehler bei -p/2, wenn p negativ ist",
				],
				pedagogicalHints:
					"Verbinde jede algebraische Lösung mit dem Bild der Parabel: D > 0 entspricht zwei Schnittpunkten mit der x-Achse.",
				targetGrade: "9. Klasse",
				socraticStrictness: "fordernd",
				allowPracticeMode: true,
			},
			createdAt: daysAgoIso(12),
			updatedAt: daysAgoIso(3),
		},
		{
			id: "top_physik_newton",
			subjectId: "subj_physik",
			classId: "cls_9b",
			order: 3,
			title: "Newtonsche Gesetze & Kräftegleichgewicht",
			category: "Mechanik",
			description:
				"Verstehe Trägheit, die Grundgleichung F = m·a und das Wechselwirkungsprinzip an Alltagsbeispielen vom Fahrrad bis zum Aufzug.",
			estimatedMinutes: 30,
			difficulty: "mittel",
			prerequisites: [],
			releaseStatus: "recommended",
			teacherGuidance: {
				learningObjectives: [
					"Trägheitsgesetz für gleichförmige Bewegung und Ruhe anwenden",
					"Resultierende Kraft und Beschleunigung über F_res = m · a verknüpfen",
					"Kräftegleichgewicht an einem Körper sauber von Actio = Reactio zwischen zwei Körpern unterscheiden",
				],
				keyConcepts: ["Trägheit", "Resultierende Kraft", "F = m · a", "Kräftegleichgewicht", "Wechselwirkungsprinzip"],
				commonMisconceptions: [
					"Aristotelisches Fehlkonzept: Konstante Geschwindigkeit erfordere eine dauerhafte resultierende Kraft",
					"Verwechslung von Kräftegleichgewicht (zwei Kräfte an einem Körper) mit Actio = Reactio (Kräftepaar an zwei verschiedenen Körpern)",
				],
				pedagogicalHints:
					"Lasse Lernende stets zuerst den betrachteten Körper markieren und alle Kräfte zeichnen, die AUF diesen Körper wirken.",
				targetGrade: "9. Klasse",
				socraticStrictness: "ausgewogen",
				allowPracticeMode: true,
			},
			createdAt: daysAgoIso(14),
			updatedAt: daysAgoIso(1),
		},
		{
			id: "top_physik_energie",
			subjectId: "subj_physik",
			classId: "cls_9b",
			order: 4,
			title: "Mechanische Energie & Energieerhaltung",
			category: "Mechanik",
			description:
				"Berechne Lage- und Bewegungsenergie und verfolge Energieumwandlungen auf der Achterbahn oder beim Fadenpendel.",
			estimatedMinutes: 30,
			difficulty: "erweitert",
			prerequisites: ["top_physik_newton"],
			releaseStatus: "locked",
			teacherGuidance: {
				learningObjectives: [
					"Potenzielle Energie E_pot = m·g·h und kinetische Energie E_kin = ½·m·v² anwenden",
					"Energieerhaltungssatz zur Berechnung von Endgeschwindigkeiten nutzen",
					"Reibungsverluste als Umwandlung in thermische Energie deuten",
				],
				keyConcepts: ["Energieerhaltung", "Potenzielle Energie", "Kinetische Energie", "Mechanische Arbeit"],
				commonMisconceptions: [
					"Annahme, Energie gehe bei Reibung verloren statt sich in Wärme umzuwandeln",
					"Vergessen des Quadrats bei der Geschwindigkeit in E_kin = ½·m·v²",
				],
				pedagogicalHints:
					"Nutze Energiebalkendiagramme vor jeder Rechnung, damit die Bilanz intuitiv sichtbar wird.",
				targetGrade: "9. Klasse",
				socraticStrictness: "fordernd",
				allowPracticeMode: true,
			},
			createdAt: daysAgoIso(10),
			updatedAt: daysAgoIso(4),
		},
		{
			id: "top_bio_foto",
			subjectId: "subj_bio",
			classId: "cls_9b",
			order: 5,
			title: "Fotosynthese: Licht- und Dunkelreaktion",
			category: "Zellstoffwechsel",
			description:
				"Verfolge den Weg von Sonnenlicht, Wasser und CO₂ im Chloroplasten — von den Thylakoiden über ATP und NADPH bis zur Glucosebildung.",
			estimatedMinutes: 25,
			difficulty: "mittel",
			prerequisites: [],
			releaseStatus: "recommended",
			teacherGuidance: {
				learningObjectives: [
					"Reaktionsorte (Thylakoidmembran vs. Stroma) den Teilprozessen zuordnen",
					"Rolle von ATP und NADPH als Energieträger zwischen Lichtreaktion und Calvin-Zyklus erklären",
					"Herkunft des freigesetzten Sauerstoffs aus der Fotolyse des Wassers begründen",
				],
				keyConcepts: ["Chloroplast", "Lichtreaktion", "Fotolyse", "ATP & NADPH", "Calvin-Zyklus"],
				commonMisconceptions: [
					"Annahme, die Dunkelreaktion (Calvin-Zyklus) laufe nur nachts im Dunkeln ab",
					"Glaube, der freigesetzte Sauerstoff stamme aus CO₂ statt aus der Spaltung von Wasser (H₂O)",
				],
				pedagogicalHints:
					"Betone den Begriff „lichtunabhängige Reaktion“ statt „Dunkelreaktion“ und nutze die Analogie eines aufladbaren Akkus (ATP/NADPH).",
				targetGrade: "9. Klasse",
				socraticStrictness: "sanft",
				allowPracticeMode: true,
			},
			createdAt: daysAgoIso(13),
			updatedAt: daysAgoIso(2),
		},
		{
			id: "top_bio_zell",
			subjectId: "subj_bio",
			classId: "cls_9b",
			order: 6,
			title: "Zellatmung & Energiebereitstellung (ATP)",
			category: "Zellstoffwechsel",
			description:
				"Erfahre, wie Zellen Glucose schrittweise über Glykolyse, Citratzyklus und Atmungskette in nutzbares ATP umwandeln.",
			estimatedMinutes: 25,
			difficulty: "mittel",
			prerequisites: ["top_bio_foto"],
			releaseStatus: "available",
			teacherGuidance: {
				learningObjectives: [
					"Zusammenhang zwischen Fotosynthese und Zellatmung als Stoffkreislauf darstellen",
					"Die drei Teilschritte der Zellatmung ihren Zellkompartimenten zuordnen",
					"Begründen, warum die Atmungskette am meisten ATP liefert",
				],
				keyConcepts: ["Mitochondrium", "Glykolyse", "Citratzyklus", "Atmungskette", "ATP-Ausbeute"],
				commonMisconceptions: [
					"Glaube, Pflanzen betrieben nur Fotosynthese und keine Zellatmung",
					"Verwechslung von äußerer Atmung (Lunge) mit zellulärer Atmung",
				],
				pedagogicalHints:
					"Vergleiche die schrittweise Oxidation mit kontrollierter Energiefreisetzung gegenüber einer Knallgasreaktion.",
				targetGrade: "9. Klasse",
				socraticStrictness: "ausgewogen",
				allowPracticeMode: true,
			},
			createdAt: daysAgoIso(11),
			updatedAt: daysAgoIso(3),
		},
		{
			id: "top_gesch_weimar",
			subjectId: "subj_geschichte",
			classId: "cls_9b",
			order: 7,
			title: "Weimarer Republik: Krisen & Scheitern",
			category: "Deutsche Geschichte",
			description:
				"Analysiere die strukturellen Schwächen der Weimarer Verfassung, das Krisenjahr 1923, die Weltwirtschaftskrise und die Erosion der Demokratie.",
			estimatedMinutes: 30,
			difficulty: "mittel",
			prerequisites: [],
			releaseStatus: "recommended",
			teacherGuidance: {
				learningObjectives: [
					"Konstruktionsmerkmale der Weimarer Reichsverfassung (Art. 48, Verhältniswahlrecht) bewerten",
					"Zusammenhang zwischen Weltwirtschaftskrise 1929, Präsidialkabinetten und Radikalisierung erklären",
					"Multikausalität des Scheiterns statt monokausaler Erklärung herausarbeiten",
				],
				keyConcepts: ["Weimarer Verfassung", "Artikel 48", "Krisenjahr 1923", "Weltwirtschaftskrise 1929", "Präsidialkabinette"],
				commonMisconceptions: [
					"Annahme, allein der Versailler Vertrag oder allein die Weltwirtschaftskrise habe die Republik zerstört",
					"Gleichsetzung der Ernennung Hitlers mit einer absoluten Mehrheit der NSDAP bei freien Wahlen",
				],
				pedagogicalHints:
					"Fordere stets Perspektivwechsel und quellennahe Begründungen statt reiner Jahreszahlen-Abfrage.",
				targetGrade: "9. Klasse",
				socraticStrictness: "ausgewogen",
				allowPracticeMode: false,
			},
			createdAt: daysAgoIso(10),
			updatedAt: daysAgoIso(1),
		},
		{
			id: "top_gesch_ind",
			subjectId: "subj_geschichte",
			classId: "cls_9b",
			order: 8,
			title: "Industrielle Revolution & Soziale Frage",
			category: "Neuzeit",
			description:
				"Untersuche, wie Dampfmaschine, Eisenbahn und Fabrikarbeit Gesellschaft und Alltag im 19. Jahrhundert umwälzten und welche Lösungsansätze entstanden.",
			estimatedMinutes: 25,
			difficulty: "basis",
			prerequisites: [],
			releaseStatus: "available",
			teacherGuidance: {
				learningObjectives: [
					"Schlüsseltechnologien und Leitsektoren der Industrialisierung in Deutschland benennen",
					"Lebens- und Arbeitsbedingungen der Industriearbeiterschaft beschreiben",
					"Lösungsansätze (Gewerkschaften, Bismarcksche Sozialgesetzgebung, Kirchen, Unternehmer) vergleichen",
				],
				keyConcepts: ["Dampfmaschine", "Urbanisierung", "Soziale Frage", "Arbeiterbewegung", "Sozialgesetzgebung"],
				commonMisconceptions: [
					"Verwechslung von Bismarcks Sozialgesetzgebung mit rein humanitärer Motivation (ohne Kontext der Sozialistengesetze)",
				],
				pedagogicalHints:
					"Verankere abstrakte Strukturbegriffe an einem konkreten Tagesablauf einer Arbeiterfamilie um 1860.",
				targetGrade: "9. Klasse",
				socraticStrictness: "sanft",
				allowPracticeMode: false,
			},
			createdAt: daysAgoIso(9),
			updatedAt: daysAgoIso(5),
		},
	];

	// 4. Five Authentic German Students
	const students: SchoolStudent[] = [
		{
			id: "stu_mia",
			name: "Mia Weber",
			initials: "MW",
			avatarHue: 340,
			classId: "cls_9b",
			teacherNote: "Sehr engagiert in Biologie; braucht in Algebra oft visuelle Zwischenschritte bei Vorzeichenwechseln.",
			weeklyGoalMinutes: 90,
			streakDays: 5,
			topicOverrides: {},
			impulses: [],
		},
		{
			id: "stu_lukas",
			name: "Lukas Brenner",
			initials: "LB",
			avatarHue: 205,
			classId: "cls_9b",
			teacherNote: "Stellt tiefgründige Rückfragen, verliert sich aber manchmal in Details und kommt dann langsam voran.",
			weeklyGoalMinutes: 80,
			streakDays: 3,
			topicOverrides: {},
			impulses: [],
		},
		{
			id: "stu_amina",
			name: "Amina Kaya",
			initials: "AK",
			avatarHue: 155,
			classId: "cls_9b",
			teacherNote: "Sehr selbstständig und sicher; profitiert von Transfer- und Vertiefungsaufgaben.",
			weeklyGoalMinutes: 120,
			streakDays: 9,
			topicOverrides: {
				top_physik_energie: { unlocked: true },
			},
			impulses: [],
		},
		{
			id: "stu_jonas",
			name: "Jonas Lindner",
			initials: "JL",
			avatarHue: 42,
			classId: "cls_9b",
			teacherNote: "Unterschätzt sein eigenes Wissen häufig und bricht Aufgaben bei Unsicherheit vorschnell ab.",
			weeklyGoalMinutes: 75,
			streakDays: 2,
			topicOverrides: {},
			impulses: [],
		},
		{
			id: "stu_klara",
			name: "Klara Hofstetter",
			initials: "KH",
			avatarHue: 285,
			classId: "cls_9b",
			teacherNote: "Arbeitet sehr strukturiert und kontinuierlich über alle Fächer hinweg.",
			weeklyGoalMinutes: 90,
			streakDays: 6,
			topicOverrides: {},
			impulses: [],
		},
	];

	// 5. Realistic Native v2 ChatRecords with PlanTrees, Quizzes & SideChats

	const matheTree: PlanTree = {
		version: 1,
		nodes: [
			{ id: "normalparabel", title: "Normalparabel f(x) = x²", summary: "Symmetrie, Scheitelpunkt im Ursprung und Wertetabelle" },
			{ id: "scheitelpunkt-vorzeichen", title: "Scheitelpunktform & Vorzeichenwechsel", summary: "Verschiebung in x- und y-Richtung aus f(x) = (x - d)² + e ablesen" },
			{ id: "streckfaktor-a", title: "Streckfaktor a & Öffnungsrichtung", summary: "Streckung, Stauchung und Spiegelung an der x-Achse" },
			{ id: "quadratische-ergaenzung", title: "Quadratische Ergänzung", summary: "Umformung von Normalform in Scheitelpunktform" },
		],
		edges: [
			{ from: "normalparabel", to: "scheitelpunkt-vorzeichen" },
			{ from: "scheitelpunkt-vorzeichen", to: "streckfaktor-a" },
			{ from: "streckfaktor-a", to: "quadratische-ergaenzung" },
		],
	};

	const physikTree: PlanTree = {
		version: 1,
		nodes: [
			{ id: "traegheit", title: "1. Newtonsches Gesetz (Trägheit)", summary: "Kräftefreie Bewegung und gleichförmige Geschwindigkeit" },
			{ id: "kraeftegleichgewicht", title: "Kräftegleichgewicht & Resultierende", summary: "Kräfte an einem Körper addieren und Gleichgewicht erkennen" },
			{ id: "grundgleichung", title: "2. Gesetz: F = m · a", summary: "Zusammenhang von Kraft, Masse und Beschleunigung" },
			{ id: "actio-reactio", title: "3. Gesetz: Actio = Reactio", summary: "Wechselwirkungskräfte zwischen zwei Körpern unterscheiden" },
		],
		edges: [
			{ from: "traegheit", to: "kraeftegleichgewicht" },
			{ from: "kraeftegleichgewicht", to: "grundgleichung" },
			{ from: "grundgleichung", to: "actio-reactio" },
		],
	};

	const bioFotoTree: PlanTree = {
		version: 1,
		nodes: [
			{ id: "chloroplast-bau", title: "Aufbau des Chloroplasten", summary: "Thylakoide, Grana und Stroma als Reaktionsräume" },
			{ id: "lichtreaktion", title: "Lichtreaktion & Fotolyse", summary: "Umwandlung von Lichtenergie in ATP, NADPH und O₂" },
			{ id: "calvin-zyklus", title: "Calvin-Zyklus (lichtunabhängig)", summary: "CO₂-Fixierung und Aufbau von Glucose im Stroma" },
		],
		edges: [
			{ from: "chloroplast-bau", to: "lichtreaktion" },
			{ from: "lichtreaktion", to: "calvin-zyklus" },
		],
	};

	const bioZellTree: PlanTree = {
		version: 1,
		nodes: [
			{ id: "glykolyse", title: "Glykolyse im Zellplasma", summary: "Abbau von Glucose zu Pyruvat" },
			{ id: "citratzyklus", title: "Citratzyklus in der Matrix", summary: "Vollständige Oxidation und Bildung von NADH" },
			{ id: "atmungskette", title: "Atmungskette & ATP-Synthese", summary: "Protonengradient und Hauptanteil der ATP-Ausbeute" },
		],
		edges: [
			{ from: "glykolyse", to: "citratzyklus" },
			{ from: "citratzyklus", to: "atmungskette" },
		],
	};

	const weimarTree: PlanTree = {
		version: 1,
		nodes: [
			{ id: "verfassung-1919", title: "Weimarer Reichsverfassung", summary: "Reichstag, Reichspräsident und Artikel 48" },
			{ id: "krisenjahr-1923", title: "Krisenjahr 1923 & Hyperinflation", summary: "Ruhrkampf, Geldentwertung und Stabilisierung" },
			{ id: "weltwirtschaft-1929", title: "Weltwirtschaftskrise 1929", summary: "Massenarbeitslosigkeit und Zerfall der Großen Koalition" },
			{ id: "praesidialkabinette", title: "Präsidialkabinette & Machtübertragung", summary: "Notverordnungen und Erosion des Parlamentarismus" },
		],
		edges: [
			{ from: "verfassung-1919", to: "krisenjahr-1923" },
			{ from: "krisenjahr-1923", to: "weltwirtschaft-1929" },
			{ from: "weltwirtschaft-1929", to: "praesidialkabinette" },
		],
	};

	const indTree: PlanTree = {
		version: 1,
		nodes: [
			{ id: "leitsektoren", title: "Dampfmaschine & Eisenbahn", summary: "Technischer Aufbruch und neue Verkehrsmittel" },
			{ id: "soziale-frage", title: "Fabrikarbeit & Soziale Frage", summary: "Verelendung, Kinderarbeit und Urbanisierung" },
			{ id: "loesungsansaetze", title: "Lösungsansätze & Sozialgesetze", summary: "Gewerkschaften, Kirchen und Bismarcksche Gesetze" },
		],
		edges: [
			{ from: "leitsektoren", to: "soziale-frage" },
			{ from: "soziale-frage", to: "loesungsansaetze" },
		],
	};

	// --- Chat 1: Mia Weber — Mathematik (STRUGGLING: repeated_errors + node_stagnation + low_confidence) ---
	const [miaQ1A, miaQ1R] = quizStepMessages({
		prefix: "mia_m1",
		nodeId: "normalparabel",
		introText: "Starten wir mit der Normalparabel f(x) = x². Wo liegt ihr Scheitelpunkt?",
		question: "Welchen Scheitelpunkt hat die Normalparabel f(x) = x²?",
		options: [
			{ label: "S(0 | 0)", value: "s00" },
			{ label: "S(1 | 1)", value: "s11" },
			{ label: "S(0 | 1)", value: "s01" },
		],
		correctValue: "s00",
		selectedValue: "s00",
		explanation: "Für x = 0 nimmt x² seinen kleinsten Wert 0 an, also S(0 | 0).",
		confidence: 90,
		askTs: minsAgo(36),
		answerTs: minsAgo(34),
	});
	const [miaQ2A, miaQ2R] = quizStepMessages({
		prefix: "mia_m2",
		nodeId: "scheitelpunkt-vorzeichen",
		introText: "Super! Jetzt verschieben wir die Parabel: f(x) = (x - 3)² + 2.",
		question: "Wo liegt der Scheitelpunkt von f(x) = (x - 3)² + 2?",
		options: [
			{ label: "S(3 | 2)", value: "s32" },
			{ label: "S(-3 | 2)", value: "sm32" },
			{ label: "S(2 | -3)", value: "s2m3" },
		],
		correctValue: "s32",
		selectedValue: "sm32",
		explanation: "Die Klammer (x - 3) wird für x = +3 gleich Null, daher liegt der Scheitelpunkt bei S(3 | 2).",
		confidence: 30,
		thinking: "Ich bin mir unsicher, da steht doch ein Minus vor der 3, also müsste x = -3 sein?",
		askTs: minsAgo(28),
		answerTs: minsAgo(25),
	});
	const [miaQ3A, miaQ3R] = quizStepMessages({
		prefix: "mia_m3",
		nodeId: "scheitelpunkt-vorzeichen",
		introText: "Schauen wir uns das Vorzeichen in der Klammer noch einmal genau an: Für welches x wird (x + 4)² minimal?",
		question: "Welche x-Koordinate hat der Scheitelpunkt von g(x) = (x + 4)² - 1?",
		options: [
			{ label: "x = -4", value: "xm4" },
			{ label: "x = +4", value: "xp4" },
			{ label: "x = -1", value: "xm1" },
		],
		correctValue: "xm4",
		selectedValue: "xp4",
		explanation: "Ein Quadrat ist minimal bei 0: x + 4 = 0 ergibt x = -4.",
		confidence: 30,
		thinking: "Ich verstehe das Vorzeichen in der Klammer nicht richtig und rate fast nur.",
		askTs: minsAgo(19),
		answerTs: minsAgo(16),
	});
	const [miaQ4A, miaQ4R] = quizStepMessages({
		prefix: "mia_m4",
		nodeId: "scheitelpunkt-vorzeichen",
		introText: "Probieren wir es ganz konkret mit Einsetzen bei h(x) = (x - 5)².",
		question: "Für welchen x-Wert ist h(x) = (x - 5)² gleich 0?",
		options: [
			{ label: "x = 5", value: "x5" },
			{ label: "x = -5", value: "xm5" },
			{ label: "x = 0", value: "x0" },
		],
		correctValue: "x5",
		selectedValue: "xm5",
		explanation: "Setzt man x = 5 ein, erhält man (5 - 5)² = 0. Bei x = -5 wäre (-5 - 5)² = 100.",
		confidence: 0,
		thinking: "Ich komme nicht weiter, jedes Mal drehe ich das Minus falsch herum.",
		askTs: minsAgo(12),
		answerTs: minsAgo(9),
	});

	const chatMiaMathe: ChatRecord = {
		id: "chat_demo_mia_mathe",
		title: "Quadratische Funktionen & Scheitelpunktform — Mia Weber",
		createdAt: new Date(minsAgo(38)).toISOString(),
		updatedAt: new Date(minsAgo(8)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: matheTree,
		messages: [
			userMsg("msg_mia_m_u1", "Hallo! Ich möchte die Scheitelpunktform von Parabeln verstehen.", minsAgo(38)),
			miaQ1A,
			miaQ1R,
			miaQ2A,
			miaQ2R,
			miaQ3A,
			miaQ3R,
			miaQ4A,
			miaQ4R,
			assistantTextMsg(
				"msg_mia_m_end",
				"Lass uns kurz anhalten und eine kleine Wertetabelle für x = 3, 4, 5, 6 aufstellen — dann siehst du den Tiefpunkt direkt.",
				minsAgo(8),
			),
		],
	};

	// --- Chat 2: Mia Weber — Biologie (COMPLETED, healthy) ---
	const [miaB1A, miaB1R] = quizStepMessages({
		prefix: "mia_b1",
		nodeId: "chloroplast-bau",
		introText: "Schauen wir zuerst in den Chloroplasten hinein.",
		question: "Wo im Chloroplasten liegen die Chlorophyll-Moleküle für die Lichtreaktion?",
		options: [
			{ label: "In der Thylakoidmembran", value: "thylakoid" },
			{ label: "Frei im Zellkern", value: "kern" },
			{ label: "In der Vakuole", value: "vakuole" },
		],
		correctValue: "thylakoid",
		selectedValue: "thylakoid",
		explanation: "Die Fotosysteme sitzen in den Thylakoidmembranen der Grana.",
		confidence: 90,
		askTs: minsAgo(190),
		answerTs: minsAgo(186),
	});
	const [miaB2A, miaB2R] = quizStepMessages({
		prefix: "mia_b2",
		nodeId: "lichtreaktion",
		introText: "Jetzt zur Fotolyse des Wassers in der Lichtreaktion.",
		question: "Aus welchem Ausgangsstoff stammt der bei der Fotosynthese freigesetzte Sauerstoff (O₂)?",
		options: [
			{ label: "Aus Wasser (H₂O)", value: "h2o" },
			{ label: "Aus Kohlenstoffdioxid (CO₂)", value: "co2" },
			{ label: "Aus Glucose", value: "glucose" },
		],
		correctValue: "h2o",
		selectedValue: "h2o",
		explanation: "Bei der Fotolyse wird Wasser gespalten; dabei entsteht elementarer Sauerstoff.",
		confidence: 90,
		askTs: minsAgo(180),
		answerTs: minsAgo(176),
	});
	const [miaB3A, miaB3R] = quizStepMessages({
		prefix: "mia_b3",
		nodeId: "calvin-zyklus",
		introText: "Abschließend der Calvin-Zyklus im Stroma.",
		question: "Welche Stoffe liefern die Energie und Reduktionskraft aus der Lichtreaktion für den Calvin-Zyklus?",
		options: [
			{ label: "ATP und NADPH", value: "atp_nadph" },
			{ label: "Nur Sauerstoff und Wasser", value: "o2_h2o" },
			{ label: "Stärke und Cellulose", value: "staerke" },
		],
		correctValue: "atp_nadph",
		selectedValue: "atp_nadph",
		explanation: "ATP liefert chemische Energie, NADPH die Elektronen zur Reduktion von CO₂ zu Glucose.",
		confidence: 100,
		askTs: minsAgo(170),
		answerTs: minsAgo(166),
	});

	const chatMiaBio: ChatRecord = {
		id: "chat_demo_mia_bio",
		title: "Fotosynthese: Licht- und Dunkelreaktion — Mia Weber",
		createdAt: new Date(minsAgo(195)).toISOString(),
		updatedAt: new Date(minsAgo(165)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: bioFotoTree,
		messages: [
			userMsg("msg_mia_b_u1", "Ich möchte die Schritte der Fotosynthese im Chloroplasten durchgehen.", minsAgo(195)),
			miaB1A,
			miaB1R,
			miaB2A,
			miaB2R,
			miaB3A,
			miaB3R,
			assistantTextMsg("msg_mia_b_end", "Stark gelöst! Du hast Lichtreaktion und Calvin-Zyklus sicher verknüpft.", minsAgo(165)),
		],
	};

	// --- Chat 3: Lukas Brenner — Physik (STRUGGLING: slow_progress + high_clarification_friction) ---
	const [lukP1A, lukP1R] = quizStepMessages({
		prefix: "luk_p1",
		nodeId: "traegheit",
		introText: "Beginnen wir mit dem Trägheitsgesetz bei konstanter Geschwindigkeit auf einer glatten Eisfläche.",
		question: "Ein Puck gleitet reibungsfrei mit konstanter Geschwindigkeit v = 4 m/s über Eis. Wie groß ist die resultierende Kraft auf ihn?",
		options: [
			{ label: "0 N — es wirkt keine resultierende Kraft", value: "zero" },
			{ label: "Eine konstante Vorwärtskraft in Bewegungsrichtung", value: "forward" },
			{ label: "Eine zunehmende Kraft", value: "growing" },
		],
		correctValue: "zero",
		selectedValue: "forward",
		explanation: "Ohne Beschleunigung ist die resultierende Kraft null; Bewegung an sich braucht keine Kraft.",
		confidence: 50,
		thinking: "Ich dachte, damit etwas weiterfährt, muss doch immer eine Kraft nach vorne wirken?",
		askTs: minsAgo(56),
		answerTs: minsAgo(48),
	});
	const [lukP2A, lukP2R] = quizStepMessages({
		prefix: "luk_p2",
		nodeId: "kraeftegleichgewicht",
		introText: "Gehen wir weiter zum Kräftegleichgewicht bei einem Buch auf einem Tisch.",
		question: "Ein Buch ruht auf einem Tisch. Welche beiden Kräfte bilden das Kräftegleichgewicht am Buch?",
		options: [
			{ label: "Gewichtskraft auf das Buch und Normalkraft des Tisches auf das Buch", value: "eq" },
			{ label: "Gewichtskraft auf das Buch und Gegenkraft des Buches auf die Erde", value: "actio" },
			{ label: "Reibungskraft und Luftwiderstand", value: "fric" },
		],
		correctValue: "eq",
		selectedValue: "actio",
		explanation: "Kräftegleichgewicht liegt vor, wenn zwei entgegengesetzte Kräfte am SELBEN Körper (dem Buch) angreifen.",
		confidence: 50,
		thinking: "Ist die Normalkraft nicht einfach die Actio-Reactio-Gegenkraft zur Gewichtskraft?",
		askTs: minsAgo(36),
		answerTs: minsAgo(24),
	});

	const lukasSideChats: SideChatThread[] = [
		{
			id: "side_luk_1",
			anchor: {
				messageId: "msg_luk_p1_a",
				partId: "msg_luk_p1_a-t0",
				blockIndex: 0,
				blockText: "Beginnen wir mit dem Trägheitsgesetz bei konstanter Geschwindigkeit auf einer glatten Eisfläche.",
			},
			open: false,
			createdAt: new Date(minsAgo(52)).toISOString(),
			messages: [
				{
					id: "sm_luk_1",
					role: "user",
					text: "Warum bremst mein Fahrrad auf der Straße dann ab, wenn ich aufhöre zu treten?",
					at: new Date(minsAgo(52)).toISOString(),
				},
				{
					id: "sm_luk_2",
					role: "assistant",
					text: "Weil auf der Straße Rollreibung und Luftwiderstand entgegen der Fahrtrichtung wirken — das ist eine resultierende Bremskraft.",
					at: new Date(minsAgo(51)).toISOString(),
				},
				{
					id: "sm_luk_3",
					role: "user",
					text: "Also heißt konstante Geschwindigkeit beim Fahrrad, dass meine Tretkraft genau so groß ist wie die Reibung?",
					at: new Date(minsAgo(46)).toISOString(),
				},
				{
					id: "sm_luk_4",
					role: "assistant",
					text: "Genau! Dann heben sich Antriebs- und Reibungskraft gegenseitig auf, sodass F_res = 0 N gilt.",
					at: new Date(minsAgo(45)).toISOString(),
				},
			],
		},
		{
			id: "side_luk_2",
			anchor: {
				messageId: "msg_luk_p2_a",
				partId: "msg_luk_p2_a-t0",
				blockIndex: 0,
				blockText: "Gehen wir weiter zum Kräftegleichgewicht bei einem Buch auf einem Tisch.",
			},
			open: true,
			createdAt: new Date(minsAgo(31)).toISOString(),
			messages: [
				{
					id: "sm_luk_5",
					role: "user",
					text: "Woran erkenne ich den Unterschied zwischen Kräftegleichgewicht und Actio = Reactio?",
					at: new Date(minsAgo(31)).toISOString(),
				},
				{
					id: "sm_luk_6",
					role: "assistant",
					text: "Beim Kräftegleichgewicht greifen beide Kräfte am selben Körper an. Bei Actio = Reactio wirken sie auf zwei verschiedene Körper.",
					at: new Date(minsAgo(30)).toISOString(),
				},
				{
					id: "sm_luk_7",
					role: "user",
					text: "Aber wenn die Erde das Buch anzieht, zieht das Buch dann wirklich auch die Erde an?",
					at: new Date(minsAgo(18)).toISOString(),
				},
				{
					id: "sm_luk_8",
					role: "assistant",
					text: "Ja! Die Kraft ist exakt gleich groß, nur ist die Masse der Erde riesig, weshalb sie sich praktisch nicht beschleunigt.",
					at: new Date(minsAgo(16)).toISOString(),
				},
			],
		},
	];

	const chatLukasPhysik: ChatRecord = {
		id: "chat_demo_lukas_physik",
		title: "Newtonsche Gesetze & Kräftegleichgewicht — Lukas Brenner",
		createdAt: new Date(minsAgo(62)).toISOString(),
		updatedAt: new Date(minsAgo(14)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: physikTree,
		sideChats: lukasSideChats,
		messages: [
			userMsg("msg_luk_p_u1", "Ich will die drei Newtonschen Gesetze endlich sauber auseinanderhalten können.", minsAgo(62)),
			lukP1A,
			lukP1R,
			userMsg("msg_luk_p_u2", "Okay, das mit der Reibung leuchtet mir langsam ein, aber beim Kräftegleichgewicht hake ich noch.", minsAgo(40)),
			lukP2A,
			lukP2R,
			assistantTextMsg(
				"msg_luk_p_end",
				"Zeichnen wir für das Buch und den Tisch zwei getrennte Kraftpfeil-Skizzen, damit der Unterschied sofort sichtbar wird.",
				minsAgo(14),
			),
		],
	};

	// --- Chat 4: Lukas Brenner — Mathematik (healthy in_progress) ---
	const [lukM1A, lukM1R] = quizStepMessages({
		prefix: "luk_m1",
		nodeId: "normalparabel",
		introText: "Kurzer Einstieg zur Normalparabel.",
		question: "Welche Symmetrie besitzt f(x) = x²?",
		options: [
			{ label: "Achsensymmetrisch zur y-Achse", value: "y" },
			{ label: "Punktsymmetrisch zum Ursprung", value: "p" },
		],
		correctValue: "y",
		selectedValue: "y",
		explanation: "Da (-x)² = x², ist die Normalparabel achsensymmetrisch zur y-Achse.",
		confidence: 90,
		askTs: minsAgo(260),
		answerTs: minsAgo(257),
	});
	const [lukM2A, lukM2R] = quizStepMessages({
		prefix: "luk_m2",
		nodeId: "scheitelpunkt-vorzeichen",
		introText: "Prüfen wir die verschobene Parabel f(x) = (x - 2)² + 5.",
		question: "Wo liegt der Scheitelpunkt von f(x) = (x - 2)² + 5?",
		options: [
			{ label: "S(2 | 5)", value: "s25" },
			{ label: "S(-2 | 5)", value: "sm25" },
		],
		correctValue: "s25",
		selectedValue: "s25",
		explanation: "Für x = 2 wird die Klammer null, der Funktionswert ist 5.",
		confidence: 70,
		askTs: minsAgo(252),
		answerTs: minsAgo(249),
	});
	const [lukM3A, lukM3R] = quizStepMessages({
		prefix: "luk_m3",
		nodeId: "streckfaktor-a",
		introText: "Nun zum Streckfaktor a.",
		question: "Wie verändert a = -2 die Normalparabel?",
		options: [
			{ label: "Nach unten geöffnet und schmaler (gestreckt)", value: "down_narrow" },
			{ label: "Nach unten geöffnet und breiter (gestaucht)", value: "down_wide" },
		],
		correctValue: "down_narrow",
		selectedValue: "down_narrow",
		explanation: "Negatives Vorzeichen öffnet nach unten; |a| = 2 > 1 streckt in y-Richtung (schmaler).",
		confidence: 70,
		askTs: minsAgo(244),
		answerTs: minsAgo(241),
	});

	const chatLukasMathe: ChatRecord = {
		id: "chat_demo_lukas_mathe",
		title: "Quadratische Funktionen & Scheitelpunktform — Lukas Brenner",
		createdAt: new Date(minsAgo(265)).toISOString(),
		updatedAt: new Date(minsAgo(240)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: matheTree,
		messages: [
			userMsg("msg_luk_m_u1", "Lass uns Parabeln durchgehen.", minsAgo(265)),
			lukM1A,
			lukM1R,
			lukM2A,
			lukM2R,
			lukM3A,
			lukM3R,
			assistantTextMsg("msg_luk_m_end", "Sehr gut! Als Nächstes schauen wir uns die quadratische Ergänzung an.", minsAgo(240)),
		],
	};

	// --- Chat 5: Amina Kaya — Mathematik (COMPLETED, high performer) ---
	const [amiM1A, amiM1R] = quizStepMessages({
		prefix: "ami_m1",
		nodeId: "normalparabel",
		introText: "Kurzer Startcheck zur Normalparabel.",
		question: "Welchen Funktionswert hat f(x) = x² an der Stelle x = -3?",
		options: [
			{ label: "9", value: "9" },
			{ label: "-9", value: "m9" },
		],
		correctValue: "9",
		selectedValue: "9",
		explanation: "(-3)² = 9.",
		confidence: 100,
		askTs: minsAgo(320),
		answerTs: minsAgo(318),
	});
	const [amiM2A, amiM2R] = quizStepMessages({
		prefix: "ami_m2",
		nodeId: "scheitelpunkt-vorzeichen",
		introText: "Weiter zur Scheitelpunktform.",
		question: "Wo liegt der Scheitelpunkt von f(x) = (x + 1)² - 4?",
		options: [
			{ label: "S(-1 | -4)", value: "sm1m4" },
			{ label: "S(1 | -4)", value: "s1m4" },
		],
		correctValue: "sm1m4",
		selectedValue: "sm1m4",
		explanation: "x + 1 = 0 liefert x = -1, e = -4.",
		confidence: 90,
		askTs: minsAgo(314),
		answerTs: minsAgo(312),
	});
	const [amiM3A, amiM3R] = quizStepMessages({
		prefix: "ami_m3",
		nodeId: "streckfaktor-a",
		introText: "Check zum Streckfaktor a.",
		question: "Welche Parabel ist breiter als die Normalparabel?",
		options: [
			{ label: "f(x) = 0,5x²", value: "half" },
			{ label: "f(x) = 3x²", value: "three" },
		],
		correctValue: "half",
		selectedValue: "half",
		explanation: "Für 0 < |a| < 1 wird die Parabel in y-Richtung gestaucht und wirkt breiter.",
		confidence: 100,
		askTs: minsAgo(308),
		answerTs: minsAgo(306),
	});
	const [amiM4A, amiM4R] = quizStepMessages({
		prefix: "ami_m4",
		nodeId: "quadratische-ergaenzung",
		introText: "Abschluss-Check: Quadratische Ergänzung.",
		question: "Wie lautet die Scheitelpunktform von f(x) = x² - 6x + 11?",
		options: [
			{ label: "f(x) = (x - 3)² + 2", value: "ok" },
			{ label: "f(x) = (x - 3)² + 11", value: "no_sub" },
		],
		correctValue: "ok",
		selectedValue: "ok",
		explanation: "x² - 6x + 9 - 9 + 11 = (x - 3)² + 2.",
		confidence: 90,
		askTs: minsAgo(302),
		answerTs: minsAgo(299),
	});

	const chatAminaMathe: ChatRecord = {
		id: "chat_demo_amina_mathe",
		title: "Quadratische Funktionen & Scheitelpunktform — Amina Kaya",
		createdAt: new Date(minsAgo(325)).toISOString(),
		updatedAt: new Date(minsAgo(298)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: matheTree,
		messages: [
			userMsg("msg_ami_m_u1", "Ich möchte die Scheitelpunktform und quadratische Ergänzung komplett durcharbeiten.", minsAgo(325)),
			amiM1A,
			amiM1R,
			amiM2A,
			amiM2R,
			amiM3A,
			amiM3R,
			amiM4A,
			amiM4R,
			assistantTextMsg("msg_ami_m_end", "Hervorragend! Alle vier Schritte sitzen sicher.", minsAgo(298)),
		],
	};

	// --- Chat 6: Amina Kaya — Biologie Zellatmung (COMPLETED) ---
	const [amiB1A, amiB1R] = quizStepMessages({
		prefix: "ami_b1",
		nodeId: "glykolyse",
		introText: "Beginnen wir mit der Glykolyse.",
		question: "Wo in der Zelle findet die Glykolyse statt?",
		options: [
			{ label: "Im Cytoplasma (Zellplasma)", value: "cyto" },
			{ label: "In den Thylakoiden", value: "thyl" },
		],
		correctValue: "cyto",
		selectedValue: "cyto",
		explanation: "Die Glykolyse läuft im Cytoplasma ab und spaltet Glucose in zwei Pyruvat-Moleküle.",
		confidence: 90,
		askTs: minsAgo(420),
		answerTs: minsAgo(417),
	});
	const [amiB2A, amiB2R] = quizStepMessages({
		prefix: "ami_b2",
		nodeId: "citratzyklus",
		introText: "Weiter zum Citratzyklus.",
		question: "Welches Gas entsteht beim vollständigen Abbau im Citratzyklus als Endprodukt?",
		options: [
			{ label: "Kohlenstoffdioxid (CO₂)", value: "co2" },
			{ label: "Sauerstoff (O₂)", value: "o2" },
		],
		correctValue: "co2",
		selectedValue: "co2",
		explanation: "Die Kohlenstoffatome der Glucose werden im Citratzyklus zu CO₂ oxidiert.",
		confidence: 90,
		askTs: minsAgo(412),
		answerTs: minsAgo(409),
	});
	const [amiB3A, amiB3R] = quizStepMessages({
		prefix: "ami_b3",
		nodeId: "atmungskette",
		introText: "Finale Etappe: die Atmungskette.",
		question: "Warum liefert die Atmungskette an der inneren Mitochondrienmembran den größten Anteil an ATP?",
		options: [
			{ label: "Weil der Protonengradient die ATP-Synthase antreibt", value: "grad" },
			{ label: "Weil Glucose dort direkt gespalten wird", value: "direct" },
		],
		correctValue: "grad",
		selectedValue: "grad",
		explanation: "Elektronen aus NADH/FADH₂ bauen einen Protonengradienten auf, den die ATP-Synthase nutzt.",
		confidence: 100,
		askTs: minsAgo(404),
		answerTs: minsAgo(400),
	});

	const chatAminaBio: ChatRecord = {
		id: "chat_demo_amina_bio",
		title: "Zellatmung & Energiebereitstellung (ATP) — Amina Kaya",
		createdAt: new Date(minsAgo(425)).toISOString(),
		updatedAt: new Date(minsAgo(399)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: bioZellTree,
		messages: [
			userMsg("msg_ami_b_u1", "Wie genau gewinnt die Zelle ATP aus Glucose?", minsAgo(425)),
			amiB1A,
			amiB1R,
			amiB2A,
			amiB2R,
			amiB3A,
			amiB3R,
			assistantTextMsg("msg_ami_b_end", "Perfekt zusammengefasst — damit ist die Zellatmung abgeschlossen.", minsAgo(399)),
		],
	};

	// --- Chat 7: Amina Kaya — Geschichte Weimar (healthy in_progress) ---
	const [amiG1A, amiG1R] = quizStepMessages({
		prefix: "ami_g1",
		nodeId: "verfassung-1919",
		introText: "Betrachten wir die Konstruktion der Weimarer Reichsverfassung.",
		question: "Welche besondere Macht verlieh Artikel 48 dem Reichspräsidenten?",
		options: [
			{ label: "Erlass von Notverordnungen ohne vorherige Zustimmung des Reichstags", value: "notv" },
			{ label: "Direkte Ernennung aller Landesparlamente", value: "land" },
		],
		correctValue: "notv",
		selectedValue: "notv",
		explanation: "Artikel 48 erlaubte Notverordnungen zur Wiederherstellung der Sicherheit — später missbraucht zur Umgehung des Parlaments.",
		confidence: 90,
		askTs: minsAgo(90),
		answerTs: minsAgo(87),
	});
	const [amiG2A, amiG2R] = quizStepMessages({
		prefix: "ami_g2",
		nodeId: "krisenjahr-1923",
		introText: "Weiter ins Krisenjahr 1923.",
		question: "Was löste 1923 die Hyperinflation wesentlich aus?",
		options: [
			{ label: "Finanzierung des passiven Widerstands im Ruhrkampf über die Notenpresse", value: "ruhr" },
			{ label: "Einführung der Rentenmark", value: "renten" },
		],
		correctValue: "ruhr",
		selectedValue: "ruhr",
		explanation: "Die staatliche Lohnfortzahlung im Ruhrkampf wurde durch massives Gelddrucken finanziert.",
		confidence: 90,
		askTs: minsAgo(82),
		answerTs: minsAgo(79),
	});
	const [amiG3A, amiG3R] = quizStepMessages({
		prefix: "ami_g3",
		nodeId: "weltwirtschaft-1929",
		introText: "Jetzt zur Weltwirtschaftskrise ab 1929.",
		question: "Warum traf der New Yorker Börsencrash 1929 Deutschland besonders hart?",
		options: [
			{ label: "Wegen des plötzlichen Abzugs kurzfristiger US-Kredite", value: "kredite" },
			{ label: "Weil Deutschland keinen Außenhandel betrieb", value: "no_trade" },
		],
		correctValue: "kredite",
		selectedValue: "kredite",
		explanation: "Deutsche Banken und Betriebe waren stark von amerikanischen Krediten abhängig.",
		confidence: 90,
		askTs: minsAgo(74),
		answerTs: minsAgo(71),
	});

	const chatAminaGesch: ChatRecord = {
		id: "chat_demo_amina_gesch",
		title: "Weimarer Republik: Krisen & Scheitern — Amina Kaya",
		createdAt: new Date(minsAgo(95)).toISOString(),
		updatedAt: new Date(minsAgo(70)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: weimarTree,
		messages: [
			userMsg("msg_ami_g_u1", "Ich möchte verstehen, warum die Weimarer Demokratie 1930–1933 zerbrach.", minsAgo(95)),
			amiG1A,
			amiG1R,
			amiG2A,
			amiG2R,
			amiG3A,
			amiG3R,
			assistantTextMsg("msg_ami_g_end", "Sehr präzise Analyse! Als Nächstes untersuchen wir die Präsidialkabinette.", minsAgo(70)),
		],
	};

	// --- Chat 8: Jonas Lindner — Biologie Fotosynthese (STRUGGLING: low_confidence + dismissed_questions) ---
	const [jonB1A, jonB1R] = quizStepMessages({
		prefix: "jon_b1",
		nodeId: "chloroplast-bau",
		introText: "Schauen wir uns zuerst die Räume im Chloroplasten an.",
		question: "Wie heißt die Grundsubstanz des Chloroplasten, in der der Calvin-Zyklus abläuft?",
		options: [
			{ label: "Stroma", value: "stroma" },
			{ label: "Cytoplasma", value: "cyto" },
			{ label: "Zellwand", value: "wand" },
		],
		correctValue: "stroma",
		selectedValue: "stroma",
		explanation: "Der lichtunabhängige Calvin-Zyklus findet im Stroma statt.",
		confidence: 30,
		thinking: "Ich bin mir total unsicher und habe eher geraten.",
		askTs: minsAgo(50),
		answerTs: minsAgo(47),
	});
	const [jonB2A, jonB2R] = quizStepMessages({
		prefix: "jon_b2",
		nodeId: "lichtreaktion",
		introText: "Nun zur Lichtreaktion an den Thylakoiden.",
		question: "Welche energiereichen Zwischenprodukte entstehen in der Lichtreaktion?",
		options: [
			{ label: "ATP und NADPH", value: "atp" },
			{ label: "Glucose und Stärke", value: "gluc" },
		],
		correctValue: "atp",
		explanation: "Die Lichtreaktion lädt ATP und NADPH auf.",
		dismissed: true,
		askTs: minsAgo(42),
		answerTs: minsAgo(40),
	});
	const [jonB3A, jonB3R] = quizStepMessages({
		prefix: "jon_b3",
		nodeId: "lichtreaktion",
		introText: "Kein Problem — versuchen wir eine einfachere Frage zur Rolle des Lichts und der Dunkelreaktion.",
		question: "Läuft die sogenannte Dunkelreaktion (Calvin-Zyklus) nur nachts im Dunkeln ab?",
		options: [
			{ label: "Nein, sie ist lichtunabhängig und läuft auch tagsüber ab", value: "tag" },
			{ label: "Ja, sie funktioniert ausschließlich bei Dunkelheit", value: "nacht" },
		],
		correctValue: "tag",
		selectedValue: "nacht",
		explanation: "Der Calvin-Zyklus benötigt kein direktes Licht, aber ATP/NADPH aus der Lichtreaktion — er läuft daher vor allem tagsüber.",
		confidence: 0,
		thinking: "Ich verstehe nicht, warum es Dunkelreaktion heißt, wenn es tagsüber passiert.",
		askTs: minsAgo(35),
		answerTs: minsAgo(32),
	});
	const [jonB4A, jonB4R] = quizStepMessages({
		prefix: "jon_b4",
		nodeId: "calvin-zyklus",
		introText: "Schauen wir noch kurz auf den Ausgangsstoff im Calvin-Zyklus.",
		question: "Welches Gas wird im Calvin-Zyklus zu Glucose gebunden?",
		options: [
			{ label: "CO₂", value: "co2" },
			{ label: "O₂", value: "o2" },
		],
		correctValue: "co2",
		explanation: "Im Calvin-Zyklus wird Kohlenstoffdioxid fixiert.",
		dismissed: true,
		askTs: minsAgo(27),
		answerTs: minsAgo(25),
	});

	const chatJonasBio: ChatRecord = {
		id: "chat_demo_jonas_bio",
		title: "Fotosynthese: Licht- und Dunkelreaktion — Jonas Lindner",
		createdAt: new Date(minsAgo(52)).toISOString(),
		updatedAt: new Date(minsAgo(24)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: bioFotoTree,
		messages: [
			userMsg("msg_jon_b_u1", "Ich finde Fotosynthese ziemlich verwirrend, besonders Licht- und Dunkelreaktion.", minsAgo(52)),
			jonB1A,
			jonB1R,
			jonB2A,
			jonB2R,
			jonB3A,
			jonB3R,
			jonB4A,
			jonB4R,
			assistantTextMsg("msg_jon_b_end", "Alles gut — lass uns die beiden Phasen wie einen Akku (aufladen vs. entladen) Schritt für Schritt ordnen.", minsAgo(24)),
		],
	};

	// --- Chat 9: Klara Hofstetter — Mathematik (healthy in_progress) ---
	const [klaM1A, klaM1R] = quizStepMessages({
		prefix: "kla_m1",
		nodeId: "normalparabel",
		introText: "Beginnen wir mit der Normalparabel.",
		question: "Ist die Normalparabel f(x) = x² nach oben oder nach unten geöffnet?",
		options: [
			{ label: "Nach oben geöffnet", value: "up" },
			{ label: "Nach unten geöffnet", value: "down" },
		],
		correctValue: "up",
		selectedValue: "up",
		explanation: "Der Faktor a = +1 > 0 öffnet die Parabel nach oben.",
		confidence: 90,
		askTs: minsAgo(140),
		answerTs: minsAgo(137),
	});
	const [klaM2A, klaM2R] = quizStepMessages({
		prefix: "kla_m2",
		nodeId: "scheitelpunkt-vorzeichen",
		introText: "Verschieben wir die Parabel nach rechts und unten.",
		question: "Wo liegt der Scheitelpunkt von f(x) = (x - 4)² - 3?",
		options: [
			{ label: "S(4 | -3)", value: "s4m3" },
			{ label: "S(-4 | -3)", value: "sm4m3" },
		],
		correctValue: "s4m3",
		selectedValue: "s4m3",
		explanation: "Für x = 4 ist (x - 4) = 0, also S(4 | -3).",
		confidence: 90,
		askTs: minsAgo(132),
		answerTs: minsAgo(129),
	});

	const chatKlaraMathe: ChatRecord = {
		id: "chat_demo_klara_mathe",
		title: "Quadratische Funktionen & Scheitelpunktform — Klara Hofstetter",
		createdAt: new Date(minsAgo(145)).toISOString(),
		updatedAt: new Date(minsAgo(128)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: matheTree,
		messages: [
			userMsg("msg_kla_m_u1", "Ich möchte die Parabelverschiebungen wiederholen.", minsAgo(145)),
			klaM1A,
			klaM1R,
			klaM2A,
			klaM2R,
			assistantTextMsg("msg_kla_m_end", "Sehr sicher! Im nächsten Schritt untersuchen wir den Streckfaktor a.", minsAgo(128)),
		],
	};

	// --- Chat 10: Klara Hofstetter — Geschichte Industrialisierung (COMPLETED) ---
	const [klaG1A, klaG1R] = quizStepMessages({
		prefix: "kla_g1",
		nodeId: "leitsektoren",
		introText: "Blicken wir auf den Beginn der Industrialisierung in Deutschland.",
		question: "Welcher Verkehrs- und Wirtschaftszweig war der wichtigste Leitsektor der Industrialisierung in Deutschland?",
		options: [
			{ label: "Der Eisenbahnbau", value: "bahn" },
			{ label: "Die Segelschifffahrt", value: "segel" },
		],
		correctValue: "bahn",
		selectedValue: "bahn",
		explanation: "Der Eisenbahnbau zog Kohlebergbau, Stahlindustrie und Maschinenbau nach sich.",
		confidence: 90,
		askTs: minsAgo(360),
		answerTs: minsAgo(357),
	});
	const [klaG2A, klaG2R] = quizStepMessages({
		prefix: "kla_g2",
		nodeId: "soziale-frage",
		introText: "Welche gesellschaftlichen Folgen hatte die Fabrikarbeit?",
		question: "Was bezeichnet der historische Begriff „Soziale Frage“ im 19. Jahrhundert?",
		options: [
			{ label: "Die soziale Notlage und Verelendung der Industriearbeiterschaft", value: "not" },
			{ label: "Die Frage nach der Thronfolge im Kaiserreich", value: "thron" },
		],
		correctValue: "not",
		selectedValue: "not",
		explanation: "Niedrige Löhne, lange Arbeitszeiten, Wohnungsnot und fehlende Absicherung prägten die Soziale Frage.",
		confidence: 90,
		askTs: minsAgo(352),
		answerTs: minsAgo(349),
	});
	const [klaG3A, klaG3R] = quizStepMessages({
		prefix: "kla_g3",
		nodeId: "loesungsansaetze",
		introText: "Abschließend zu den politischen Reaktionen.",
		question: "Welches Doppelziel verfolgte Bismarck mit seiner Sozialgesetzgebung ab 1883?",
		options: [
			{ label: "Soziale Absicherung der Arbeiter und Schwächung der Sozialdemokratie", value: "doppel" },
			{ label: "Abschaffung aller Fabriken in Preußen", value: "absch" },
		],
		correctValue: "doppel",
		selectedValue: "doppel",
		explanation: "Zuckerbrot (Versicherungen) und Peitsche (Sozialistengesetze) sollten die Arbeiterschaft an den Staat binden.",
		confidence: 90,
		askTs: minsAgo(344),
		answerTs: minsAgo(341),
	});

	const chatKlaraGesch: ChatRecord = {
		id: "chat_demo_klara_gesch",
		title: "Industrielle Revolution & Soziale Frage — Klara Hofstetter",
		createdAt: new Date(minsAgo(365)).toISOString(),
		updatedAt: new Date(minsAgo(340)).toISOString(),
		version: CURRENT_CHAT_VERSION,
		tree: indTree,
		messages: [
			userMsg("msg_kla_g_u1", "Ich möchte die Industrielle Revolution und die Soziale Frage durcharbeiten.", minsAgo(365)),
			klaG1A,
			klaG1R,
			klaG2A,
			klaG2R,
			klaG3A,
			klaG3R,
			assistantTextMsg("msg_kla_g_end", "Ausgezeichnet! Du hast die Zusammenhänge sicher herausgearbeitet.", minsAgo(340)),
		],
	};

	const demoChats: ChatRecord[] = [
		chatMiaMathe,
		chatMiaBio,
		chatLukasPhysik,
		chatLukasMathe,
		chatAminaMathe,
		chatAminaBio,
		chatAminaGesch,
		chatJonasBio,
		chatKlaraMathe,
		chatKlaraGesch,
	];

	// 6. Session links
	const sessionLinks: Record<string, SessionSchoolLink> = {
		chat_demo_mia_mathe: {
			chatId: "chat_demo_mia_mathe",
			studentId: "stu_mia",
			topicId: "top_mathe_quad",
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatMiaMathe.createdAt,
		},
		chat_demo_mia_bio: {
			chatId: "chat_demo_mia_bio",
			studentId: "stu_mia",
			topicId: "top_bio_foto",
			subjectId: "subj_bio",
			mode: "teach",
			startedAt: chatMiaBio.createdAt,
		},
		chat_demo_lukas_physik: {
			chatId: "chat_demo_lukas_physik",
			studentId: "stu_lukas",
			topicId: "top_physik_newton",
			subjectId: "subj_physik",
			mode: "teach",
			startedAt: chatLukasPhysik.createdAt,
		},
		chat_demo_lukas_mathe: {
			chatId: "chat_demo_lukas_mathe",
			studentId: "stu_lukas",
			topicId: "top_mathe_quad",
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatLukasMathe.createdAt,
		},
		chat_demo_amina_mathe: {
			chatId: "chat_demo_amina_mathe",
			studentId: "stu_amina",
			topicId: "top_mathe_quad",
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatAminaMathe.createdAt,
		},
		chat_demo_amina_bio: {
			chatId: "chat_demo_amina_bio",
			studentId: "stu_amina",
			topicId: "top_bio_zell",
			subjectId: "subj_bio",
			mode: "teach",
			startedAt: chatAminaBio.createdAt,
		},
		chat_demo_amina_gesch: {
			chatId: "chat_demo_amina_gesch",
			studentId: "stu_amina",
			topicId: "top_gesch_weimar",
			subjectId: "subj_geschichte",
			mode: "teach",
			startedAt: chatAminaGesch.createdAt,
		},
		chat_demo_jonas_bio: {
			chatId: "chat_demo_jonas_bio",
			studentId: "stu_jonas",
			topicId: "top_bio_foto",
			subjectId: "subj_bio",
			mode: "teach",
			startedAt: chatJonasBio.createdAt,
		},
		chat_demo_klara_mathe: {
			chatId: "chat_demo_klara_mathe",
			studentId: "stu_klara",
			topicId: "top_mathe_quad",
			subjectId: "subj_mathe",
			mode: "teach",
			startedAt: chatKlaraMathe.createdAt,
		},
		chat_demo_klara_gesch: {
			chatId: "chat_demo_klara_gesch",
			studentId: "stu_klara",
			topicId: "top_gesch_ind",
			subjectId: "subj_geschichte",
			mode: "teach",
			startedAt: chatKlaraGesch.createdAt,
		},
	};

	// 7. Derive real alerts from the seeded sessions via analyzeSessionStruggle
	const studentById = new Map(students.map((s) => [s.id, s]));
	const topicById = new Map(topics.map((t) => [t.id, t]));
	const alerts: TeacherAlert[] = [];

	for (const chat of demoChats) {
		const link = sessionLinks[chat.id];
		if (!link) continue;
		const student = studentById.get(link.studentId);
		const topic = topicById.get(link.topicId);
		const analysis = analyzeSessionStruggle({
			record: chat,
			topic,
			student,
			config: DEFAULT_ALERT_HOOK_CONFIG,
			nowMs,
		});
		if (!analysis) continue;
		alerts.push({
			id: `alert_demo_${link.studentId}_${link.topicId}`,
			studentId: link.studentId,
			topicId: link.topicId,
			subjectId: link.subjectId,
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

	// 8. Knowledge Graph Seed: 24 interconnected German propositions + 18 reasoning chains
	const demoGraphNodes: GraphNode[] = [
		// Mathematik (6 nodes)
		{
			id: "n_demo_m1",
			name: "Normalparabel",
			statement: "Die Normalparabel f(x) = x² ist achsensymmetrisch zur y-Achse und hat ihr Minimum im Scheitelpunkt S(0|0).",
			aliases: ["f(x) = x²", "Symmetrie der Normalparabel"],
			createdAt: hoursAgoIso(6),
			provenance: [
				{ chatId: "chat_demo_amina_mathe", messageId: "msg_ami_m1_a" },
				{ chatId: "chat_demo_mia_mathe", messageId: "msg_mia_m1_a" },
			],
		},
		{
			id: "n_demo_m2",
			name: "Scheitelpunktform",
			statement: "In der Scheitelpunktform f(x) = a(x - d)² + e liegt der Scheitelpunkt unmittelbar bei S(d|e).",
			aliases: ["Scheitelpunkt ablesen", "f(x) = a(x-d)² + e"],
			createdAt: hoursAgoIso(6),
			provenance: [
				{ chatId: "chat_demo_amina_mathe", messageId: "msg_ami_m2_a" },
				{ chatId: "chat_demo_klara_mathe", messageId: "msg_kla_m2_a" },
			],
		},
		{
			id: "n_demo_m3",
			name: "Vorzeichenwechsel bei d",
			statement: "Weil der quadratische Term (x - d)² genau für x = d null wird, verschiebt (x - d)² die Parabel für d > 0 nach rechts.",
			aliases: ["Nullstelle der Klammer", "Verschiebung in x-Richtung"],
			createdAt: hoursAgoIso(5),
			provenance: [
				{ chatId: "chat_demo_mia_mathe", messageId: "msg_mia_m2_a" },
				{ chatId: "chat_demo_lukas_mathe", messageId: "msg_luk_m2_a" },
			],
		},
		{
			id: "n_demo_m4",
			name: "Streckfaktor a",
			statement: "Der Parameter a bestimmt die Öffnungsrichtung (a > 0 nach oben, a < 0 nach unten) und die Form (|a| > 1 schmaler, 0 < |a| < 1 breiter).",
			aliases: ["Streckung und Stauchung", "Öffnungsrichtung"],
			createdAt: hoursAgoIso(5),
			provenance: [
				{ chatId: "chat_demo_amina_mathe", messageId: "msg_ami_m3_a" },
				{ chatId: "chat_demo_lukas_mathe", messageId: "msg_luk_m3_a" },
			],
		},
		{
			id: "n_demo_m5",
			name: "Quadratische Ergänzung",
			statement: "Durch Addition und Subtraktion von (p/2)² wird x² + px + q mit der binomischen Formel in die Scheitelpunktform überführt.",
			aliases: ["Binomische Ergänzung", "Normalform umformen"],
			createdAt: hoursAgoIso(5),
			provenance: [{ chatId: "chat_demo_amina_mathe", messageId: "msg_ami_m4_a" }],
		},
		{
			id: "n_demo_m6",
			name: "Diskriminante & Nullstellen",
			statement: "Die Lage des Scheitelpunkts relativ zur x-Achse und die Öffnungsrichtung bestimmen, ob eine quadratische Funktion 0, 1 oder 2 Nullstellen besitzt.",
			aliases: ["Nullstellenanzahl einer Parabel"],
			createdAt: hoursAgoIso(4),
			provenance: [{ chatId: "chat_demo_amina_mathe", messageId: "msg_ami_m4_a" }],
		},

		// Physik (6 nodes)
		{
			id: "n_demo_p1",
			name: "Trägheitsgesetz",
			statement: "Ein Körper verharrt in Ruhe oder geradlinig-gleichförmiger Bewegung, solange keine resultierende äußere Kraft auf ihn wirkt.",
			aliases: ["1. Newtonsches Axiom", "Kräftefreie Bewegung"],
			createdAt: hoursAgoIso(3),
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "msg_luk_p1_a" }],
		},
		{
			id: "n_demo_p2",
			name: "Resultierende Kraft",
			statement: "Die resultierende Kraft F_res ist die vektorielle Summe aller Kräfte, die gemeinsam auf denselben Körper einwirken.",
			aliases: ["Gesamtkraft", "Kräfteaddition"],
			createdAt: hoursAgoIso(3),
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "msg_luk_p2_a" }],
		},
		{
			id: "n_demo_p3",
			name: "Kräftegleichgewicht",
			statement: "Greifen an einem einzigen Körper entgegengesetzte Kräfte gleicher Größe an, gilt F_res = 0 N und der Bewegungszustand bleibt unverändert.",
			aliases: ["Gleichgewicht am Körper"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "msg_luk_p2_a" }],
		},
		{
			id: "n_demo_p4",
			name: "Dynamisches Grundgesetz",
			statement: "Eine von null verschiedene resultierende Kraft beschleunigt einen Körper der Masse m gemäß F_res = m · a in Kraftrichtung.",
			aliases: ["2. Newtonsches Gesetz", "F = m * a"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "msg_luk_p_end" }],
		},
		{
			id: "n_demo_p5",
			name: "Wechselwirkungsprinzip",
			statement: "Übt Körper A eine Kraft auf Körper B aus, so übt Körper B gleichzeitig eine gleich große, entgegengesetzte Gegenkraft auf Körper A aus.",
			aliases: ["3. Newtonsches Gesetz", "Actio = Reactio"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "msg_luk_p2_a" }],
		},
		{
			id: "n_demo_p6",
			name: "Reibungskraft im Alltag",
			statement: "Bei konstanter Fahrgeschwindigkeit hebt die Antriebskraft die entgegenwirkenden Reibungs- und Luftwiderstandskräfte exakt auf.",
			aliases: ["Gleichförmige Fahrt mit Reibung"],
			createdAt: hoursAgoIso(1),
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "msg_luk_p1_a" }],
		},

		// Biologie (6 nodes)
		{
			id: "n_demo_b1",
			name: "Thylakoid & Stroma",
			statement: "Der Chloroplast trennt die Fotosynthese räumlich in die lichtabhängige Reaktion an den Thylakoidmembranen und den Calvin-Zyklus im Stroma.",
			aliases: ["Kompartimentierung im Chloroplasten"],
			createdAt: hoursAgoIso(4),
			provenance: [
				{ chatId: "chat_demo_mia_bio", messageId: "msg_mia_b1_a" },
				{ chatId: "chat_demo_jonas_bio", messageId: "msg_jon_b1_a" },
			],
		},
		{
			id: "n_demo_b2",
			name: "Fotolyse des Wassers",
			statement: "In der Lichtreaktion wird Wasser mithilfe von Lichtenergie gespalten; der dabei freigesetzte Sauerstoff entstammt vollständig dem H₂O.",
			aliases: ["Wasserspaltung", "Herkunft von O₂"],
			createdAt: hoursAgoIso(4),
			provenance: [{ chatId: "chat_demo_mia_bio", messageId: "msg_mia_b2_a" }],
		},
		{
			id: "n_demo_b3",
			name: "Energiekopplung ATP/NADPH",
			statement: "ATP und NADPH speichern die in der Lichtreaktion gewonnene Energie und Reduktionskraft für den anschließenden Aufbau von Glucose.",
			aliases: ["Lichtreaktionsprodukte", "Akku-Prinzip"],
			createdAt: hoursAgoIso(3),
			provenance: [
				{ chatId: "chat_demo_mia_bio", messageId: "msg_mia_b3_a" },
				{ chatId: "chat_demo_jonas_bio", messageId: "msg_jon_b2_a" },
			],
		},
		{
			id: "n_demo_b4",
			name: "Calvin-Zyklus",
			statement: "Im lichtunabhängigen Calvin-Zyklus wird CO₂ unter Verbrauch von ATP und NADPH im Stroma zu Glucose reduziert.",
			aliases: ["Dunkelreaktion", "CO₂-Fixierung"],
			createdAt: hoursAgoIso(3),
			provenance: [
				{ chatId: "chat_demo_mia_bio", messageId: "msg_mia_b3_a" },
				{ chatId: "chat_demo_jonas_bio", messageId: "msg_jon_b3_a" },
			],
		},
		{
			id: "n_demo_b5",
			name: "Glykolyse & Citratzyklus",
			statement: "Die Zellatmung zerlegt Glucose zunächst im Cytoplasma (Glykolyse) und oxidiert die Bruchstücke in der Mitochondrienmatrix (Citratzyklus) zu CO₂.",
			aliases: ["Glucoseabbau"],
			createdAt: hoursAgoIso(7),
			provenance: [{ chatId: "chat_demo_amina_bio", messageId: "msg_ami_b1_a" }],
		},
		{
			id: "n_demo_b6",
			name: "Atmungskette & ATP-Synthase",
			statement: "An der inneren Mitochondrienmembran treibt ein durch Elektronenübertragung aufgebauter Protonengradient die ATP-Synthase an und liefert den Hauptteil des zellulären ATP.",
			aliases: ["Oxidative Phosphorylierung", "ATP-Ausbeute"],
			createdAt: hoursAgoIso(7),
			provenance: [{ chatId: "chat_demo_amina_bio", messageId: "msg_ami_b3_a" }],
		},

		// Geschichte (6 nodes)
		{
			id: "n_demo_g1",
			name: "Artikel 48 (Notverordnung)",
			statement: "Artikel 48 der Weimarer Reichsverfassung ermächtigte den Reichspräsidenten zu Notverordnungen und Grundrechtseinschränkungen ohne vorherigen Parlamentsbeschluss.",
			aliases: ["Notverordnungsparagraph"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_amina_gesch", messageId: "msg_ami_g1_a" }],
		},
		{
			id: "n_demo_g2",
			name: "Krisenjahr 1923",
			statement: "Die Finanzierung des Ruhrkampfes über die Notenpresse löste 1923 eine Hyperinflation aus, die Ersparnisse vernichtete und das Vertrauen in die Republik erschütterte.",
			aliases: ["Hyperinflation 1923", "Ruhrkampf"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_amina_gesch", messageId: "msg_ami_g2_a" }],
		},
		{
			id: "n_demo_g3",
			name: "Weltwirtschaftskrise 1929",
			statement: "Der Abzug kurzfristiger US-Kredite nach dem Börsencrash 1929 führte in Deutschland zu Massenarbeitslosigkeit und dem Zerbrechen der Großen Koalition.",
			aliases: ["Schwarzer Freitag 1929", "Kreditabzug"],
			createdAt: hoursAgoIso(2),
			provenance: [{ chatId: "chat_demo_amina_gesch", messageId: "msg_ami_g3_a" }],
		},
		{
			id: "n_demo_g4",
			name: "Erosion des Parlamentarismus",
			statement: "Durch das Regieren mit Präsidialkabinetten auf Basis von Artikel 48 wurde der Reichstag ab 1930 faktisch entmachtet und antidemokratischen Kräften der Weg geebnet.",
			aliases: ["Präsidialkabinette 1930–1933"],
			createdAt: hoursAgoIso(1),
			provenance: [{ chatId: "chat_demo_amina_gesch", messageId: "msg_ami_g_end" }],
		},
		{
			id: "n_demo_g5",
			name: "Eisenbahn als Leitsektor",
			statement: "Der Ausbau des Eisenbahnnetzes trieb in Deutschland Kohlebergbau, Stahlproduktion und Maschinenbau wechselseitig an und beschleunigte die Industrialisierung.",
			aliases: ["Leitsektor Eisenbahn"],
			createdAt: hoursAgoIso(6),
			provenance: [{ chatId: "chat_demo_klara_gesch", messageId: "msg_kla_g1_a" }],
		},
		{
			id: "n_demo_g6",
			name: "Soziale Frage & Doppelstrategie",
			statement: "Die soziale Not der Fabrikarbeiterschaft führte zu Arbeiterbewegung und Bismarcks Sozialgesetzgebung, die Absicherung mit der Bekämpfung der Sozialdemokratie verband.",
			aliases: ["Bismarcksche Sozialgesetze", "Zuckerbrot und Peitsche"],
			createdAt: hoursAgoIso(6),
			provenance: [
				{ chatId: "chat_demo_klara_gesch", messageId: "msg_kla_g2_a" },
				{ chatId: "chat_demo_klara_gesch", messageId: "msg_kla_g3_a" },
			],
		},
	];

	const demoGraphChains: GraphChain[] = [
		// Mathematik chains (5)
		{
			id: "arg_demo_m1",
			premises: ["n_demo_m1"],
			conclusion: "n_demo_m2",
			provenance: [{ chatId: "chat_demo_amina_mathe", messageId: "" }],
			createdAt: hoursAgoIso(6),
		},
		{
			id: "arg_demo_m2",
			premises: ["n_demo_m3"],
			conclusion: "n_demo_m2",
			provenance: [{ chatId: "chat_demo_mia_mathe", messageId: "" }],
			createdAt: hoursAgoIso(5),
		},
		{
			id: "arg_demo_m3",
			premises: ["n_demo_m1", "n_demo_m4"],
			conclusion: "n_demo_m2",
			provenance: [{ chatId: "chat_demo_lukas_mathe", messageId: "" }],
			createdAt: hoursAgoIso(5),
		},
		{
			id: "arg_demo_m4",
			premises: ["n_demo_m5"],
			conclusion: "n_demo_m2",
			provenance: [{ chatId: "chat_demo_amina_mathe", messageId: "" }],
			createdAt: hoursAgoIso(5),
		},
		{
			id: "arg_demo_m5",
			premises: ["n_demo_m2", "n_demo_m4"],
			conclusion: "n_demo_m6",
			provenance: [{ chatId: "chat_demo_amina_mathe", messageId: "" }],
			createdAt: hoursAgoIso(4),
		},

		// Physik chains (5)
		{
			id: "arg_demo_p1",
			premises: ["n_demo_p1", "n_demo_p2"],
			conclusion: "n_demo_p3",
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "" }],
			createdAt: hoursAgoIso(3),
		},
		{
			id: "arg_demo_p2",
			premises: ["n_demo_p2"],
			conclusion: "n_demo_p4",
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "" }],
			createdAt: hoursAgoIso(2),
		},
		{
			id: "arg_demo_p3",
			premises: ["n_demo_p3"],
			conclusion: "n_demo_p6",
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "" }],
			createdAt: hoursAgoIso(1),
		},
		{
			id: "arg_demo_p4",
			premises: ["n_demo_p1"],
			conclusion: "n_demo_p6",
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "" }],
			createdAt: hoursAgoIso(1),
		},
		{
			id: "arg_demo_p5",
			premises: ["n_demo_p3", "n_demo_p5"],
			conclusion: "n_demo_p4",
			provenance: [{ chatId: "chat_demo_lukas_physik", messageId: "" }],
			createdAt: hoursAgoIso(1),
		},

		// Biologie chains (4)
		{
			id: "arg_demo_b1",
			premises: ["n_demo_b1", "n_demo_b2"],
			conclusion: "n_demo_b3",
			provenance: [{ chatId: "chat_demo_mia_bio", messageId: "" }],
			createdAt: hoursAgoIso(4),
		},
		{
			id: "arg_demo_b2",
			premises: ["n_demo_b1", "n_demo_b3"],
			conclusion: "n_demo_b4",
			provenance: [{ chatId: "chat_demo_mia_bio", messageId: "" }],
			createdAt: hoursAgoIso(3),
		},
		{
			id: "arg_demo_b3",
			premises: ["n_demo_b4"],
			conclusion: "n_demo_b5",
			provenance: [{ chatId: "chat_demo_amina_bio", messageId: "" }],
			createdAt: hoursAgoIso(3),
		},
		{
			id: "arg_demo_b4",
			premises: ["n_demo_b5"],
			conclusion: "n_demo_b6",
			provenance: [{ chatId: "chat_demo_amina_bio", messageId: "" }],
			createdAt: hoursAgoIso(3),
		},

		// Geschichte chains (4)
		{
			id: "arg_demo_g1",
			premises: ["n_demo_g1", "n_demo_g3"],
			conclusion: "n_demo_g4",
			provenance: [{ chatId: "chat_demo_amina_gesch", messageId: "" }],
			createdAt: hoursAgoIso(2),
		},
		{
			id: "arg_demo_g2",
			premises: ["n_demo_g2"],
			conclusion: "n_demo_g4",
			provenance: [{ chatId: "chat_demo_amina_gesch", messageId: "" }],
			createdAt: hoursAgoIso(2),
		},
		{
			id: "arg_demo_g3",
			premises: ["n_demo_g5"],
			conclusion: "n_demo_g6",
			provenance: [{ chatId: "chat_demo_klara_gesch", messageId: "" }],
			createdAt: hoursAgoIso(6),
		},
		{
			id: "arg_demo_g4",
			premises: ["n_demo_g6", "n_demo_g3"],
			conclusion: "n_demo_g4",
			provenance: [{ chatId: "chat_demo_amina_gesch", messageId: "" }],
			createdAt: hoursAgoIso(1),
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
		activeClassId: schoolClass.id,
		activeStudentId: "stu_mia",
		classes: [schoolClass],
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

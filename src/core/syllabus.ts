/**
 * Swiss Syllabus Catalog (Lehrplan 21) — pure, browser-safe syllabus presets.
 *
 * Teachers choose a syllabus for any class (default demo: Swiss 4th Grade
 * Primarschule — Lehrplan 21, Zyklus 2) and assign individual syllabus topics
 * to each student. Every topic ships with concrete mastery goals, hidden
 * teacher guidance, interactive visual IDs, and kid-friendly open questions
 * students can click to ask the AI tutor directly.
 */

import type {
	CurriculumGoal,
	CurriculumTopic,
	SchoolSubject,
	TeacherGuidance,
	TopicDifficulty,
	TopicReleaseStatus,
} from "./school.ts";

export interface SyllabusTopicTemplate {
	/** Stable template key (also used for prerequisite references within the preset). */
	slug: string;
	subjectId: string;
	order: number;
	title: string;
	/** Lehrplan 21 competence area label (e.g. "MA.1 · Zahl und Variable"). */
	category: string;
	description: string;
	estimatedMinutes: number;
	difficulty: TopicDifficulty;
	/** Prerequisite template slugs within the same syllabus. */
	prerequisiteSlugs: string[];
	releaseStatus: TopicReleaseStatus;
	teacherGuidance: TeacherGuidance;
	goals: CurriculumGoal[];
	requiredGoalsToPass: number;
	visualIds: string[];
	/** Guided open questions students can click to ask the AI tutor. */
	openQuestions: string[];
}

export interface SyllabusPreset {
	id: string;
	name: string;
	shortLabel: string;
	region: string;
	gradeLevel: string;
	cycle: string;
	description: string;
	subjects: SchoolSubject[];
	topics: SyllabusTopicTemplate[];
}

// ─── Shared Swiss Lehrplan 21 Subject Definitions ───────────────────────────

export const LP21_PRIMARY_SUBJECTS: readonly SchoolSubject[] = [
	{
		id: "subj_mathe",
		name: "Mathematik",
		shortCode: "MA",
		hue: 184,
		icon: "sigma",
		folderId: "folder_subj_mathe",
		description: "Zahl und Variable, Form und Raum sowie Grössen, Funktionen und Daten (LP21 Zyklus 2).",
	},
	{
		id: "subj_deutsch",
		name: "Deutsch",
		shortCode: "DE",
		hue: 26,
		icon: "book-open",
		folderId: "folder_subj_deutsch",
		description: "Lesen, Sachtexte erschliessen, Wortarten erkennen und eigene Texte planen (LP21 Zyklus 2).",
	},
	{
		id: "subj_nmg",
		name: "Natur, Mensch, Gesellschaft",
		shortCode: "NMG",
		hue: 156,
		icon: "leaf",
		folderId: "folder_subj_nmg",
		description: "Naturphänomene, Lebensräume, Kartenverständnis und Alltagstechnik entdecken (LP21 Zyklus 2).",
	},
	{
		id: "subj_mi",
		name: "Medien & Informatik",
		shortCode: "MI",
		hue: 274,
		icon: "cpu",
		folderId: "folder_subj_mi",
		description: "Algorithmen im Alltag, klare Schrittfolgen und bewusster Umgang mit Medien (LP21 Zyklus 2).",
	},
];

// ─── Swiss 4th Grade Syllabus (Lehrplan 21 — 4. Klasse Primarschule) ────────

const LP21_CH_4_TOPICS: SyllabusTopicTemplate[] = [
	// ── Mathematik (5 Themen) ──
	{
		slug: "ma_zahlen",
		subjectId: "subj_mathe",
		order: 1,
		title: "Zahlenraum bis 1'000'000",
		category: "MA.1 · Zahl und Variable",
		description:
			"Entdecke grosse Zahlen bis zur Million: Stellenwerte verstehen, Zahlen am Zahlenstrahl einordnen und geschickt runden.",
		estimatedMinutes: 25,
		difficulty: "basis",
		prerequisiteSlugs: [],
		releaseStatus: "recommended",
		teacherGuidance: {
			learningObjectives: [
				"Zahlen bis 1'000'000 in der Stellenwerttafel lesen und darstellen",
				"Nachbarzehner, Nachbarhunderter und Nachbartausender sicher bestimmen",
				"Grosse Zahlen am Zahlenstrahl vergleichen und sinnvoll runden",
			],
			keyConcepts: ["Stellenwerttafel", "Zehntausender", "Hunderttausender", "Zahlenstrahl", "Runden"],
			commonMisconceptions: [
				"Nullen im Inneren grosser Zahlen werden beim Schreiben ausgelassen (z. B. 40'502 als 4'52 geschrieben)",
				"Beim Runden wird die falsche Prüfstelle betrachtet (Einer statt Hunderter beim Runden auf Tausender)",
			],
			pedagogicalHints:
				"Arbeite mit der Stellenwerttafel (HT · ZT · T · H · Z · E) und Schweizer Tausender-Apostroph (1'000'000). Frage zuerst: Welche Stelle verändert sich, wenn wir +10'000 rechnen?",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_ma_zahlen_1",
				title: "Stellenwerte bis 1'000'000 benennen",
				description: "Jede Ziffer in der Stellenwerttafel (E, Z, H, T, ZT, HT) sicher zuordnen.",
				masteryCriteria: "Nennt den Wert jeder Ziffer und schreibt diktierte Zahlen mit Nullen korrekt.",
			},
			{
				id: "g_ma_zahlen_2",
				title: "Zahlen am Zahlenstrahl ordnen",
				description: "Grosse Zahlen vergleichen (<, >, =) und auf dem Rechenstrich eintragen.",
				masteryCriteria: "Bestimmt Nachbartausender und ordnet vier sechsstellige Zahlen der Grösse nach.",
			},
			{
				id: "g_ma_zahlen_3",
				title: "Auf Tausender und Zehntausender runden",
				description: "Rundungsregel (0–4 abrunden, 5–9 aufrunden) an der richtigen Stelle anwenden.",
				masteryCriteria: "Rundet Alltagsangaben (Einwohnerzahlen, Bergeshöhen) ohne Stellenverwechslung.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_ref_zahlenraum"],
		openQuestions: [
			"Warum brauchen wir in der Zahl 40'502 die Nullen genau an diesen Stellen?",
			"Wie finde ich schnell heraus, ob 38'490 näher bei 38'000 oder 39'000 liegt?",
			"Wie viele Tausender passen in eine ganze Million?",
			"Warum macht das Tausender-Apostroph wie bei 250'000 das Lesen leichter?",
		],
	},
	{
		slug: "ma_addsub",
		subjectId: "subj_mathe",
		order: 2,
		title: "Schriftliche Addition & Subtraktion",
		category: "MA.1 · Zahl und Variable",
		description:
			"Rechne grosse Plus- und Minusaufgaben sicher untereinander — inklusive Übertrag, Borgen und Überschlagsprüfung.",
		estimatedMinutes: 30,
		difficulty: "mittel",
		prerequisiteSlugs: ["ma_zahlen"],
		releaseStatus: "recommended",
		teacherGuidance: {
			learningObjectives: [
				"Zahlen stellengerecht untereinanderschreiben und schriftlich addieren",
				"Schriftliche Subtraktion mit Übertrag/Borgen über Nullen sicher ausführen",
				"Ergebnisse mit einer Überschlagsrechnung vorab prüfen",
			],
			keyConcepts: ["Stellengerecht", "Übertrag", "Borgen/Entbündeln", "Überschlag", "Gegenprobe"],
			commonMisconceptions: [
				"Bei der Subtraktion wird immer die kleinere von der grösseren Ziffer abgezogen (z. B. 3 - 7 als 4 statt mit Übertrag)",
				"Vergessener Übertrag in der nächsten Spalte oder fehlendes Entbündeln über eine Null hinweg (z. B. 4'002 - 1'568)",
			],
			pedagogicalHints:
				"Lass das Kind zuerst eine grobe Überschlagsrechnung schätzen! Bei Borgen-Fehlern immer mit Geldscheinen (100er in zehn 10er wechseln) veranschaulichen.",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_ma_addsub_1",
				title: "Stellengerecht addieren mit Übertrag",
				description: "Mehrstellige Summanden rechtsbündig schreiben und jeden Übertrag sauber notieren.",
				masteryCriteria: "Löst dreistellige und vierstellige Additionen mit mehrfachem Übertrag fehlerfrei.",
			},
			{
				id: "g_ma_addsub_2",
				title: "Schriftlich subtrahieren mit Borgen",
				description: "Bei kleinerer oberer Ziffer korrekt aus der Nachbarstelle entbündeln.",
				masteryCriteria: "Vermeidet das «immer grösser minus kleiner»-Muster und prüft mit Plus-Gegenprobe.",
			},
			{
				id: "g_ma_addsub_3",
				title: "Über Nullen hinweg subtrahieren",
				description: "Aufgaben wie 4'005 − 1'678 schrittweise und sicher lösen.",
				masteryCriteria: "Erklärt, warum aus einer Null eine 9 wird, wenn weiter links geborgt wird.",
			},
			{
				id: "g_ma_addsub_4",
				title: "Überschlag & Gegenprobe nutzen",
				description: "Ergebnis vor dem Rechnen schätzen und nachher durch Addition prüfen.",
				masteryCriteria: "Erkennt unrealistische Resultate sofort anhand des Überschlags.",
			},
		],
		requiredGoalsToPass: 3,
		visualIds: ["vis_ref_zahlenraum"],
		openQuestions: [
			"Warum darf ich bei 42 − 17 nicht einfach 7 minus 2 rechnen?",
			"Was passiert genau, wenn ich bei 5'003 − 1'428 über zwei Nullen borgen muss?",
			"Wie hilft mir ein schneller Überschlag, Rechenfehler sofort zu bemerken?",
			"Kann ich eine Minusrechnung mit einer Plusrechnung kontrollieren?",
		],
	},
	{
		slug: "ma_muldiv",
		subjectId: "subj_mathe",
		order: 3,
		title: "Schriftliche Multiplikation & Division",
		category: "MA.1 · Zahl und Variable",
		description:
			"Multipliziere grosse Zahlen mit dem Malkreuz oder schriftlich und teile fair mit und ohne Rest.",
		estimatedMinutes: 30,
		difficulty: "erweitert",
		prerequisiteSlugs: ["ma_addsub"],
		releaseStatus: "locked",
		teacherGuidance: {
			learningObjectives: [
				"Zahlen halbschriftlich (Malkreuz) und schriftlich mit einstelligen Faktoren multiplizieren",
				"Schriftliche Division mit einstelligem Divisor inklusive Rest ausführen",
				"Rechenstrategien für Sachaufgaben (z. B. Klassenlager-Kosten) auswählen",
			],
			keyConcepts: ["Malkreuz", "Teilprodukte", "Divisor", "Rest", "Umkehraufgabe"],
			commonMisconceptions: [
				"Übertrag aus der Multiplikation wird vor dem Multiplizieren addiert statt danach",
				"Zwischennull im Quotienten wird vergessen, wenn eine Ziffer kleiner als der Divisor ist",
			],
			pedagogicalHints:
				"Verknüpfe schriftliches Multiplizieren immer kurz mit dem Malkreuz, damit klar bleibt, dass man eigentlich Zehner und Einer getrennt malnimmt.",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "ausgewogen",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_ma_muldiv_1",
				title: "Malkreuz & Teilprodukte verstehen",
				description: "Eine Malaufgabe in Zehner und Einer zerlegen und zusammenrechnen.",
				masteryCriteria: "Berechnet 6 · 348 über Teilprodukte und vergleicht mit dem schriftlichen Weg.",
			},
			{
				id: "g_ma_muldiv_2",
				title: "Schriftlich multiplizieren mit Übertrag",
				description: "Behält den Übertrag im Kopf oder notiert ihn sauber und addiert ihn nach dem Malnehmen.",
				masteryCriteria: "Löst vierstellige Malaufgaben mit einstelligem Faktor sicher.",
			},
			{
				id: "g_ma_muldiv_3",
				title: "Schriftlich dividieren mit und ohne Rest",
				description: "Stelle für Stelle teilen, Rest herunterholen und mit der Umkehraufgabe prüfen.",
				masteryCriteria: "Deutet einen Rest sinnvoll im Kontext (z. B. Busplätze fürs Schulreisli).",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_ref_zahlenraum"],
		openQuestions: [
			"Wie hilft mir das Malkreuz beim schriftlichen Multiplizieren?",
			"Wann addiere ich den Übertrag beim Malnehmen — vor oder nach dem Rechnen?",
			"Was bedeutet ein Rest beim Teilen, zum Beispiel wenn wir 27 Kinder auf 4er-Tische verteilen?",
			"Warum muss ich bei 816 : 4 eine Null ins Ergebnis schreiben?",
		],
	},
	{
		slug: "ma_groessen",
		subjectId: "subj_mathe",
		order: 4,
		title: "Grössen: Längen, Gewichte & Zeit",
		category: "MA.3 · Grössen, Funktionen, Daten",
		description:
			"Rechne mit Metern, Kilometern, Gramm, Kilogramm und Uhrzeiten — perfekt für Schulreise, Backrezepte und Sporttag.",
		estimatedMinutes: 25,
		difficulty: "mittel",
		prerequisiteSlugs: ["ma_zahlen"],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Längen (mm, cm, m, km) und Gewichte (g, kg, t) sicher umwandeln",
				"Zeitspannen und Fahrpläne (SBB-Verbindungen) berechnen",
				"Sinnvolle Vergleichsgrössen aus dem Alltag zum Schätzen nutzen",
			],
			keyConcepts: ["Umrechnungszahl 1000", "Meter & Kilometer", "Gramm & Kilogramm", "Zeitspanne (60 min)"],
			commonMisconceptions: [
				"Zeitspannen werden im Zehnersystem (100 Minuten = 1 Stunde) statt im 60er-System gerechnet",
				"Verwechslung von cm/m (Faktor 100) mit m/km (Faktor 1000)",
			],
			pedagogicalHints:
				"Nutze konkrete Schweizer Alltagsanker: 1 Schokoladentafel = 100 g, 1 Liter Milch ≈ 1 kg, SBB-Zug von Zürich nach Bern.",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_ma_groessen_1",
				title: "Längen (mm, cm, m, km) umwandeln",
				description: "Wechselt sicher zwischen Einheiten und schätzt Alltagsstrecken realistisch.",
				masteryCriteria: "Wandelt gemischte Angaben wie 2 km 350 m korrekt in Meter um.",
			},
			{
				id: "g_ma_groessen_2",
				title: "Gewichte (g, kg, t) vergleichen",
				description: "Rechnet mit 1 kg = 1'000 g und 1 t = 1'000 kg in Sachaufgaben.",
				masteryCriteria: "Berechnet Gesamtgewichte für Rucksack oder Einkauf sicher.",
			},
			{
				id: "g_ma_groessen_3",
				title: "Fahrpläne & Zeitspannen berechnen",
				description: "Rechnet über die volle Stunde hinweg im 60-Minuten-System.",
				masteryCriteria: "Bestimmt die Fahrzeit von 08:42 Uhr bis 09:15 Uhr fehlerfrei.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_ref_zahlenraum"],
		openQuestions: [
			"Warum hat eine Stunde 60 Minuten, aber ein Kilometer 1'000 Meter?",
			"Wie berechne ich am einfachsten, wie lange ein Zug von 08:42 bis 09:15 fährt?",
			"Wie schwer ist ungefähr mein Schulrucksack in Gramm und Kilogramm?",
			"Wie viele Zentimeter sind eigentlich in einem ganzen Kilometer?",
		],
	},
	{
		slug: "ma_geometrie",
		subjectId: "subj_mathe",
		order: 5,
		title: "Form & Raum: Symmetrie, Umfang & Flächen",
		category: "MA.2 · Form und Raum",
		description:
			"Untersuche Spiegelachsen, miss den Umfang von Figuren und entdecke den Unterschied zwischen Umfang und Flächeninhalt.",
		estimatedMinutes: 25,
		difficulty: "mittel",
		prerequisiteSlugs: ["ma_groessen"],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Symmetrieachsen in Figuren erkennen und symmetrisch ergänzen",
				"Umfang von Rechtecken und Quadraten als Randlänge berechnen",
				"Flächeninhalt durch Auslegen mit Einheitsquadraten vom Umfang unterscheiden",
			],
			keyConcepts: ["Spiegelachse", "Umfang (Rand)", "Flächeninhalt (Innenfläche)", "Rechteck & Quadrat"],
			commonMisconceptions: [
				"Umfang und Flächeninhalt werden verwechselt (z. B. Zaunlänge vs. Rasenfläche)",
				"Diagonale beim Rechteck wird fälschlich als Spiegelachse angenommen",
			],
			pedagogicalHints:
				"Das Bild «Zaun um den Garten = Umfang, Rasen im Garten = Fläche» verhindert die häufigste Verwechslung in der 4. Klasse.",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_ma_geo_1",
				title: "Spiegelachsen erkennen & zeichnen",
				description: "Findet alle Symmetrieachsen bei Quadrat, Rechteck und Alltagsformen.",
				masteryCriteria: "Erklärt, warum ein Quadrat 4, ein Rechteck aber nur 2 Spiegelachsen hat.",
			},
			{
				id: "g_ma_geo_2",
				title: "Umfang als Randlänge berechnen",
				description: "Addiert alle Seitenlängen einer Figur sauber mit Einheit.",
				masteryCriteria: "Berechnet den Umfang eines Schulhofs oder Pausenplatzes korrekt.",
			},
			{
				id: "g_ma_geo_3",
				title: "Fläche und Umfang unterscheiden",
				description: "Bestimmt Flächen durch Kästchenzählen und unterscheidet sie klar vom Umfang.",
				masteryCriteria: "Zeigt zwei Rechtecke mit gleicher Fläche, aber verschiedenem Umfang.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_parabola_lab"],
		openQuestions: [
			"Was ist der Unterschied zwischen dem Umfang und der Fläche eines Fussballfelds?",
			"Warum hat ein Quadrat vier Spiegelachsen, ein Rechteck aber nur zwei?",
			"Können zwei verschiedene Rechtecke genau gleich gross sein, aber einen anderen Umfang haben?",
			"Wie finde ich schnell heraus, wie viele Einheitsquadrate in ein Rechteck passen?",
		],
	},

	// ── Deutsch (3 Themen) ──
	{
		slug: "de_sachtext",
		subjectId: "subj_deutsch",
		order: 6,
		title: "Sachtexte lesen & verstehen",
		category: "DE.2 · Lesen",
		description:
			"Lerne, wichtige Informationen aus Sachtexten herauszufiltern, Schlüsselwörter zu markieren und in eigenen Worten zusammenzufassen.",
		estimatedMinutes: 25,
		difficulty: "basis",
		prerequisiteSlugs: [],
		releaseStatus: "recommended",
		teacherGuidance: {
			learningObjectives: [
				"Sachtexte gezielt mit W-Fragen erschliessen",
				"Schlüsselwörter pro Abschnitt auswählen statt ganze Sätze zu markieren",
				"Hauptaussagen in eigenen, klaren Sätzen wiedergeben",
			],
			keyConcepts: ["Schlüsselwörter", "W-Fragen", "Abschnitts-Überschrift", "Zusammenfassung"],
			commonMisconceptions: [
				"Fast der ganze Text wird markiert statt nur 2–3 tragende Schlüsselwörter",
				"Sätze werden wörtlich abgeschrieben statt mit eigenen Worten erklärt",
			],
			pedagogicalHints:
				"Gib kurze, spannende Sachtext-Absätze über Schweizer Tiere (Steinbock, Biber, Murmeltier) und lass das Kind zuerst eine Überschrift in max. 4 Wörtern erfinden.",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_de_sachtext_1",
				title: "W-Fragen am Text beantworten",
				description: "Findet gezielt Antworten auf Wer, Was, Wo, Warum und Wie im Text.",
				masteryCriteria: "Belegt jede Antwort mit der passenden Textstelle.",
			},
			{
				id: "g_de_sachtext_2",
				title: "Schlüsselwörter sicher auswählen",
				description: "Wählt pro Absatz 2–4 Wörter aus, die den Kern tragen.",
				masteryCriteria: "Kann den Absatz allein mithilfe seiner Schlüsselwörter nacherzählen.",
			},
			{
				id: "g_de_sachtext_3",
				title: "In eigenen Worten zusammenfassen",
				description: "Formuliert den wichtigsten Gedanken eines Textes kurz und verständlich.",
				masteryCriteria: "Schreibt eine 3-Satz-Zusammenfassung ohne wörtliches Abschreiben.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: [],
		openQuestions: [
			"Wie erkenne ich beim Lesen, welche Wörter wirklich Schlüsselwörter sind?",
			"Welche W-Fragen helfen mir, einen Sachtext schnell zu verstehen?",
			"Wie fasse ich einen Text in meinen eigenen Worten zusammen, ohne abzuschreiben?",
			"Was mache ich, wenn in einem Sachtext ein schwieriges Wort vorkommt, das ich nicht kenne?",
		],
	},
	{
		slug: "de_wortarten",
		subjectId: "subj_deutsch",
		order: 7,
		title: "Wortarten: Nomen, Verben & Adjektive",
		category: "DE.5 · Sprache im Fokus",
		description:
			"Finde mit einfachen Proben sicher heraus, welche Wörter Nomen, Verben oder Adjektive sind — und schreibe Nomen gross.",
		estimatedMinutes: 25,
		difficulty: "mittel",
		prerequisiteSlugs: [],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Nomen mit Artikel- und Mehrzahlprobe erkennen und grossschreiben",
				"Verben über die Personalform und Grundform (Infinitiv) bestimmen",
				"Adjektive mit der Steigerungs- und «Wie ist es?»-Probe erkennen",
			],
			keyConcepts: ["Artikelprobe", "Grundform (Infinitiv)", "Personalform", "Steigerung", "Grossschreibung"],
			commonMisconceptions: [
				"Abstrakte Nomen (Freude, Mut, Pause) werden nicht als Nomen erkannt, weil man sie nicht anfassen kann",
				"Nominalisierte Verben («das Laufen») werden kleingeschrieben",
			],
			pedagogicalHints:
				"Führe die drei zuverlässigen Proben aktiv vor: «der/die/das»-Probe (Nomen), «ich/du/wir»-Probe (Verb), «wie ist etwas?»-Probe (Adjektiv). Unbedingt auch abstrakte Nomen üben!",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_de_wort_1",
				title: "Nomen mit der Artikelprobe erkennen",
				description: "Erkennt konkrete und abstrakte Nomen und schreibt sie konsequent gross.",
				masteryCriteria: "Ordnet auch abstrakte Wörter wie «Freundschaft» und «Angst» sicher als Nomen ein.",
			},
			{
				id: "g_de_wort_2",
				title: "Verben in Grundform & Personalform setzen",
				description: "Findet das Verb im Satz und nennt den Infinitiv.",
				masteryCriteria: "Konjugiert Verben in Gegenwart und Vergangenheit sicher.",
			},
			{
				id: "g_de_wort_3",
				title: "Adjektive erkennen & steigern",
				description: "Nutzt Adjektive treffend und bildet Vergleichsformen (schnell – schneller – am schnellsten).",
				masteryCriteria: "Unterscheidet Adjektive sicher von Verben und Nomen.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: [],
		openQuestions: [
			"Warum ist «die Freude» ein Nomen, obwohl man sie gar nicht anfassen kann?",
			"Wie finde ich mit einem Trick heraus, ob ein Wort ein Verb ist?",
			"Wie helfen mir Adjektive dabei, dass meine Sätze lebendiger klingen?",
			"Wann muss ich ein Wort wie «Laufen» plötzlich grossschreiben?",
		],
	},
	{
		slug: "de_geschichten",
		subjectId: "subj_deutsch",
		order: 8,
		title: "Spannende Geschichten schreiben",
		category: "DE.4 · Schreiben",
		description:
			"Plane eine Geschichte mit Einleitung, packendem Höhepunkt und rundem Schluss — mit treffenden Verben und wörtlicher Rede.",
		estimatedMinutes: 30,
		difficulty: "mittel",
		prerequisiteSlugs: ["de_wortarten"],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Eine Geschichte nach Einleitung, Hauptteil (Höhepunkt) und Schluss gliedern",
				"Spannung durch genaues Beschreiben, Gefühle und Satzanfänge aufbauen",
				"Abwechslungsreiche Verben statt «und dann sagte er» einsetzen",
			],
			keyConcepts: ["Erzählbogen", "Höhepunkt", "Spannung", "Abwechslungsreiche Satzanfänge", "Wörtliche Rede"],
			commonMisconceptions: [
				"Der Höhepunkt wird in einem einzigen Satz abgehandelt statt mit Sinneseindrücken gedehnt",
				"Jeder Satz beginnt mit «Dann …» oder «Und dann …»",
			],
			pedagogicalHints:
				"Hilf dem Kind beim «Zeitlupen-Trick» am Höhepunkt: Was hört, sieht und spürt die Hauptfigur genau in dieser Sekunde?",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: false,
		},
		goals: [
			{
				id: "g_de_gesch_1",
				title: "Einleitung mit W-Fragen gestalten",
				description: "Stellt Figur, Ort und Ausgangssituation kurz und neugierig machend vor.",
				masteryCriteria: "Formuliert eine Einleitung ohne den Höhepunkt vorwegzunehmen.",
			},
			{
				id: "g_de_gesch_2",
				title: "Höhepunkt in Zeitlupe erzählen",
				description: "Nutzt treffende Verben, Geräusche und Gefühle im wichtigsten Moment.",
				masteryCriteria: "Ersetzt mindestens drei «dann»-Sätze durch lebendige Satzanfänge.",
			},
			{
				id: "g_de_gesch_3",
				title: "Passenden Schluss & Titel finden",
				description: "Löst das Problem nachvollziehbar auf und wählt eine spannende Überschrift.",
				masteryCriteria: "Rundet die Geschichte stimmig ab und überprüft sie mit einer Checkliste.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: [],
		openQuestions: [
			"Wie mache ich den wichtigsten Moment meiner Geschichte richtig spannend?",
			"Welche Wörter kann ich statt immer nur «und dann» am Satzanfang verwenden?",
			"Wie schreibe ich wörtliche Rede mit den Anführungszeichen richtig?",
			"Woran merke ich, ob meine Geschichte einen guten Schluss hat?",
		],
	},

	// ── Natur, Mensch, Gesellschaft — NMG (4 Themen) ──
	{
		slug: "nmg_wasser",
		subjectId: "subj_nmg",
		order: 9,
		title: "Wasserkreislauf & Wetter",
		category: "NMG.4 · Phänomene der belebten und unbelebten Natur",
		description:
			"Begleite einen Wassertropfen auf seiner Reise vom See in die Wolken, als Regen oder Schnee auf die Alpen und zurück ins Tal.",
		estimatedMinutes: 25,
		difficulty: "basis",
		prerequisiteSlugs: [],
		releaseStatus: "recommended",
		teacherGuidance: {
			learningObjectives: [
				"Die vier Stationen Verdunstung, Kondensation, Niederschlag und Versickerung erklären",
				"Die drei Aggregatzustände von Wasser (fest, flüssig, gasförmig) mit Alltagserfahrungen verbinden",
				"Bedeutung der Sonne als Antrieb des Wasserkreislaufs verstehen",
			],
			keyConcepts: ["Verdunstung", "Kondensation", "Wolkenbildung", "Niederschlag", "Grundwasser", "Aggregatzustände"],
			commonMisconceptions: [
				"Wolken bestehen aus unsichtbarem Wasserdampf/Gas (tatsächlich sind es winzige flüssige Wassertröpfchen oder Eiskristalle)",
				"Wasser «verschwindet» beim Trocknen einfach statt als unsichtbarer Wasserdampf in die Luft zu gehen",
			],
			pedagogicalHints:
				"Verweise aktiv auf das interaktive Wasserkreislauf-Labor! Kläre früh den Unterschied zwischen unsichtbarem Wasserdampf und sichtbaren Wolken (winzige Tröpfchen).",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_nmg_wasser_1",
				title: "Verdunstung durch Sonnenwärme erklären",
				description: "Beschreibt, wie flüssiges Wasser durch Wärme zu unsichtbarem Wasserdampf wird.",
				masteryCriteria: "Nennt zwei Alltagsbeispiele (Pfütze, Wäscheleine) und nennt die Sonne als Antrieb.",
			},
			{
				id: "g_nmg_wasser_2",
				title: "Kondensation & Wolkenbildung verstehen",
				description: "Erklärt, warum sich Wasserdampf in kalter Höhenluft wieder zu winzigen Tröpfchen sammelt.",
				masteryCriteria: "Unterscheidet unsichtbaren Wasserdampf von sichtbaren Wolken-Tröpfchen.",
			},
			{
				id: "g_nmg_wasser_3",
				title: "Niederschlag & Weg zurück zum See verfolgen",
				description: "Beschreibt Regen, Schnee, Versickerung ins Grundwasser und Rückfluss über Bäche.",
				masteryCriteria: "Erklärt, warum das Wasser auf der Erde ein geschlossener Kreislauf ist.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_water_cycle"],
		openQuestions: [
			"Wohin verschwindet eigentlich das Wasser aus einer Pfütze, wenn die Sonne scheint?",
			"Woraus bestehen Wolken — aus Gas oder aus winzigen Wassertröpfchen?",
			"Warum fällt aus manchen Wolken Regen und in den Bergen manchmal Schnee?",
			"Wie kommt das Regenwasser tief unter die Erde und wird zu sauberem Trinkwasser?",
		],
	},
	{
		slug: "nmg_wald",
		subjectId: "subj_nmg",
		order: 10,
		title: "Lebensraum Wald & seine Tiere",
		category: "NMG.2 · Tiere, Pflanzen und Lebensräume",
		description:
			"Erkunde die Stockwerke des Waldes, entdecke wie Bäume mit Sonnenlicht Nahrung herstellen und wie Tiere zusammenhängen.",
		estimatedMinutes: 25,
		difficulty: "mittel",
		prerequisiteSlugs: [],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Die Stockwerke des Waldes (Bodenschicht bis Baumschicht) und typische Bewohner nennen",
				"Einfache Nahrungsketten im Wald (Pflanze → Pflanzenfresser → Fleischfresser) erklären",
				"Grundidee der Fotosynthese altersgerecht (Licht + Wasser + Luft → Sauerstoff & Zucker) beschreiben",
			],
			keyConcepts: ["Stockwerke des Waldes", "Laub- & Nadelbäume", "Nahrungskette", "Sauerstoff", "Naturschutz"],
			commonMisconceptions: [
				"Bäume «essen» Erde über die Wurzeln als einzige Nahrung (tatsächlich bauen Blätter mit Sonnenlicht Zucker auf)",
				"Raubtiere wie Fuchs oder Eule sind «schädlich» für den Wald (sie halten das Gleichgewicht)",
			],
			pedagogicalHints:
				"Bleib anschaulich bei einheimischen Schweizer Waldtieren (Eichhörnchen, Reh, Specht, Fuchs, Regenwurm) und verknüpfe es mit der Bedeutung des Schutzwaldes in den Bergen.",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_nmg_wald_1",
				title: "Die Stockwerke des Waldes unterscheiden",
				description: "Ordnet Moos, Farn, Sträucher und Baumkronen den Stockwerken zu.",
				masteryCriteria: "Nennt zu mindestens drei Stockwerken eine Pflanze und ein passendes Tier.",
			},
			{
				id: "g_nmg_wald_2",
				title: "Nahrungskette im Wald erklären",
				description: "Zeigt auf, wie Pflanzen, Pflanzenfresser, Jäger und Bodenlebewesen zusammenhängen.",
				masteryCriteria: "Erklärt, was passiert, wenn eine Gruppe in der Nahrungskette fehlt.",
			},
			{
				id: "g_nmg_wald_3",
				title: "Aufgaben des Waldes für Menschen nennen",
				description: "Beschreibt Sauerstoffproduktion, Schutzwald gegen Lawinen/Steinschlag und Lebensraum.",
				masteryCriteria: "Begründet mit zwei Beispielen, warum wir im Wald rücksichtsvoll handeln.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_photosynthesis"],
		openQuestions: [
			"Warum wachsen auf dem dunklen Waldboden ganz andere Pflanzen als oben in den Baumkronen?",
			"Wie stellen grüne Blätter mit Hilfe der Sonne eigentlich Sauerstoff her?",
			"Warum sind Regenwürmer und Pilze für den Wald genauso wichtig wie grosse Bäume?",
			"Wie schützt ein Bergwald ein Dorf vor Steinschlag und Lawinen?",
		],
	},
	{
		slug: "nmg_schweiz",
		subjectId: "subj_nmg",
		order: 11,
		title: "Mein Kanton & die Schweiz (Karten lesen)",
		category: "NMG.8 · Menschen nutzen Räume",
		description:
			"Lerne Karten mit Legende und Himmelsrichtungen zu lesen und entdecke Jura, Mittelland und Alpen sowie die 26 Kantone.",
		estimatedMinutes: 25,
		difficulty: "mittel",
		prerequisiteSlugs: [],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Himmelsrichtungen (N, O, S, W) und Kartenlegende sicher anwenden",
				"Die drei Grosslandschaften der Schweiz (Jura, Mittelland, Alpen) unterscheiden",
				"Wichtige Schweizer Flüsse (Rhein, Aare, Rhone), Seen und den eigenen Kanton verorten",
			],
			keyConcepts: ["Himmelsrichtungen", "Kartenlegende", "Jura, Mittelland, Alpen", "26 Kantone", "Gewässer"],
			commonMisconceptions: [
				"Flüsse fliessen auf der Karte immer «nach unten» (Süden) statt vom höheren Gebirge talwärts",
				"Norden wird fälschlich mit «oben im Gebirge» gleichgesetzt",
			],
			pedagogicalHints:
				"Erkläre das Gefälle-Prinzip am Beispiel von Rhein und Aare (beide fliessen in der Schweiz nach Norden/Nordwesten!). Nutze den Merksatz «Nie Ohne Seife Waschen».",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_nmg_ch_1",
				title: "Himmelsrichtungen & Legende nutzen",
				description: "Liest Symbole, Farben (Grün = tief, Braun = hoch) und Richtungen auf der Karte.",
				masteryCriteria: "Beschreibt die Lage von Städten und Seen mithilfe der Himmelsrichtungen.",
			},
			{
				id: "g_nmg_ch_2",
				title: "Jura, Mittelland und Alpen unterscheiden",
				description: "Kennt Lage und typische Merkmale der drei Schweizer Grosslandschaften.",
				masteryCriteria: "Erklärt, warum die meisten Menschen im Mittelland leben.",
			},
			{
				id: "g_nmg_ch_3",
				title: "Flüsse, Seen & Kantone einordnen",
				description: "Kennt wichtige Flüsse und die vier Landessprachen der Schweiz.",
				masteryCriteria: "Erklärt, warum der Rhein von den Alpen Richtung Norden fliesst.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_ref_schweiz_karte"],
		openQuestions: [
			"Warum fliesst der Rhein auf der Schweizer Karte eigentlich nach Norden — also «nach oben»?",
			"Woran erkenne ich auf einer Landkarte, wo hohe Berge und wo tiefe Täler sind?",
			"Warum wohnen in der Schweiz viel mehr Menschen im Mittelland als in den Alpen?",
			"Welche vier Sprachen werden in der Schweiz gesprochen und wo etwa?",
		],
	},
	{
		slug: "nmg_strom",
		subjectId: "subj_nmg",
		order: 12,
		title: "Strom & einfache Stromkreise",
		category: "NMG.5 · Technische Entwicklungen und Umsetzungen",
		description:
			"Finde heraus, wann ein Lämpchen leuchtet, was ein geschlossener Stromkreis ist und welche Stoffe Strom leiten.",
		estimatedMinutes: 25,
		difficulty: "mittel",
		prerequisiteSlugs: ["nmg_wasser"],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Aufbau eines einfachen geschlossenen Stromkreises (Batterie, Kabel, Lämpchen, Schalter) erklären",
				"Elektrische Leiter (Metalle) und Nichtleiter/Isolatoren (Kunststoff, Holz) unterscheiden",
				"Wichtige Sicherheitsregeln im Umgang mit Haushaltsstrom begründen",
			],
			keyConcepts: ["Geschlossener Stromkreis", "Plus- und Minuspol", "Schalter", "Leiter & Nichtleiter", "Sicherheit"],
			commonMisconceptions: [
				"Ein einzelnes Kabel von der Batterie zum Lämpchen reiche aus (Ein-Draht-Fehlvorstellung)",
				"Strom wird im Lämpchen «verbraucht», sodass im Rückkabel kein Strom mehr fliesst",
			],
			pedagogicalHints:
				"Prüfe unbedingt die Ein-Draht-Fehlvorstellung! Ein Lämpchen hat zwei Kontaktstellen (Fusskontakt + Gewinde) — ohne geschlossenen Kreis bewegt sich nichts.",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_nmg_strom_1",
				title: "Geschlossenen Stromkreis aufbauen",
				description: "Erklärt, warum Strom immer vom einen Pol über das Lämpchen zurück zum anderen Pol fliesst.",
				masteryCriteria: "Zeichnet einen funktionierenden Stromkreis mit beiden Kontakten am Lämpchen.",
			},
			{
				id: "g_nmg_strom_2",
				title: "Leiter und Nichtleiter unterscheiden",
				description: "Prüft Alltagsgegenstände (Büroklammer, Radiergummi, Alufolie, Holz) auf Leitfähigkeit.",
				masteryCriteria: "Erklärt, warum Kabel innen aus Kupfer und aussen aus Kunststoff bestehen.",
			},
			{
				id: "g_nmg_strom_3",
				title: "Schalter & Sicherheitsregeln anwenden",
				description: "Versteht, wie ein Schalter den Kreis unterbricht, und kennt Gefahren an der Steckdose.",
				masteryCriteria: "Nennt drei Sicherheitsregeln für Strom und Wasser im Alltag.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_ref_stromkreis"],
		openQuestions: [
			"Warum leuchtet ein Lämpchen nicht, wenn ich nur ein einziges Kabel an die Batterie halte?",
			"Warum sind Stromkabel innen aus Metall, aber aussen mit Kunststoff ummantelt?",
			"Was genau passiert im Inneren, wenn ich einen Lichtschalter umlege?",
			"Warum ist eine 1,5-Volt-Batterie ungefährlich, eine Steckdose aber lebensgefährlich?",
		],
	},

	// ── Medien & Informatik — MI (1 Thema) ──
	{
		slug: "mi_algorithmen",
		subjectId: "subj_mi",
		order: 13,
		title: "Algorithmen im Alltag (Schritt für Schritt)",
		category: "MI.2 · Informatik",
		description:
			"Entdecke, wie genaue Schritt-für-Schritt-Anleitungen funktionieren — vom Zähneputzen bis zu Wiederholungen und Wenn-dann-Regeln.",
		estimatedMinutes: 20,
		difficulty: "basis",
		prerequisiteSlugs: [],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Einen Algorithmus als eindeutige, geordnete Schrittfolge verstehen",
				"Wiederholungen (Schleifen) nutzen, um Anleitungen kürzer zu machen",
				"Einfache Wenn-dann-Verzweigungen im Alltag und in Wegbeschreibungen anwenden",
			],
			keyConcepts: ["Algorithmus", "Reihenfolge", "Schleife (Wiederholung)", "Wenn-dann-Regel", "Fehlersuche (Debugging)"],
			commonMisconceptions: [
				"Computer «erraten» ungenaue Schritte wie Menschen (z. B. «mach einfach ein Sandwich»)",
				"Die Reihenfolge von Schritten sei beliebig",
			],
			pedagogicalHints:
				"Spiele kurz «Roboter im Klassenzimmer»: Der Tutor führt einen ungenauen Befehl witzig-wörtlich aus, sodass das Kind sofort spürt, warum Präzision zählt.",
			targetGrade: "4. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_mi_algo_1",
				title: "Klare Schrittfolgen formulieren",
				description: "Zerlegt eine Alltagsaufgabe in eindeutige Einzelschritte in richtiger Reihenfolge.",
				masteryCriteria: "Erkennt fehlende oder vertauschte Schritte in einer Anleitung.",
			},
			{
				id: "g_mi_algo_2",
				title: "Wiederholungen (Schleifen) einsetzen",
				description: "Fasst gleiche Einzelschritte mit «Wiederhole X-mal» elegant zusammen.",
				masteryCriteria: "Verkürzt eine 12-Schritte-Wegbeschreibung sinnvoll mit einer Schleife.",
			},
			{
				id: "g_mi_algo_3",
				title: "Wenn-dann-Regeln anwenden",
				description: "Baut eine Entscheidung in einen Ablauf ein (z. B. «Wenn es regnet, nimm die Jacke»).",
				masteryCriteria: "Prüft eine Wenn-dann-Regel an zwei verschiedenen Fällen richtig.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: [],
		openQuestions: [
			"Warum versteht ein Roboter «Mach mir ein Butterbrot» nicht ohne genaue Einzelschritte?",
			"Wie hilft mir eine Schleife, eine lange Anleitung viel kürzer zu schreiben?",
			"Was ist eine Wenn-dann-Regel — kannst du mir ein Beispiel aus meinem Schulweg geben?",
			"Wie finden Programmiererinnen Fehler in einer Schrittfolge (Debugging)?",
		],
	},
];

// ─── Swiss 5th Grade Syllabus (Lehrplan 21 — 5. Klasse Primarschule) ────────

const LP21_CH_5_TOPICS: SyllabusTopicTemplate[] = [
	{
		slug: "ma5_brueche",
		subjectId: "subj_mathe",
		order: 1,
		title: "Brüche & Anteile verstehen",
		category: "MA.1 · Zahl und Variable",
		description:
			"Entdecke Zähler und Nenner mit Pizza, Schokolade und Zahlenstrahl und vergleiche Brüche sicher.",
		estimatedMinutes: 30,
		difficulty: "basis",
		prerequisiteSlugs: [],
		releaseStatus: "recommended",
		teacherGuidance: {
			learningObjectives: [
				"Brüche als Teile eines Ganzen (Kreis-, Rechteck- und Streckenmodell) darstellen",
				"Gleichnamige und einfache ungleichnamige Brüche vergleichen",
				"Brüche erweitern und kürzen als wertgleiche Darstellung verstehen",
			],
			keyConcepts: ["Zähler", "Nenner", "Gleichnamig", "Erweitern & Kürzen", "Bruchzahl"],
			commonMisconceptions: [
				"Grösserer Nenner wird fälschlich als grösserer Bruch gedeutet (1/8 > 1/4)",
			],
			pedagogicalHints:
				"Vergleiche 1/4 und 1/8 immer konkret am Teilen einer Tafel Schokolade mit 4 vs. 8 Kindern.",
			targetGrade: "5. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_ma5_brueche_1",
				title: "Zähler und Nenner am Modell erklären",
				description: "Zeichnet Brüche im Rechteck- und Kreismodell und liest sie ab.",
				masteryCriteria: "Erklärt sicher, was der Nenner und was der Zähler angeben.",
			},
			{
				id: "g_ma5_brueche_2",
				title: "Brüche vergleichen & ordnen",
				description: "Vergleicht Stammbrüche und einfache Brüche am Zahlenstrahl.",
				masteryCriteria: "Begründet anschaulich, warum 1/3 grösser ist als 1/5.",
			},
			{
				id: "g_ma5_brueche_3",
				title: "Erweitern und Kürzen anwenden",
				description: "Erkennt gleichwertige Brüche wie 1/2 = 2/4 = 3/6.",
				masteryCriteria: "Findet zu einem Bruch zwei wertgleiche Schreibweisen.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_ref_zahlenraum"],
		openQuestions: [
			"Warum ist 1/4 eigentlich grösser als 1/8, obwohl 8 grösser ist als 4?",
			"Warum haben 1/2 und 3/6 genau denselben Wert?",
			"Wie sehe ich schnell, ob 3/5 mehr oder weniger als die Hälfte ist?",
			"Wo begegnen mir Brüche im Alltag beim Kochen oder an der Uhr?",
		],
	},
	{
		slug: "ma5_dezimal",
		subjectId: "subj_mathe",
		order: 2,
		title: "Dezimalzahlen & Kommaschreibweise",
		category: "MA.1 · Zahl und Variable",
		description:
			"Rechne sicher mit Zehnteln und Hundertsteln — von Franken und Rappen bis zu Metern und Zentimetern.",
		estimatedMinutes: 30,
		difficulty: "mittel",
		prerequisiteSlugs: ["ma5_brueche"],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Zehntel, Hundertstel und Tausendstel in der Stellenwerttafel deuten",
				"Dezimalzahlen vergleichen, ordnen und schriftlich addieren",
			],
			keyConcepts: ["Zehntel", "Hundertstel", "Komma", "Stellenwert", "Franken & Rappen"],
			commonMisconceptions: [
				"3.12 wird als grösser als 3.4 gelesen, weil 12 > 4 ist",
			],
			pedagogicalHints:
				"Nutze Schweizer Franken (CHF 3.40 vs. CHF 3.12), damit der Stellenwert nach dem Komma sofort einleuchtet.",
			targetGrade: "5. Klasse Primarschule",
			socraticStrictness: "ausgewogen",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_ma5_dez_1",
				title: "Stellen nach dem Komma lesen",
				description: "Unterscheidet Zehntel, Hundertstel und Tausendstel.",
				masteryCriteria: "Erklärt, warum 3.4 gleich 3.40 und grösser als 3.12 ist.",
			},
			{
				id: "g_ma5_dez_2",
				title: "Mit Dezimalzahlen rechnen",
				description: "Addiert und subtrahiert Dezimalzahlen Komma unter Komma.",
				masteryCriteria: "Löst Alltagsaufgaben mit CHF und Metern fehlerfrei.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: ["vis_ref_zahlenraum"],
		openQuestions: [
			"Warum ist 3,4 grösser als 3,12, obwohl zwölf grösser ist als vier?",
			"Was verändert sich, wenn ich bei 2,5 eine Null hinten anhänge (2,50)?",
			"Wie hängen 0,5 und der Bruch 1/2 zusammen?",
		],
	},
	{
		slug: "de5_satzglieder",
		subjectId: "subj_deutsch",
		order: 3,
		title: "Satzglieder & Verschiebeprobe",
		category: "DE.5 · Sprache im Fokus",
		description:
			"Zerlege Sätze mit der Verschiebeprobe in Bausteine und erkenne Subjekt, Verb und Zeit- oder Ortsangaben.",
		estimatedMinutes: 25,
		difficulty: "mittel",
		prerequisiteSlugs: [],
		releaseStatus: "recommended",
		teacherGuidance: {
			learningObjectives: [
				"Mit der Verschiebeprobe Satzglieder sicher abgrenzen",
				"Subjekt mit der Wer-oder-was-Frage und gebeugtes Verb bestimmen",
			],
			keyConcepts: ["Verschiebeprobe", "Subjekt", "Verb an 2. Stelle", "Zeit- & Ortsangabe"],
			commonMisconceptions: [
				"Einzelne Wörter werden statt ganzer Wortgruppen verschoben",
			],
			pedagogicalHints:
				"Lass das Kind den Satz wie Magnet-Bausteine umstellen: Was zusammenbleibt, ist ein Satzglied — und das Verb bleibt im Aussagesatz immer auf Platz 2!",
			targetGrade: "5. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_de5_sg_1",
				title: "Verschiebeprobe anwenden",
				description: "Stellt Sätze grammatikalisch richtig um und markiert die Satzglieder.",
				masteryCriteria: "Grenzt alle Satzglieder in einem 4-gliedrigen Satz korrekt ab.",
			},
			{
				id: "g_de5_sg_2",
				title: "Subjekt & Verb sicher finden",
				description: "Bestimmt Subjekt (Wer oder was?) und konjugiertes Verb.",
				masteryCriteria: "Prüft das Subjekt über die Einzahl-/Mehrzahl-Veränderung am Verb.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: [],
		openQuestions: [
			"Wie funktioniert die Verschiebeprobe, um Satzglieder zu finden?",
			"Warum bleibt das gebeugte Verb im Aussagesatz fast immer an zweiter Stelle?",
			"Wie finde ich das Subjekt, auch wenn es nicht ganz am Satzanfang steht?",
		],
	},
	{
		slug: "nmg5_sonnensystem",
		subjectId: "subj_nmg",
		order: 4,
		title: "Unser Sonnensystem, Tag & Jahreszeiten",
		category: "NMG.4 · Erde und Universum",
		description:
			"Erkunde die acht Planeten und verstehe, warum es Tag und Nacht sowie Sommer und Winter gibt.",
		estimatedMinutes: 25,
		difficulty: "basis",
		prerequisiteSlugs: [],
		releaseStatus: "recommended",
		teacherGuidance: {
			learningObjectives: [
				"Tag und Nacht durch die Erdrotation erklären",
				"Jahreszeiten durch die geneigte Erdachse (nicht den Abstand zur Sonne) begründen",
			],
			keyConcepts: ["Erdrotation", "Geneigte Erdachse", "Jahreszeiten", "Mondphasen", "Planeten"],
			commonMisconceptions: [
				"Im Sommer sei die Erde näher an der Sonne (tatsächlich entscheidet der Einstrahlwinkel durch die schiefe Erdachse)",
			],
			pedagogicalHints:
				"Taschenlampen-Vergleich: Scheint Licht steil auf eine Fläche, konzentriert sich die Wärme; fällt es flach ein, verteilt sie sich.",
			targetGrade: "5. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_nmg5_sonne_1",
				title: "Tag und Nacht durch Erdrotation erklären",
				description: "Beschreibt, wie sich die Erde in 24 Stunden einmal um sich selbst dreht.",
				masteryCriteria: "Erklärt, warum in Japan schon Morgen ist, wenn wir noch schlafen.",
			},
			{
				id: "g_nmg5_sonne_2",
				title: "Entstehung der Jahreszeiten begründen",
				description: "Verbindet die geneigte Erdachse mit steilerem/flacherem Sonnenlicht.",
				masteryCriteria: "Widerlegt die Abstands-Fehlvorstellung anhand von Nord- und Südhalbkugel.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: [],
		openQuestions: [
			"Warum ist es bei uns im Sommer warm und gleichzeitig in Australien Winter?",
			"Warum bewegt sich die Sonne scheinbar über den Himmel, obwohl die Erde sich dreht?",
			"Warum sehen wir den Mond manchmal als Sichel und manchmal als runden Vollmond?",
		],
	},
	{
		slug: "mi5_daten",
		subjectId: "subj_mi",
		order: 5,
		title: "Daten, Codes & Geheimschriften",
		category: "MI.2 · Datenstrukturen",
		description:
			"Entdecke, wie Computer Texte und Bilder mit Einsen und Nullen speichern und wie Geheimschriften funktionieren.",
		estimatedMinutes: 25,
		difficulty: "mittel",
		prerequisiteSlugs: [],
		releaseStatus: "available",
		teacherGuidance: {
			learningObjectives: [
				"Informationen in einfache Codes (z. B. Pixelraster, Binärcode) übersetzen",
				"Verstehen, warum einheitliche Regeln zum Entschlüsseln nötig sind",
			],
			keyConcepts: ["Code", "Pixelraster", "Binärcode (0 und 1)", "Verschlüsselung"],
			commonMisconceptions: [
				"Computer speichern Buchstaben direkt als Bild statt als Zahlenfolge",
			],
			pedagogicalHints:
				"Starte mit einem 5×5-Pixelbild (0 = weiss, 1 = schwarz), das macht Binärcodierung sofort greifbar.",
			targetGrade: "5. Klasse Primarschule",
			socraticStrictness: "sanft",
			allowPracticeMode: true,
		},
		goals: [
			{
				id: "g_mi5_dat_1",
				title: "Bilder als Pixel-Code darstellen",
				description: "Übersetzt ein einfaches Schwarz-Weiss-Raster in 0 und 1 und zurück.",
				masteryCriteria: "Erstellt und decodiert ein 5×5-Muster fehlerfrei.",
			},
			{
				id: "g_mi5_dat_2",
				title: "Geheimschrift mit Schlüssel anwenden",
				description: "Verschlüsselt und entschlüsselt eine kurze Botschaft mit der Cäsar-Scheibe.",
				masteryCriteria: "Erklärt, warum Sender und Empfänger denselben Schlüssel brauchen.",
			},
		],
		requiredGoalsToPass: 2,
		visualIds: [],
		openQuestions: [
			"Wie kann ein Computer ein Foto speichern, wenn er eigentlich nur 0 und 1 kennt?",
			"Wie funktioniert eine einfache Geheimschrift wie die Cäsar-Verschlüsselung?",
			"Was passiert, wenn bei der Übertragung eines Codes ein einziges Zeichen falsch ankommt?",
		],
	},
];

export const SWISS_SYLLABUS_PRESETS: readonly SyllabusPreset[] = [
	{
		id: "lp21-ch-4",
		name: "Schweizer Lehrplan 21 — 4. Klasse Primarschule",
		shortLabel: "LP21 · 4. Klasse",
		region: "Deutschschweiz (Lehrplan 21)",
		gradeLevel: "4. Klasse",
		cycle: "Zyklus 2",
		description:
			"Vollständiger Demo-Lehrplan für die 4. Klasse Primarschule mit 13 Themen in Mathematik, Deutsch, NMG und Medien & Informatik inklusive Lernzielen und offenen Leitfragen.",
		subjects: [...LP21_PRIMARY_SUBJECTS],
		topics: LP21_CH_4_TOPICS,
	},
	{
		id: "lp21-ch-5",
		name: "Schweizer Lehrplan 21 — 5. Klasse Primarschule",
		shortLabel: "LP21 · 5. Klasse",
		region: "Deutschschweiz (Lehrplan 21)",
		gradeLevel: "5. Klasse",
		cycle: "Zyklus 2",
		description:
			"Lehrplan 21 für die 5. Klasse Primarschule (Brüche, Dezimalzahlen, Satzglieder, Sonnensystem, Daten & Codes) mit offenen Leitfragen.",
		subjects: [...LP21_PRIMARY_SUBJECTS],
		topics: LP21_CH_5_TOPICS,
	},
];

export function getSyllabusPreset(presetId: string): SyllabusPreset | undefined {
	return SWISS_SYLLABUS_PRESETS.find((p) => p.id === presetId);
}

/**
 * Instantiate concrete class-scoped `CurriculumTopic[]` from a syllabus preset.
 * Topic IDs are deterministically scoped to `classId` (e.g. `top_4b_ma_zahlen`)
 * so multiple classes can share the same syllabus preset without ID collisions.
 */
export function instantiateSyllabusForClass(params: {
	presetId: string;
	classId: string;
	idPrefix?: string;
	nowIso?: string;
}): {
	preset: SyllabusPreset;
	subjects: SchoolSubject[];
	topics: CurriculumTopic[];
	topicIdBySlug: Record<string, string>;
} | null {
	const preset = getSyllabusPreset(params.presetId);
	if (!preset) return null;

	const nowIso = params.nowIso ?? new Date().toISOString();
	const prefix = params.idPrefix ?? `top_${params.classId}`;

	const topicIdBySlug: Record<string, string> = {};
	for (const tpl of preset.topics) {
		topicIdBySlug[tpl.slug] = `${prefix}_${tpl.slug}`;
	}

	const topics: CurriculumTopic[] = preset.topics.map((tpl) => {
		const id = topicIdBySlug[tpl.slug]!;
		const prerequisites = tpl.prerequisiteSlugs
			.map((slug) => topicIdBySlug[slug])
			.filter((pid): pid is string => Boolean(pid));
		return {
			id,
			subjectId: tpl.subjectId,
			classId: params.classId,
			order: tpl.order,
			title: tpl.title,
			category: tpl.category,
			description: tpl.description,
			estimatedMinutes: tpl.estimatedMinutes,
			difficulty: tpl.difficulty,
			prerequisites,
			releaseStatus: tpl.releaseStatus,
			teacherGuidance: {
				...tpl.teacherGuidance,
				learningObjectives: [...tpl.teacherGuidance.learningObjectives],
				keyConcepts: [...tpl.teacherGuidance.keyConcepts],
				commonMisconceptions: [...tpl.teacherGuidance.commonMisconceptions],
			},
			goals: tpl.goals.map((g) => ({
				...g,
				id: `${id}_${g.id}`,
			})),
			requiredGoalsToPass: tpl.requiredGoalsToPass,
			visualIds: [...tpl.visualIds],
			openQuestions: [...tpl.openQuestions],
			createdAt: nowIso,
			updatedAt: nowIso,
		};
	});

	return {
		preset,
		subjects: preset.subjects.map((s) => ({ ...s })),
		topics,
		topicIdBySlug,
	};
}

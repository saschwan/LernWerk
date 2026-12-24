import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	composeLanguageOnlySection,
	composeSchoolPromptSection,
	type SchoolPromptContext,
} from "../src/agent/school-prompts.ts";

describe("composeLanguageOnlySection", () => {
	it("returns German language and du-Ansprache instructions for de", () => {
		const prompt = composeLanguageOnlySection("de");
		assert.ok(prompt.length > 0);
		assert.match(prompt, /Deutsch/);
		assert.match(prompt, /du/);
		assert.match(prompt, /Quiz-Optionen|Lernplan-Knotentitel/);
		assert.match(prompt, /System-Prompts/);
	});

	it("returns empty string for en to leave existing English sessions unchanged", () => {
		assert.equal(composeLanguageOnlySection("en"), "");
	});
});

describe("composeSchoolPromptSection — German school guidance", () => {
	const fullContext: SchoolPromptContext = {
		locale: "de",
		studentName: "Lukas Weber",
		gradeLevel: "Klasse 8",
		subjectName: "Mathematik",
		topicTitle: "Lineare Funktionen",
		topicDescription: "Zusammenhang zwischen Steigung, y-Achsenabschnitt und Graph.",
		difficulty: "mittel",
		learningObjectives: [
			"Steigung m aus zwei Punkten berechnen",
			"Funktionsgleichung y = mx + b aus einem Graphen ablesen",
		],
		keyConcepts: ["Steigung", "y-Achsenabschnitt", "Steigungsdreieck"],
		commonMisconceptions: [
			"Verwechslung von Steigung m und y-Achsenabschnitt b",
			"Vorzeichenfehler bei fallenden Geraden",
		],
		pedagogicalHints: "Starte mit einem alltagsnahen Handytarif-Beispiel.",
		socraticStrictness: "ausgewogen",
		studentProfileNote: "Braucht oft Ermutigung beim ersten Rechenschritt, versteht Grafiken aber schnell.",
		teacherImpulses: [
			{ message: "Bitte am Ende noch eine fallende Gerade prüfen.", createdAt: "2026-12-24T10:30:00Z" },
			{ message: "Zuerst das Steigungsdreieck gemeinsam skizzieren.", createdAt: "2026-12-24T09:15:00Z" },
		],
	};

	it("includes German communication directive and all hidden teacher guidance fields", () => {
		const prompt = composeSchoolPromptSection(fullContext);

		assert.match(prompt, /Lehrplan- & Hintergrund-Steuerung der Lehrkraft/);
		assert.match(prompt, /Lukas Weber/);
		assert.match(prompt, /Klasse 8/);
		assert.match(prompt, /Mathematik/);
		assert.match(prompt, /Lineare Funktionen/);
		assert.match(prompt, /Steigung, y-Achsenabschnitt und Graph/);
		assert.match(prompt, /Mittel/);
		assert.match(prompt, /Steigung m aus zwei Punkten berechnen/);
		assert.match(prompt, /Funktionsgleichung y = mx \+ b/);
		assert.match(prompt, /Steigungsdreieck/);
		assert.match(prompt, /Verwechslung von Steigung m und y-Achsenabschnitt b/);
		assert.match(prompt, /Handytarif-Beispiel/);
		assert.match(prompt, /Braucht oft Ermutigung beim ersten Rechenschritt/);
	});

	it("enforces strict confidentiality for teacher guidance and impulses", () => {
		const prompt = composeSchoolPromptSection(fullContext);

		assert.match(prompt, /streng vertraulich/i);
		assert.match(prompt, /niemals.*Hintergrund-Steuerung/i);
		assert.match(prompt, /nicht wörtlich zitieren|Zitiere sie nicht wörtlich/i);
		assert.match(prompt, /verrate nicht, dass sie von der Lehrkraft stammen/i);
	});

	it("orders live teacher impulses chronologically from oldest to newest", () => {
		const prompt = composeSchoolPromptSection(fullContext);

		const firstIdx = prompt.indexOf("Zuerst das Steigungsdreieck gemeinsam skizzieren.");
		const secondIdx = prompt.indexOf("Bitte am Ende noch eine fallende Gerade prüfen.");
		assert.ok(firstIdx > 0, "earlier impulse must be present");
		assert.ok(secondIdx > 0, "later impulse must be present");
		assert.ok(firstIdx < secondIdx, "impulses must be ordered chronologically");
		assert.match(prompt, /neueste Einträge haben höchste Priorität/);
	});

	it("produces distinct behavioral rules for each socraticStrictness mode", () => {
		const sanft = composeSchoolPromptSection({ locale: "de", socraticStrictness: "sanft" });
		const ausgewogen = composeSchoolPromptSection({ locale: "de", socraticStrictness: "ausgewogen" });
		const fordernd = composeSchoolPromptSection({ locale: "de", socraticStrictness: "fordernd" });

		assert.match(sanft, /Sanft/);
		assert.match(sanft, /Teilhinweise|Erfolgserlebnis/);
		assert.match(ausgewogen, /Ausgewogen/);
		assert.match(ausgewogen, /abgestuften Hinweis/);
		assert.match(fordernd, /Fordernd/);
		assert.match(fordernd, /mindestens zwei/);
		assert.notEqual(sanft, ausgewogen);
		assert.notEqual(ausgewogen, fordernd);
	});

	it("omits the hidden teacher guidance block when no curriculum fields are given", () => {
		const prompt = composeSchoolPromptSection({ locale: "de" });
		assert.match(prompt, /Sprache & Ansprache/);
		assert.doesNotMatch(prompt, /Lehrplan- & Hintergrund-Steuerung/);
	});
});

describe("composeSchoolPromptSection — English support", () => {
	it("composes English curriculum guidance with confidentiality and ordered impulses", () => {
		const prompt = composeSchoolPromptSection({
			locale: "en",
			studentName: "Alex",
			subjectName: "Physics",
			topicTitle: "Newton's Laws",
			difficulty: "erweitert",
			socraticStrictness: "fordernd",
			commonMisconceptions: ["Force is needed to sustain constant velocity"],
			teacherImpulses: [
				{ message: "Check free-body diagram next.", createdAt: "2026-12-24T11:00:00Z" },
				{ message: "Start with inertia on ice.", createdAt: "2026-12-24T10:00:00Z" },
			],
		});

		assert.match(prompt, /Confidential Teacher Curriculum/);
		assert.match(prompt, /Newton's Laws/);
		assert.match(prompt, /Advanced/);
		assert.match(prompt, /Challenging/);
		assert.match(prompt, /Never quote them verbatim/);
		assert.ok(
			prompt.indexOf("Start with inertia on ice.") < prompt.indexOf("Check free-body diagram next."),
		);
	});
});

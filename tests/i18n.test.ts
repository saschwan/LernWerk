import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	DEFAULT_LOCALE,
	TRANSLATIONS,
	formatMinutes,
	formatPercent,
	formatRelativeTime,
	isLocale,
	t,
	type Locale,
	type TranslationKey,
} from "../src/core/i18n.ts";

function extractPlaceholders(template: string): string[] {
	return [...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
}

describe("i18n locale guards and defaults", () => {
	it("defaults to German", () => {
		assert.equal(DEFAULT_LOCALE, "de");
	});

	it("validates supported locales with isLocale", () => {
		assert.equal(isLocale("de"), true);
		assert.equal(isLocale("en"), true);
		assert.equal(isLocale("fr"), false);
		assert.equal(isLocale("DE"), false);
		assert.equal(isLocale(""), false);
		assert.equal(isLocale(null), false);
		assert.equal(isLocale(undefined), false);
		assert.equal(isLocale(42), false);
		assert.equal(isLocale({}), false);
	});
});

describe("TRANSLATIONS catalog parity", () => {
	it("has exact key parity between de and en with non-empty strings", () => {
		const deKeys = Object.keys(TRANSLATIONS.de).sort();
		const enKeys = Object.keys(TRANSLATIONS.en).sort();
		assert.deepEqual(enKeys, deKeys, "de and en must define identical keys");

		for (const key of deKeys as TranslationKey[]) {
			const deValue = TRANSLATIONS.de[key];
			const enValue = TRANSLATIONS.en[key];
			assert.ok(typeof deValue === "string" && deValue.trim().length > 0, `empty de value for ${key}`);
			assert.ok(typeof enValue === "string" && enValue.trim().length > 0, `empty en value for ${key}`);
			assert.deepEqual(
				extractPlaceholders(enValue),
				extractPlaceholders(deValue),
				`placeholder mismatch for ${key}`,
			);
		}
	});
});

describe("t() translation and interpolation", () => {
	it("returns localized German and English labels", () => {
		assert.equal(t("de", "app.name"), "LernWerk");
		assert.equal(t("en", "app.name"), "School Harness");
		assert.equal(t("de", "teacher.cockpit"), "Lehrer-Cockpit");
		assert.equal(t("en", "teacher.cockpit"), "Teacher Cockpit");
		assert.equal(t("de", "severity.kritisch"), "Kritisch");
		assert.equal(t("de", "difficulty.erweitert"), "Erweitert");
	});

	it("interpolates {param} placeholders cleanly", () => {
		assert.equal(t("de", "student.greeting", { name: "Mia" }), "Hallo Mia");
		assert.equal(t("en", "student.greeting", { name: "Mia" }), "Hello Mia");
	});

	it("preserves unmatched placeholders and falls back to de for unknown locales", () => {
		assert.equal(t("de", "student.greeting", {}), "Hallo {name}");
		assert.equal(t("fr" as Locale, "nav.learningPlan"), "Lernplan");
	});
});

describe("formatRelativeTime", () => {
	const now = new Date("2026-12-24T12:00:00Z");

	it("formats German relative times and calendar fallback", () => {
		assert.equal(formatRelativeTime("2026-12-24T11:59:30Z", "de", now), "gerade eben");
		assert.equal(formatRelativeTime("2026-12-24T12:05:00Z", "de", now), "gerade eben");
		assert.equal(formatRelativeTime("2026-12-24T11:55:00Z", "de", now), "vor 5 Min.");
		assert.equal(formatRelativeTime("2026-12-24T09:00:00Z", "de", now), "vor 3 Std.");
		assert.equal(formatRelativeTime("2026-12-23T10:00:00Z", "de", now), "vor 1 Tag");
		assert.equal(formatRelativeTime("2026-12-22T10:00:00Z", "de", now), "vor 2 Tagen");
		assert.equal(formatRelativeTime("2026-12-10T10:00:00Z", "de", now), "10.12.2026");
		assert.equal(
			formatRelativeTime("2026-12-24T10:00:00Z", "de", new Date("2027-01-10T12:00:00Z")),
			"24.12.2026",
		);
	});

	it("formats English relative times and ISO date fallback", () => {
		assert.equal(formatRelativeTime("2026-12-24T11:59:45Z", "en", now), "just now");
		assert.equal(formatRelativeTime("2026-12-24T11:55:00Z", "en", now), "5m ago");
		assert.equal(formatRelativeTime("2026-12-24T09:00:00Z", "en", now), "3h ago");
		assert.equal(formatRelativeTime("2026-12-22T10:00:00Z", "en", now), "2d ago");
		assert.equal(
			formatRelativeTime("2026-12-24T10:00:00Z", "en", new Date("2027-01-10T12:00:00Z")),
			"2026-12-24",
		);
	});

	it("returns raw string when input is not a valid date", () => {
		assert.equal(formatRelativeTime("not-a-date", "de", now), "not-a-date");
	});
});

describe("formatMinutes and formatPercent", () => {
	it("formats minutes in German and English", () => {
		assert.equal(formatMinutes(20, "de"), "ca. 20 Min.");
		assert.equal(formatMinutes(20, "en"), "~20 min");
		assert.equal(formatMinutes(19.6, "de"), "ca. 20 Min.");
		assert.equal(formatMinutes(-5, "en"), "~0 min");
	});

	it("formats percentages in German and English", () => {
		assert.equal(formatPercent(78, "de"), "78 %");
		assert.equal(formatPercent(78, "en"), "78%");
		assert.equal(formatPercent(66.6, "de"), "67 %");
		assert.equal(formatPercent(Number.NaN, "en"), "0%");
	});
});

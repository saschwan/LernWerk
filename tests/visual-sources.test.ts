import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	CURATED_VERIFIED_VISUALS,
	DEFAULT_VERIFIED_VISUAL_SERVICES,
	matchCuratedVisuals,
	type VerifiedVisualItem,
} from "../src/core/visual-sources.ts";
import { queryVerifiedVisuals } from "../src/server/visual-provider.ts";

describe("verified visual sources registry (core)", () => {
	it("orders dedicated online educational services strictly before local labs", () => {
		const ids = DEFAULT_VERIFIED_VISUAL_SERVICES.map((s) => s.id);
		assert.deepEqual(ids, [
			"zebis",
			"leifiphysik",
			"phet",
			"geogebra",
			"wikimedia",
			"lernwerk-local",
		]);

		for (let i = 1; i < DEFAULT_VERIFIED_VISUAL_SERVICES.length; i++) {
			assert.ok(
				DEFAULT_VERIFIED_VISUAL_SERVICES[i - 1]!.priority <
					DEFAULT_VERIFIED_VISUAL_SERVICES[i]!.priority,
				"Expected strictly ascending service priority",
			);
		}

		const localSvc = DEFAULT_VERIFIED_VISUAL_SERVICES.find(
			(s) => s.id === "lernwerk-local",
		)!;
		for (const svc of DEFAULT_VERIFIED_VISUAL_SERVICES) {
			if (svc.id !== "lernwerk-local") {
				assert.ok(svc.priority < localSvc.priority);
			}
		}
	});

	it("includes all 5 interactive labs and 7 verified external references", () => {
		assert.equal(CURATED_VERIFIED_VISUALS.length, 12);

		const interactiveById = new Map(
			CURATED_VERIFIED_VISUALS.filter((v) => v.componentKey).map((v) => [
				v.id,
				v.componentKey,
			]),
		);
		assert.equal(interactiveById.get("vis_water_cycle"), "water-cycle-svg");
		assert.equal(interactiveById.get("vis_parabola_lab"), "parabola-lab");
		assert.equal(interactiveById.get("vis_newton_forces"), "newton-forces-lab");
		assert.equal(
			interactiveById.get("vis_photosynthesis"),
			"photosynthesis-svg",
		);
		assert.equal(
			interactiveById.get("vis_weimar_timeline"),
			"weimar-timeline-svg",
		);

		const externalRefs = CURATED_VERIFIED_VISUALS.filter(
			(v) => v.kind === "verified-reference",
		);
		assert.equal(externalRefs.length, 7);
		assert.deepEqual(
			new Set(externalRefs.map((v) => v.provider)),
			new Set(["geogebra", "leifiphysik", "phet", "zebis"]),
		);

		for (const item of CURATED_VERIFIED_VISUALS) {
			assert.equal(item.verified, true);
			assert.ok(item.sourceUrl.startsWith("https://"));
			assert.ok(item.attribution.length > 0);
			assert.ok(item.license.length > 0);
		}
	});

	it("ranks exact visualIds matches first in requested order", () => {
		const exactOnly = matchCuratedVisuals({
			visualIds: ["vis_weimar_timeline", "vis_parabola_lab"],
		});
		assert.deepEqual(
			exactOnly.map((v) => v.id),
			["vis_weimar_timeline", "vis_parabola_lab"],
		);

		const exactPlusSubject = matchCuratedVisuals({
			visualIds: ["vis_ref_quad_equations"],
			subjectId: "subj_mathe",
			query: "Scheitelpunktform Parabel",
		});
		assert.equal(exactPlusSubject[0]?.id, "vis_ref_quad_equations");
		assert.equal(exactPlusSubject[1]?.id, "vis_parabola_lab");
	});

	it("ranks subject + keyword matches ahead of subject-only fallbacks", () => {
		const pqMatches = matchCuratedVisuals({
			subjectId: "subj_mathe",
			query: "Quadratische Gleichungen & pq-Formel",
		});
		assert.equal(pqMatches.length, 3);
		assert.equal(pqMatches[0]?.id, "vis_ref_quad_equations");
		assert.equal(pqMatches[1]?.id, "vis_parabola_lab");

		const parabolaMatches = matchCuratedVisuals({
			subjectId: "subj_mathe",
			query: "Scheitelpunktform & Vorzeichenwechsel",
		});
		assert.equal(parabolaMatches[0]?.id, "vis_parabola_lab");

		const energyMatches = matchCuratedVisuals({
			subjectId: "subj_physik",
			query: "Mechanische Energie & Energieerhaltung",
		});
		assert.equal(energyMatches[0]?.id, "vis_ref_mech_energy");
		assert.equal(energyMatches[1]?.id, "vis_newton_forces");
	});

	it("falls back cleanly to priority ordering for subject-only or empty queries", () => {
		const bioOnly = matchCuratedVisuals({ subjectId: "subj_bio" });
		assert.deepEqual(
			bioOnly.map((v) => v.id),
			["vis_photosynthesis", "vis_ref_cell_respiration"],
		);

		const calvinQuery = matchCuratedVisuals({ query: "Calvin-Zyklus" });
		assert.equal(calvinQuery[0]?.id, "vis_photosynthesis");

		const all = matchCuratedVisuals();
		assert.equal(all.length, CURATED_VERIFIED_VISUALS.length);
		assert.ok(all[0]!.priority <= all[all.length - 1]!.priority);
	});
});

describe("verified visual provider (server)", () => {
	it("evaluates online educational services first with graceful offline fallback and provenance", async () => {
		const result = await queryVerifiedVisuals({
			subjectId: "subj_geschichte",
			query: "Weimarer Republik Krisen & Scheitern",
		});

		assert.equal(result.sourceStrategy, "verified-services-first");
		assert.deepEqual(
			result.queriedServices.map((s) => s.id),
			["zebis", "leifiphysik", "phet", "geogebra", "wikimedia", "lernwerk-local"],
		);

		const statusById = new Map(
			result.queriedServices.map((s) => [s.id, s.status]),
		);
		assert.equal(statusById.get("zebis"), "offline-fallback");
		assert.equal(statusById.get("wikimedia"), "offline-fallback");
		assert.equal(statusById.get("leifiphysik"), "skipped");
		assert.equal(statusById.get("phet"), "skipped");
		assert.equal(statusById.get("geogebra"), "skipped");
		assert.equal(statusById.get("lernwerk-local"), "matched");

		assert.equal(result.items[0]?.id, "vis_weimar_timeline");
		assert.ok(
			result.items.some((item) => item.id === "vis_ref_weimar_constitution"),
		);
	});

	it("supports a pluggable onlineAdapter and degrades gracefully if a service throws", async () => {
		const queriedOrder: string[] = [];
		const liveItem: VerifiedVisualItem = {
			id: "vis_live_leifi_newton",
			provider: "leifiphysik",
			providerLabel: "LEIFIphysik (Live)",
			title: "Newtonsche Axiome — Interaktives Experiment",
			subtitle: "Live abgerufene LEIFIphysik-Ressource.",
			subjectId: "subj_physik",
			topicKeywords: ["newton", "kraft"],
			kind: "verified-reference",
			sourceUrl: "https://www.leifiphysik.de/mechanik/kraft-und-bewegungsanderung",
			attribution: "LEIFIphysik",
			license: "Bildungslizenz LEIFIphysik",
			verified: true,
			priority: 5,
		};

		const result = await queryVerifiedVisuals({
			subjectId: "subj_physik",
			query: "Newtonsche Gesetze",
			allowOnlineQuery: true,
			onlineAdapter: async (service) => {
				queriedOrder.push(service.id);
				if (service.id === "zebis") {
					throw new Error("Simulated offline timeout");
				}
				if (service.id === "leifiphysik") {
					return [liveItem, liveItem]; // duplicate should be deduplicated
				}
				return [];
			},
		});

		assert.deepEqual(queriedOrder, [
			"zebis",
			"leifiphysik",
			"phet",
			"geogebra",
			"wikimedia",
		]);

		const statusById = new Map(
			result.queriedServices.map((s) => [s.id, s.status]),
		);
		assert.equal(statusById.get("zebis"), "offline-fallback");
		assert.equal(statusById.get("leifiphysik"), "matched");
		assert.equal(statusById.get("phet"), "offline-fallback");
		assert.equal(statusById.get("lernwerk-local"), "matched");

		const liveCount = result.items.filter(
			(item) => item.id === "vis_live_leifi_newton",
		).length;
		assert.equal(liveCount, 1);
		assert.equal(result.items[0]?.id, "vis_live_leifi_newton");
	});
});

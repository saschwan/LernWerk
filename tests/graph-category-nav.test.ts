import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { computeFocusTransform } from "../components/graph-canvas.ts";
import {
	buildGraphCategoryAtlas,
	resolveInitialCategoryId,
	type GraphAtlasCategory,
	type GraphCategorySubjectInput,
	type GraphNodeStatusInfo,
} from "../components/graph-category-nav.tsx";
import type { GraphNode, GraphSnapshot, SourceOrganization } from "../src/core/index.ts";

function makeNode(id: string, name: string, statement: string, chatId: string): GraphNode {
	return {
		id,
		name,
		statement,
		aliases: [],
		createdAt: "2026-01-01T00:00:00.000Z",
		provenance: [{ chatId, messageId: "" }],
	};
}

function makeSnapshot(partial: Partial<GraphSnapshot> = {}): GraphSnapshot {
	const propositions = partial.propositions ?? [];
	return {
		nodes: partial.nodes ?? propositions,
		propositions,
		edges: partial.edges ?? [],
		logicalEdges: partial.logicalEdges ?? [],
		impLinks: partial.impLinks ?? [],
		chains: partial.chains ?? [],
		sessions: partial.sessions ?? {},
		fileSources: partial.fileSources ?? {},
		nodeSessions: partial.nodeSessions ?? {},
		clusters: partial.clusters ?? [],
		positions: partial.positions,
	};
}

describe("computeFocusTransform", () => {
	test("returns null for empty nodes or invalid viewport dimensions", () => {
		assert.equal(computeFocusTransform([], 800, 600), null);
		assert.equal(computeFocusTransform([{ x: 10, y: 20 }], 0, 600), null);
		assert.equal(computeFocusTransform([{ x: 10, y: 20 }], 800, -10), null);
		assert.equal(computeFocusTransform([{ x: Number.NaN, y: 5 }], 800, 600), null);
	});

	test("centers a single node at a calm, clamped zoom level", () => {
		const t = computeFocusTransform([{ x: 50, y: -30 }], 800, 600, 80);
		assert.ok(t);
		assert.ok(Number.isFinite(t.k) && t.k >= 1.5 && t.k <= 4.5, `unexpected k=${t.k}`);
		// World point (50, -30) maps to viewport center (400, 300).
		assert.ok(Math.abs(50 * t.k + t.x - 400) < 1e-9);
		assert.ok(Math.abs(-30 * t.k + t.y - 300) < 1e-9);
	});

	test("frames a multi-node cluster accurately with padding", () => {
		const nodes = [
			{ x: 0, y: 0 },
			{ x: 400, y: 200 },
		];
		// Available 800x400 with 100px padding -> k = min(800/400, 400/200) = 2
		const t = computeFocusTransform(nodes, 1000, 600, 100);
		assert.ok(t);
		assert.ok(Math.abs(t.k - 2) < 1e-9, `k=${t.k}`);
		// Cluster center (200, 100) maps to viewport center (500, 300).
		assert.ok(Math.abs(200 * t.k + t.x - 500) < 1e-9);
		assert.ok(Math.abs(100 * t.k + t.y - 300) < 1e-9);
	});

	test("clamps extreme zoom values for huge or microscopic clusters", () => {
		const huge = computeFocusTransform(
			[
				{ x: -100_000, y: 0 },
				{ x: 100_000, y: 0 },
			],
			800,
			600,
			80,
		);
		assert.ok(huge);
		assert.ok(huge.k >= 0.08 && huge.k <= 4.5, `huge k=${huge.k}`);

		const tiny = computeFocusTransform(
			[
				{ x: 10, y: 10 },
				{ x: 11, y: 11 },
			],
			800,
			600,
			80,
		);
		assert.ok(tiny);
		assert.ok(tiny.k <= 4.5 && tiny.k > 0, `tiny k=${tiny.k}`);
	});

	test("handles excessive padding without producing negative or NaN scales", () => {
		const t = computeFocusTransform(
			[
				{ x: 0, y: 0 },
				{ x: 100, y: 100 },
			],
			300,
			200,
			500,
		);
		assert.ok(t);
		assert.ok(t.k > 0 && Number.isFinite(t.k));
		assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y));
	});
});

describe("buildGraphCategoryAtlas", () => {
	test("returns empty array for an empty snapshot", () => {
		const atlas = buildGraphCategoryAtlas({ snapshot: makeSnapshot() });
		assert.deepEqual(atlas, []);
	});

	test("groups clusters into top-level folders matched to subjects by folderId and case-insensitive name, with unfiled fallback", () => {
		const n1 = makeNode("n_1", "Scheitelpunktform", "f(x) = a(x-d)^2 + e", "chat_quad");
		const n2 = makeNode("n_2", "Diskriminante", "D = b^2 - 4ac bestimmt Nullstellen", "chat_quad");
		const n3 = makeNode("n_3", "Ableitung", "Steigung der Tangente im Punkt", "chat_calc");
		const n4 = makeNode("n_4", "Mitose", "Zellteilung mit zwei identischen Tochterzellen", "chat_bio");
		const n5 = makeNode("n_5", "Gedankenexperiment", "Freies unzugeordnetes Konzept", "src_notes_1");

		const snapshot = makeSnapshot({
			propositions: [n1, n2, n3, n4, n5],
			sessions: {
				chat_quad: "Quadratische Funktionen",
				chat_calc: "Differentialrechnung",
				chat_bio: "Zellbiologie",
			},
			fileSources: {
				src_notes_1: "/notes/misc/philosophie.md",
			},
			nodeSessions: {
				n_1: ["chat_quad"],
				n_2: ["chat_quad"],
				n_3: ["chat_calc"],
				n_4: ["chat_bio"],
				n_5: ["src_notes_1"],
			},
			clusters: [
				{ id: "chat_quad", label: "Quadratische Funktionen", members: ["n_1", "n_2"] },
				{ id: "chat_calc", label: "Differentialrechnung", members: ["n_3"] },
				{ id: "chat_bio", label: "Zellbiologie", members: ["n_4"] },
			],
			chains: [
				{
					id: "arg_1",
					premises: ["n_1"],
					conclusion: "n_2",
					provenance: [{ chatId: "chat_quad", messageId: "" }],
					createdAt: "2026-01-01T00:00:00.000Z",
				},
				{
					id: "arg_2",
					premises: ["n_2"],
					conclusion: "n_3",
					provenance: [{ chatId: "chat_calc", messageId: "" }],
					createdAt: "2026-01-01T00:00:00.000Z",
				},
				{
					id: "arg_3",
					premises: ["n_4"],
					conclusion: "n_5",
					provenance: [{ chatId: "chat_bio", messageId: "" }],
					createdAt: "2026-01-01T00:00:00.000Z",
				},
			],
		});

		const organization: SourceOrganization = {
			version: 1,
			folders: [
				{ id: "f_math", name: "Mathematik", parentId: null, createdAt: "2026-01-01T00:00:00.000Z" },
				{ id: "f_math_sub", name: "Analysis", parentId: "f_math", createdAt: "2026-01-01T00:00:00.000Z" },
				{ id: "f_bio", name: "biologie", parentId: null, createdAt: "2026-01-01T00:00:00.000Z" },
			],
			placements: {
				chat_quad: { folderId: "f_math" },
				chat_calc: { folderId: "f_math_sub" }, // nested subfolder rolls up to top-level f_math
				chat_bio: { folderId: "f_bio" },
			},
		};

		const subjects: GraphCategorySubjectInput[] = [
			{ id: "sub_math", name: "Mathematik", hue: 220, folderId: "f_math", shortCode: "MA" },
			{ id: "sub_bio", name: "Biologie", hue: 140, shortCode: "BIO" }, // matches f_bio by case-insensitive name
		];

		const nodeStatuses: Record<string, GraphNodeStatusInfo> = {
			n_1: { status: "mastered" },
			n_2: { status: "struggling" },
			n_3: { status: "mastered" },
			n_4: { status: "in_progress" },
		};

		const atlas = buildGraphCategoryAtlas({
			snapshot,
			organization,
			subjects,
			nodeStatuses,
		});

		assert.equal(atlas.length, 3);
		assert.deepEqual(
			atlas.map((c) => c.id),
			["sub_math", "sub_bio", "__unfiled__"],
		);

		const math = atlas[0]!;
		assert.equal(math.name, "Mathematik");
		assert.equal(math.shortCode, "MA");
		assert.equal(math.hue, 220);
		assert.equal(math.folderId, "f_math");
		assert.equal(math.clusters.length, 2);
		assert.equal(math.nodeIds.length, 3);
		// Chains arg_1 (n_1->n_2) and arg_2 (n_2->n_3) deduplicated at category level.
		assert.equal(math.chainCount, 2);
		assert.equal(math.masteredCount, 2);
		assert.equal(math.strugglingCount, 1);

		const quadCluster = math.clusters.find((c) => c.id === "chat_quad")!;
		assert.equal(quadCluster.nodeIds.length, 2);
		assert.equal(quadCluster.chainCount, 2); // arg_1 internal + arg_2 bridge touching n_2
		assert.equal(quadCluster.masteredCount, 1);
		assert.equal(quadCluster.strugglingCount, 1);

		const bio = atlas[1]!;
		assert.equal(bio.name, "Biologie");
		assert.equal(bio.shortCode, "BIO");
		assert.equal(bio.hue, 140);
		assert.equal(bio.folderId, "f_bio");
		assert.equal(bio.chainCount, 1); // arg_3 touching n_4
		assert.equal(bio.masteredCount, 0);
		assert.equal(bio.strugglingCount, 0);
		assert.equal(bio.clusters[0]!.nodes[0]!.status, "in_progress");

		const unfiled = atlas[2]!;
		assert.equal(unfiled.name, "Weitere Themen");
		assert.equal(unfiled.folderId, null);
		assert.equal(unfiled.clusters.length, 1);
		assert.equal(unfiled.clusters[0]!.label, "philosophie.md");
		assert.equal(unfiled.nodeIds.length, 1);
		assert.equal(unfiled.chainCount, 1); // arg_3 touching n_5
		assert.equal(unfiled.clusters[0]!.nodes[0]!.status, "neutral");
	});

	test("promotes each cluster to a top-level navigable category when no folders exist", () => {
		const n1 = makeNode("n_a", "Energieerhaltung", "Energie geht nicht verloren", "chat_phys");
		const n2 = makeNode("n_b", "Impulserhaltung", "Gesamtimpuls bleibt konstant", "chat_phys");
		const n3 = makeNode("n_c", "Kategorischer Imperativ", "Handle nur nach der Maxime...", "chat_phil");

		const snapshot = makeSnapshot({
			propositions: [n1, n2, n3],
			clusters: [
				{ id: "chat_phys", label: "Mechanik", members: ["n_a", "n_b"] },
				{ id: "chat_phil", label: "Ethik", members: ["n_c"] },
			],
			chains: [
				{
					id: "arg_p",
					premises: ["n_a"],
					conclusion: "n_b",
					provenance: [{ chatId: "chat_phys", messageId: "" }],
					createdAt: "2026-01-01T00:00:00.000Z",
				},
			],
		});

		const atlas = buildGraphCategoryAtlas({
			snapshot,
			organization: { version: 1, folders: [], placements: {} },
		});

		assert.equal(atlas.length, 2);
		// Larger cluster first
		assert.equal(atlas[0]!.id, "chat_phys");
		assert.equal(atlas[0]!.name, "Mechanik");
		assert.equal(atlas[0]!.folderId, null);
		assert.equal(atlas[0]!.clusters.length, 1);
		assert.equal(atlas[0]!.nodeIds.length, 2);
		assert.equal(atlas[0]!.chainCount, 1);

		assert.equal(atlas[1]!.id, "chat_phil");
		assert.equal(atlas[1]!.name, "Ethik");
		assert.equal(atlas[1]!.nodeIds.length, 1);
		assert.equal(atlas[1]!.chainCount, 0);
	});

	test("supports English fallback label for unfiled topics when locale is en", () => {
		const n1 = makeNode("n_1", "Node A", "Statement A", "chat_unfiled");
		const snapshot = makeSnapshot({
			propositions: [n1],
			clusters: [{ id: "chat_unfiled", label: "Loose Session", members: ["n_1"] }],
		});
		const organization: SourceOrganization = {
			version: 1,
			folders: [{ id: "f_1", name: "Math", parentId: null, createdAt: "2026-01-01T00:00:00.000Z" }],
			placements: {},
		};
		const atlas = buildGraphCategoryAtlas({ snapshot, organization, locale: "en" });
		assert.equal(atlas.length, 1);
		assert.equal(atlas[0]!.name, "Other Topics");
	});
});

describe("resolveInitialCategoryId", () => {
	const sampleAtlas: GraphAtlasCategory[] = [
		{
			id: "subj_mathe",
			name: "Mathematik",
			shortCode: "MA",
			hue: 220,
			folderId: "f_mathe",
			clusters: [],
			nodeIds: ["n_1", "n_2"],
			chainCount: 1,
			masteredCount: 1,
			strugglingCount: 0,
		},
		{
			id: "subj_bio",
			name: "Biologie",
			shortCode: "BIO",
			hue: 140,
			folderId: "f_bio",
			clusters: [],
			nodeIds: ["n_3"],
			chainCount: 0,
			masteredCount: 0,
			strugglingCount: 0,
		},
		{
			id: "f_mathe",
			name: "Duplikat-Ordner-ID",
			hue: 30,
			folderId: null,
			clusters: [],
			nodeIds: ["n_4"],
			chainCount: 0,
			masteredCount: 0,
			strugglingCount: 0,
		},
	];

	test("matches by exact id, folderId, or case-insensitive name", () => {
		assert.equal(resolveInitialCategoryId(sampleAtlas, "subj_mathe"), "subj_mathe");
		assert.equal(resolveInitialCategoryId(sampleAtlas, "  subj_bio  "), "subj_bio");
		assert.equal(resolveInitialCategoryId(sampleAtlas, "f_bio"), "subj_bio");
		assert.equal(resolveInitialCategoryId(sampleAtlas, "mathematik"), "subj_mathe");
		assert.equal(resolveInitialCategoryId(sampleAtlas, "  BIOLOGIE "), "subj_bio");
	});

	test("prefers exact id over folderId when both exist", () => {
		assert.equal(resolveInitialCategoryId(sampleAtlas, "f_mathe"), "f_mathe");
	});

	test("returns null for unknown, blank, nullish queries or empty atlas", () => {
		assert.equal(resolveInitialCategoryId(sampleAtlas, "physik"), null);
		assert.equal(resolveInitialCategoryId(sampleAtlas, ""), null);
		assert.equal(resolveInitialCategoryId(sampleAtlas, "   "), null);
		assert.equal(resolveInitialCategoryId(sampleAtlas, null), null);
		assert.equal(resolveInitialCategoryId(sampleAtlas, undefined), null);
		assert.equal(resolveInitialCategoryId([], "subj_mathe"), null);
	});
});

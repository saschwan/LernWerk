import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	classChatIdsFromState,
	filterGraphSnapshotForStudent,
	studentChatIdsFromState,
	type GraphSnapshot,
	type SchoolState,
} from "../src/core/index.ts";

function buildFixtureSnapshot(): GraphSnapshot {
	const pMia1 = {
		id: "n_mia_1",
		name: "Stellenwert bis 1 Million",
		statement: "Jede Ziffer hat je nach Stelle einen zehnmal grösseren Wert.",
		aliases: [],
		createdAt: "2026-03-10T08:00:00Z",
		provenance: [{ chatId: "chat_mia_1", messageId: "m1" }],
	};
	const pMia2 = {
		id: "n_mia_2",
		name: "Zahlen am Zahlenstrahl ordnen",
		statement: "Grössere Zahlen stehen auf dem Zahlenstrahl weiter rechts.",
		aliases: [],
		createdAt: "2026-03-10T08:05:00Z",
		provenance: [{ chatId: "chat_mia_1", messageId: "m2" }],
	};
	const pLukas1 = {
		id: "n_lukas_1",
		name: "Verdunstung im Wasserkreislauf",
		statement: "Sonnenwärme lässt Wasser aus Seen und Meeren aufsteigen.",
		aliases: [],
		createdAt: "2026-03-10T09:00:00Z",
		provenance: [{ chatId: "chat_lukas_1", messageId: "m3" }],
	};
	const pShared = {
		id: "n_shared_1",
		name: "Überschlagsrechnung",
		statement: "Runden vor dem Rechnen hilft, Ergebnisse schnell zu prüfen.",
		aliases: [],
		createdAt: "2026-03-10T08:10:00Z",
		provenance: [
			{ chatId: "chat_mia_1", messageId: "m4" },
			{ chatId: "chat_lukas_1", messageId: "m5" },
		],
	};
	const impMia = {
		id: "arg_mia_1",
		name: "Stellenwert → Zahlenstrahl",
		statement: "Aus dem Stellenwert folgt die Position auf dem Zahlenstrahl.",
		aliases: [],
		createdAt: "2026-03-10T08:06:00Z",
		provenance: [{ chatId: "chat_mia_1", messageId: "" }],
	};
	return {
		propositions: [pMia1, pMia2, pLukas1, pShared],
		nodes: [pMia1, pMia2, pLukas1, pShared, impMia],
		chains: [
			{
				id: "arg_mia_1",
				premises: ["n_mia_1"],
				conclusion: "n_mia_2",
				provenance: [{ chatId: "chat_mia_1", messageId: "" }],
				createdAt: "2026-03-10T08:06:00Z",
			},
		],
		edges: [
			{ from: "n_mia_1", to: "arg_mia_1" },
			{ from: "arg_mia_1", to: "n_mia_2" },
			{ from: "n_lukas_1", to: "n_shared_1" },
		],
		logicalEdges: [
			{ from: "n_mia_1", to: "n_mia_2" },
			{ from: "n_lukas_1", to: "n_shared_1" },
		],
		impLinks: [{ id: "arg_mia_1", premises: ["n_mia_1"], conclusion: "n_mia_2" }],
		sessions: {
			chat_mia_1: "Mia · Zahlenraum",
			chat_lukas_1: "Lukas · Wasserkreislauf",
		},
		fileSources: {},
		nodeSessions: {
			n_mia_1: ["chat_mia_1"],
			n_mia_2: ["chat_mia_1"],
			n_lukas_1: ["chat_lukas_1"],
			n_shared_1: ["chat_mia_1", "chat_lukas_1"],
			arg_mia_1: ["chat_mia_1"],
		},
		clusters: [
			{ id: "chat_mia_1", label: "Mia · Zahlenraum", members: ["n_mia_1", "n_mia_2", "n_shared_1", "arg_mia_1"] },
			{ id: "chat_lukas_1", label: "Lukas · Wasserkreislauf", members: ["n_lukas_1", "n_shared_1"] },
		],
		positions: {
			n_mia_1: { x: 10, y: 20 },
			n_mia_2: { x: 30, y: 40 },
			n_lukas_1: { x: 200, y: 200 },
			n_shared_1: { x: 50, y: 60 },
			arg_mia_1: { x: 20, y: 30 },
		},
	};
}

describe("per-student knowledge graph isolation", () => {
	it("collects chat IDs per student and per class", () => {
		const state = {
			students: [
				{ id: "stu_mia", classId: "cls_4b" },
				{ id: "stu_lukas", classId: "cls_4b" },
				{ id: "stu_lena", classId: "cls_4a" },
			],
			sessionLinks: {
				chat_mia_1: { chatId: "chat_mia_1", studentId: "stu_mia", topicId: "t1" },
				chat_lukas_1: { chatId: "chat_lukas_1", studentId: "stu_lukas", topicId: "t2" },
			},
		} as unknown as Pick<SchoolState, "students" | "sessionLinks">;

		assert.deepEqual([...studentChatIdsFromState(state, "stu_mia")], ["chat_mia_1"]);
		assert.deepEqual([...studentChatIdsFromState(state, "stu_lena")], []);
		assert.deepEqual(
			[...classChatIdsFromState(state, "cls_4b")].sort(),
			["chat_lukas_1", "chat_mia_1"],
		);
		assert.deepEqual([...classChatIdsFromState(state, "cls_4a")], []);
	});

	it("isolates one student's nodes, edges, chains, clusters, and strips foreign provenance", () => {
		const full = buildFixtureSnapshot();
		const miaGraph = filterGraphSnapshotForStudent(full, new Set(["chat_mia_1"]));

		assert.deepEqual(
			miaGraph.propositions.map((p) => p.id).sort(),
			["n_mia_1", "n_mia_2", "n_shared_1"],
		);
		assert.ok(!miaGraph.nodes.some((n) => n.id === "n_lukas_1"));
		assert.equal(miaGraph.chains.length, 1);
		assert.equal(miaGraph.chains[0]!.id, "arg_mia_1");
		assert.equal(miaGraph.edges.length, 2);
		assert.deepEqual(Object.keys(miaGraph.sessions), ["chat_mia_1"]);
		assert.deepEqual(miaGraph.clusters.map((c) => c.id), ["chat_mia_1"]);

		// Shared proposition provenance and nodeSessions must NOT leak chat_lukas_1
		const sharedProp = miaGraph.propositions.find((p) => p.id === "n_shared_1")!;
		assert.deepEqual(sharedProp.provenance, [{ chatId: "chat_mia_1", messageId: "m4" }]);
		assert.deepEqual(miaGraph.nodeSessions["n_shared_1"], ["chat_mia_1"]);
		assert.ok(miaGraph.positions && !("n_lukas_1" in miaGraph.positions));
	});

	it("returns a clean empty snapshot for a fresh student with no sessions", () => {
		const full = buildFixtureSnapshot();
		const lenaGraph = filterGraphSnapshotForStudent(full, new Set());
		assert.equal(lenaGraph.nodes.length, 0);
		assert.equal(lenaGraph.propositions.length, 0);
		assert.equal(lenaGraph.chains.length, 0);
		assert.equal(lenaGraph.clusters.length, 0);
		assert.deepEqual(lenaGraph.sessions, {});
	});
});

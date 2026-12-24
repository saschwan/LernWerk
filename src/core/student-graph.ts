/**
 * Per-student Knowledge Graph isolation (pure, browser-safe).
 *
 * Every proposition and chain in the knowledge graph records provenance
 * `{ chatId, messageId }`, and `SchoolState.sessionLinks` maps each `chatId`
 * to a single `studentId`. Filtering a `GraphSnapshot` to a student's chat IDs
 * guarantees that each learner builds and inspects only their own graph while
 * teachers can inspect any individual student's graph or a whole class.
 */

import type { Cluster, GraphChain, GraphNode, GraphSnapshot, ProvenancePoint } from "./contracts.ts";
import type { SchoolState } from "./school.ts";

/** Collect every chatId belonging to a specific student from school session links. */
export function studentChatIdsFromState(
	state: Pick<SchoolState, "sessionLinks">,
	studentId: string,
): Set<string> {
	const ids = new Set<string>();
	for (const [chatId, link] of Object.entries(state.sessionLinks)) {
		if (link.studentId === studentId) ids.add(chatId);
	}
	return ids;
}

/** Collect every chatId belonging to any student in a specific class. */
export function classChatIdsFromState(
	state: Pick<SchoolState, "students" | "sessionLinks">,
	classId: string,
): Set<string> {
	const studentIds = new Set(
		state.students.filter((s) => s.classId === classId).map((s) => s.id),
	);
	const ids = new Set<string>();
	for (const [chatId, link] of Object.entries(state.sessionLinks)) {
		if (studentIds.has(link.studentId)) ids.add(chatId);
	}
	return ids;
}

function filterProvenance(
	provenance: readonly ProvenancePoint[],
	allowedChatIds: ReadonlySet<string>,
): ProvenancePoint[] {
	return provenance.filter((pt) => allowedChatIds.has(pt.chatId));
}

/**
 * Filter a full GraphSnapshot down to only the propositions, chains, edges,
 * clusters, sessions, and resting positions belonging to `allowedChatIds`.
 * Strips provenance from any other chat so no cross-student session IDs leak.
 */
export function filterGraphSnapshotForStudent(
	snapshot: GraphSnapshot,
	allowedChatIds: ReadonlySet<string>,
): GraphSnapshot {
	if (allowedChatIds.size === 0) {
		return {
			nodes: [],
			propositions: [],
			edges: [],
			logicalEdges: [],
			impLinks: [],
			chains: [],
			sessions: {},
			fileSources: {},
			nodeSessions: {},
			clusters: [],
		};
	}

	// 1. Keep only propositions with provenance in allowedChatIds.
	const propositions: GraphNode[] = [];
	const survivingPropIds = new Set<string>();
	for (const prop of snapshot.propositions) {
		const prov = filterProvenance(prop.provenance, allowedChatIds);
		if (prov.length === 0) continue;
		survivingPropIds.add(prop.id);
		propositions.push({ ...prop, provenance: prov });
	}

	// 2. Keep only chains whose premises & conclusion survived AND whose
	//    provenance (when present) intersects allowedChatIds.
	const chains: GraphChain[] = [];
	const survivingChainIds = new Set<string>();
	for (const chain of snapshot.chains) {
		if (!survivingPropIds.has(chain.conclusion)) continue;
		if (!chain.premises.every((p) => survivingPropIds.has(p))) continue;
		const prov = filterProvenance(chain.provenance, allowedChatIds);
		if (chain.provenance.length > 0 && prov.length === 0) continue;
		survivingChainIds.add(chain.id);
		chains.push({ ...chain, provenance: prov });
	}

	// 3. Rebuild visible canvas nodes (surviving propositions + surviving arg_ nodes).
	const survivingNodeIds = new Set<string>([...survivingPropIds, ...survivingChainIds]);
	const nodes: GraphNode[] = [];
	for (const node of snapshot.nodes) {
		if (!survivingNodeIds.has(node.id)) continue;
		const prov = filterProvenance(node.provenance, allowedChatIds);
		nodes.push({ ...node, provenance: prov });
	}

	// 4. Filter edges, logicalEdges, impLinks strictly to surviving nodes.
	const edges = snapshot.edges.filter(
		(e) => survivingNodeIds.has(e.from) && survivingNodeIds.has(e.to),
	);
	const logicalEdges = snapshot.logicalEdges.filter(
		(e) => survivingPropIds.has(e.from) && survivingPropIds.has(e.to),
	);
	const impLinks = snapshot.impLinks.filter(
		(link) =>
			survivingChainIds.has(link.id) &&
			survivingPropIds.has(link.conclusion) &&
			link.premises.every((p) => survivingPropIds.has(p)),
	);

	// 5. Filter sessions, fileSources, and nodeSessions.
	const sessions: Record<string, string> = {};
	for (const [id, title] of Object.entries(snapshot.sessions)) {
		if (allowedChatIds.has(id)) sessions[id] = title;
	}
	const fileSources: Record<string, string> = {};
	for (const [id, path] of Object.entries(snapshot.fileSources)) {
		if (allowedChatIds.has(id)) fileSources[id] = path;
	}
	const nodeSessions: Record<string, string[]> = {};
	for (const [nodeId, chatIds] of Object.entries(snapshot.nodeSessions)) {
		if (!survivingNodeIds.has(nodeId)) continue;
		const kept = chatIds.filter((id) => allowedChatIds.has(id));
		if (kept.length > 0) nodeSessions[nodeId] = kept;
	}

	// 6. Filter clusters to allowed sessions & surviving members.
	const clusters: Cluster[] = [];
	for (const cluster of snapshot.clusters) {
		if (!allowedChatIds.has(cluster.id)) continue;
		const members = cluster.members.filter((m) => survivingNodeIds.has(m));
		if (members.length === 0) continue;
		clusters.push({ ...cluster, members });
	}

	// 7. Filter resting positions if present.
	let positions: GraphSnapshot["positions"] | undefined;
	if (snapshot.positions) {
		const filtered: Record<string, { x: number; y: number }> = {};
		for (const [nodeId, pos] of Object.entries(snapshot.positions)) {
			if (survivingNodeIds.has(nodeId)) filtered[nodeId] = pos;
		}
		if (Object.keys(filtered).length > 0) positions = filtered;
	}

	return {
		nodes,
		propositions,
		edges,
		logicalEdges,
		impLinks,
		chains,
		sessions,
		fileSources,
		nodeSessions,
		clusters,
		...(positions ? { positions } : {}),
	};
}

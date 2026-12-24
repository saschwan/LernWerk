import {
	classChatIdsFromState,
	filterGraphSnapshotForStudent,
	studentChatIdsFromState,
} from "@/src/core";
import { ensureSchoolState, getAuthUserFromRequest, graphView } from "@/src/server";

/**
 * The home graph view's data endpoint (GET /api/graph).
 *
 * Per-student Knowledge Graph isolation:
 * - Authenticated students ALWAYS receive only the subgraph derived from their
 *   own sessions (`studentChatIdsFromState`), ignoring any `?studentId=` param.
 * - Authenticated teachers can request `?studentId=<id>` to inspect a single
 *   student's personal graph, `?classId=<id>` for a class, or omit both for
 *   the full graph.
 */

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
	const full = graphView();
	const url = new URL(req.url);
	const requestedStudentId = url.searchParams.get("studentId")?.trim() || null;
	const requestedClassId = url.searchParams.get("classId")?.trim() || null;

	const authUser = await getAuthUserFromRequest(req);

	if (authUser?.role === "student" && authUser.studentId) {
		const state = ensureSchoolState();
		const allowed = studentChatIdsFromState(state, authUser.studentId);
		return Response.json(filterGraphSnapshotForStudent(full, allowed));
	}

	if (requestedStudentId && requestedStudentId !== "all") {
		const state = ensureSchoolState();
		const allowed = studentChatIdsFromState(state, requestedStudentId);
		return Response.json(filterGraphSnapshotForStudent(full, allowed));
	}

	if (requestedClassId && requestedClassId !== "all") {
		const state = ensureSchoolState();
		const allowed = classChatIdsFromState(state, requestedClassId);
		return Response.json(filterGraphSnapshotForStudent(full, allowed));
	}

	return Response.json(full);
}

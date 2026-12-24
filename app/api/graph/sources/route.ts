import { emit, studentChatIdsFromState } from "@/src/core";
import {
	deleteSources,
	ensureSchoolState,
	getAuthUserFromRequest,
	readOrganizationAction,
	sourceDirectory,
	SourceDeletionError,
	SourceOrganizationInputError,
} from "@/src/server";

export const dynamic = "force-dynamic";

export async function GET(request?: Request) {
	try {
		const dir = sourceDirectory.read();
		const authUser = request ? await getAuthUserFromRequest(request) : null;
		if (authUser?.role === "student" && authUser.studentId) {
			const allowed = studentChatIdsFromState(ensureSchoolState(), authUser.studentId);
			const placements = Object.fromEntries(
				Object.entries(dir.organization.placements).filter(([id]) => allowed.has(id)),
			);
			return Response.json({
				organization: {
					...dir.organization,
					placements,
				},
				sources: dir.sources.filter((s) => allowed.has(s.id)),
			});
		}
		return Response.json(dir);
	} catch {
		return Response.json({ error: "Could not read source organization." }, { status: 500 });
	}
}

export async function DELETE(request: Request) {
	const authUser = await getAuthUserFromRequest(request);
	if (authUser?.role === "student") {
		return Response.json({ error: "Nur für Lehrkräfte zugänglich." }, { status: 403 });
	}
	try {
		return Response.json(deleteSources(await readOrganizationAction(request)));
	} catch (error) {
		if (error instanceof SourceDeletionError) {
			return Response.json({ error: error.message, code: error.code }, { status: error.status });
		}
		if (error instanceof SourceOrganizationInputError) {
			return Response.json({ error: error.message }, { status: 400 });
		}
		return Response.json(
			{ error: "Could not finish source deletion. Some entries may already have been removed; refresh or retry." },
			{ status: 500 },
		);
	} finally {
		emit("sources-changed", {});
		emit("chats-changed", {});
		emit("activity-changed", {});
	}
}

export async function POST(request: Request) {
	const authUser = await getAuthUserFromRequest(request);
	if (authUser?.role === "student") {
		return Response.json({ error: "Nur für Lehrkräfte zugänglich." }, { status: 403 });
	}
	try {
		return Response.json(sourceDirectory.change(await readOrganizationAction(request)));
	} catch (error) {
		const input = error instanceof SourceOrganizationInputError;
		return Response.json(
			{ error: input ? error.message : "Could not save source organization." },
			{ status: input ? 400 : 500 },
		);
	}
}

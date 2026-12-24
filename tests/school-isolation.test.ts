import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lh-school-isolation-"));
process.env.LH_DATA_DIR = tempDir;
process.env.LH_AUTH_FILE = path.join(tempDir, "auth.json");

const { AUTH_COOKIE_NAME } = await import("../src/core/school-auth.ts");
const { authenticateCredentials, createSessionToken } = await import("../src/server/school-auth.ts");
const { resetDemoClassroom } = await import("../src/server/school.ts");

const stateRoute = await import("../app/api/school/state/route.ts");
const topicsRoute = await import("../app/api/school/topics/route.ts");
const studentsRoute = await import("../app/api/school/students/route.ts");
const classesRoute = await import("../app/api/school/classes/route.ts");
const hooksRoute = await import("../app/api/school/hooks/route.ts");
const alertsRoute = await import("../app/api/school/alerts/route.ts");
const chatsRoute = await import("../app/api/chats/route.ts");
const chatByIdRoute = await import("../app/api/chats/[id]/route.ts");

function cookieRequest(url: string, cookieValue: string, init: RequestInit = {}): Request {
	const headers = new Headers(init.headers);
	headers.set("cookie", `${AUTH_COOKIE_NAME}=${cookieValue}`);
	if (init.body && !headers.has("content-type")) {
		headers.set("content-type", "application/json");
	}
	return new Request(url, { ...init, headers });
}

describe("multi-user school auth isolation", () => {
	let miaToken = "";
	let weberToken = "";

	before(async () => {
		resetDemoClassroom();
		const mia = await authenticateCredentials("mia", "1234");
		assert.ok(mia && mia.role === "student");
		miaToken = await createSessionToken(mia);

		const weber = await authenticateCredentials("weber@schule.ch", "lehrer123");
		assert.ok(weber && weber.role === "teacher");
		weberToken = await createSessionToken(weber);
	});

	after(() => {
		fs.rmSync(tempDir, { recursive: true, force: true });
	});

	it("scopes GET /api/school/state strictly to the logged-in student and strips confidential teacher guidance", async () => {
		const res = await stateRoute.GET(cookieRequest("http://localhost/api/school/state", miaToken));
		assert.equal(res.status, 200);
		const body = (await res.json()) as {
			state: {
				activeRole: string;
				students: Array<{ id: string }>;
				alerts: unknown[];
				topics: Array<{ teacherGuidance: { pedagogicalHints: string; commonMisconceptions: string[] } }>;
			};
		};
		assert.equal(body.state.activeRole, "student");
		assert.deepEqual(body.state.students.map((s) => s.id), ["stu_mia"]);
		assert.equal(body.state.alerts.length, 0);
		for (const topic of body.state.topics) {
			assert.equal(topic.teacherGuidance.pedagogicalHints, "");
			assert.deepEqual(topic.teacherGuidance.commonMisconceptions, []);
		}
	});

	it("returns 403 when a logged-in student calls teacher-only API endpoints", async () => {
		const attempts = await Promise.all([
			topicsRoute.POST(cookieRequest("http://localhost/api/school/topics", miaToken, {
				method: "POST",
				body: JSON.stringify({ title: "Hack", subjectId: "subj_mathe", classId: "cls_9b" }),
			})),
			studentsRoute.POST(cookieRequest("http://localhost/api/school/students", miaToken, {
				method: "POST",
				body: JSON.stringify({ name: "Fake", classId: "cls_9b" }),
			})),
			classesRoute.POST(cookieRequest("http://localhost/api/school/classes", miaToken, {
				method: "POST",
				body: JSON.stringify({ name: "Klasse 99" }),
			})),
			hooksRoute.PUT(cookieRequest("http://localhost/api/school/hooks", miaToken, {
				method: "PUT",
				body: JSON.stringify({ enabled: false }),
			})),
			alertsRoute.GET(cookieRequest("http://localhost/api/school/alerts", miaToken)),
			stateRoute.PUT(cookieRequest("http://localhost/api/school/state", miaToken, {
				method: "PUT",
				body: JSON.stringify({ activeRole: "teacher" }),
			})),
		]);
		for (const res of attempts) {
			assert.equal(res.status, 403);
		}
	});

	it("isolates GET /api/chats and GET /api/chats/[id] so students only read their own sessions", async () => {
		const listRes = await chatsRoute.GET(cookieRequest("http://localhost/api/chats", miaToken));
		assert.equal(listRes.status, 200);
		const listBody = (await listRes.json()) as { chats: Array<{ id: string }> };
		assert.ok(listBody.chats.some((c) => c.id === "chat_demo_mia_mathe"));
		assert.ok(!listBody.chats.some((c) => c.id === "chat_demo_lukas_physik"));

		const ownRes = await chatByIdRoute.GET(
			cookieRequest("http://localhost/api/chats/chat_demo_mia_mathe", miaToken),
			{ params: Promise.resolve({ id: "chat_demo_mia_mathe" }) },
		);
		assert.equal(ownRes.status, 200);

		const peerRes = await chatByIdRoute.GET(
			cookieRequest("http://localhost/api/chats/chat_demo_lukas_physik", miaToken),
			{ params: Promise.resolve({ id: "chat_demo_lukas_physik" }) },
		);
		assert.equal(peerRes.status, 403);
	});

	it("allows authenticated teachers full access to all classes, class creation, and every student thread", async () => {
		const createRes = await classesRoute.POST(cookieRequest("http://localhost/api/school/classes", weberToken, {
			method: "POST",
			body: JSON.stringify({ name: "Klasse 6b", gradeLevel: "6. Klasse", schoolType: "Primarschule" }),
		}));
		assert.equal(createRes.status, 200);

		const miaChatRes = await chatByIdRoute.GET(
			cookieRequest("http://localhost/api/chats/chat_demo_mia_mathe", weberToken),
			{ params: Promise.resolve({ id: "chat_demo_mia_mathe" }) },
		);
		const lukasChatRes = await chatByIdRoute.GET(
			cookieRequest("http://localhost/api/chats/chat_demo_lukas_physik", weberToken),
			{ params: Promise.resolve({ id: "chat_demo_lukas_physik" }) },
		);
		assert.equal(miaChatRes.status, 200);
		assert.equal(lukasChatRes.status, 200);
	});
});

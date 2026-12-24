/**
 * Integration tests for all /api/school/* Next.js route handlers under an
 * isolated temporary LH_DATA_DIR.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const TMP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), "lh-school-api-"));
process.env.LH_DATA_DIR = TMP_DATA;
process.env.LH_AUTH_FILE = path.join(TMP_DATA, "auth.json");
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

const stateRoute = await import("../app/api/school/state/route.ts");
const topicsRoute = await import("../app/api/school/topics/route.ts");
const topicByIdRoute = await import("../app/api/school/topics/[id]/route.ts");
const sessionsRoute = await import("../app/api/school/sessions/route.ts");
const alertsRoute = await import("../app/api/school/alerts/route.ts");
const alertByIdRoute = await import("../app/api/school/alerts/[id]/route.ts");
const studentByIdRoute = await import("../app/api/school/students/[id]/route.ts");
const hooksRoute = await import("../app/api/school/hooks/route.ts");
const demoSeedRoute = await import("../app/api/school/demo-seed/route.ts");

after(() => fs.rmSync(TMP_DATA, { recursive: true, force: true }));

function jsonReq(url: string, method: string, body: unknown): Request {
	return new Request(url, {
		method,
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
}

describe("school REST API routes", () => {
	it("seeds the demo classroom and returns state + overview via GET/PUT /api/school/state", async () => {
		// In NODE_ENV=test, initial GET returns clean empty state without auto-seeding
		const emptyRes = await stateRoute.GET();
		assert.equal(emptyRes.status, 200);
		const emptyData = await emptyRes.json();
		assert.equal(emptyData.state.students.length, 0);

		// Seed demo classroom via POST /api/school/demo-seed
		const seedRes = await demoSeedRoute.POST();
		assert.equal(seedRes.status, 200);
		const seeded = await seedRes.json();
		assert.equal(seeded.state.seededDemo, true);
		assert.equal(
			seeded.state.students.filter((s: { classId: string }) => s.classId === "cls_4b").length,
			5,
		);
		assert.equal(
			seeded.state.topics.filter((t: { classId: string }) => t.classId === "cls_4b").length,
			13,
		);
		assert.equal(seeded.overview.kpis.totalStudents, 5);
		assert.equal(seeded.overview.kpis.openAlertsCount, 3);

		// GET /api/school/state reflects seeded data
		const getRes = await stateRoute.GET();
		assert.equal(getRes.status, 200);
		const fetched = await getRes.json();
		assert.equal(fetched.state.activeRole, "teacher");
		assert.equal(fetched.overview.kpis.totalStudents, 5);

		// PUT /api/school/state switches role and activeStudentId
		const putRes = await stateRoute.PUT(
			jsonReq("http://localhost/api/school/state", "PUT", {
				activeRole: "student",
				activeStudentId: "stu_klara",
			}),
		);
		assert.equal(putRes.status, 200);
		const updated = await putRes.json();
		assert.equal(updated.state.activeRole, "student");
		assert.equal(updated.state.activeStudentId, "stu_klara");

		// Invalid role returns 400
		const badRoleRes = await stateRoute.PUT(
			jsonReq("http://localhost/api/school/state", "PUT", { activeRole: "admin" }),
		);
		assert.equal(badRoleRes.status, 400);

		// Unknown student returns 404
		const missingStudentRes = await stateRoute.PUT(
			jsonReq("http://localhost/api/school/state", "PUT", { activeStudentId: "stu_does_not_exist" }),
		);
		assert.equal(missingStudentRes.status, 404);
	});

	it("supports curriculum topic create, update, delete, and 400/404 validation", async () => {
		// Validation: missing title -> 400
		const badCreate = await topicsRoute.POST(
			jsonReq("http://localhost/api/school/topics", "POST", { subjectId: "subj_mathe" }),
		);
		assert.equal(badCreate.status, 400);

		// Create new topic
		const createRes = await topicsRoute.POST(
			jsonReq("http://localhost/api/school/topics", "POST", {
				subjectId: "subj_mathe",
				classId: "cls_4b",
				title: "Satz des Pythagoras",
				category: "Geometrie",
				description: "Hypotenuse und Katheten sicher berechnen.",
				estimatedMinutes: 30,
				difficulty: "basis",
				releaseStatus: "available",
			}),
		);
		assert.equal(createRes.status, 200);
		const created = await createRes.json();
		assert.ok(created.topic.id.startsWith("top_"));
		assert.equal(created.topic.title, "Satz des Pythagoras");
		assert.equal(created.state.topics.some((t: { id: string }) => t.id === created.topic.id), true);

		// Update topic via PUT /api/school/topics/[id]
		const updateRes = await topicByIdRoute.PUT(
			jsonReq(`http://localhost/api/school/topics/${created.topic.id}`, "PUT", {
				title: "Satz des Pythagoras (Vertiefung)",
				difficulty: "erweitert",
				releaseStatus: "recommended",
			}),
			{ params: Promise.resolve({ id: created.topic.id }) },
		);
		assert.equal(updateRes.status, 200);
		const updated = await updateRes.json();
		assert.equal(updated.topic.id, created.topic.id);
		assert.equal(updated.topic.title, "Satz des Pythagoras (Vertiefung)");
		assert.equal(updated.topic.difficulty, "erweitert");
		assert.equal(updated.topic.releaseStatus, "recommended");

		// Delete topic via DELETE /api/school/topics/[id]
		const deleteRes = await topicByIdRoute.DELETE(
			new Request(`http://localhost/api/school/topics/${created.topic.id}`, { method: "DELETE" }),
			{ params: Promise.resolve({ id: created.topic.id }) },
		);
		assert.equal(deleteRes.status, 200);
		const deleted = await deleteRes.json();
		assert.equal(deleted.deleted, true);
		assert.equal(deleted.state.topics.some((t: { id: string }) => t.id === created.topic.id), false);

		// Deleting non-existent topic returns 404
		const missingDelete = await topicByIdRoute.DELETE(
			new Request("http://localhost/api/school/topics/top_missing", { method: "DELETE" }),
			{ params: Promise.resolve({ id: "top_missing" }) },
		);
		assert.equal(missingDelete.status, 404);
	});

	it("launches student topic sessions, defaults studentId to activeStudentId, and reuses existing sessions", async () => {
		// Active student is currently stu_klara (from first test)
		const firstRes = await sessionsRoute.POST(
			jsonReq("http://localhost/api/school/sessions", "POST", {
				topicId: "top_4b_nmg_wasser",
			}),
		);
		assert.equal(firstRes.status, 200);
		const first = await firstRes.json();
		assert.equal(first.reused, false);
		assert.equal(first.student.id, "stu_klara");
		assert.equal(first.topic.id, "top_4b_nmg_wasser");
		assert.ok(first.chatId);

		// Second call with explicit studentId reuses the exact same session
		const secondRes = await sessionsRoute.POST(
			jsonReq("http://localhost/api/school/sessions", "POST", {
				studentId: "stu_klara",
				topicId: "top_4b_nmg_wasser",
				mode: "teach",
			}),
		);
		assert.equal(secondRes.status, 200);
		const second = await secondRes.json();
		assert.equal(second.reused, true);
		assert.equal(second.chatId, first.chatId);

		// Practice mode creates a separate session
		const practiceRes = await sessionsRoute.POST(
			jsonReq("http://localhost/api/school/sessions", "POST", {
				studentId: "stu_klara",
				topicId: "top_4b_nmg_wasser",
				mode: "practice",
			}),
		);
		assert.equal(practiceRes.status, 200);
		const practice = await practiceRes.json();
		assert.equal(practice.reused, false);
		assert.notEqual(practice.chatId, first.chatId);

		// Missing topicId -> 400; unknown topicId -> 404
		assert.equal(
			(await sessionsRoute.POST(jsonReq("http://localhost/api/school/sessions", "POST", {}))).status,
			400,
		);
		assert.equal(
			(
				await sessionsRoute.POST(
					jsonReq("http://localhost/api/school/sessions", "POST", { topicId: "top_unknown" }),
				)
			).status,
			404,
		);
	});

	it("handles manual help requests, alert triage + impulse, student updates, hook config, and class scan", async () => {
		// Create manual help request
		const helpRes = await alertsRoute.POST(
			jsonReq("http://localhost/api/school/alerts", "POST", {
				action: "help_request",
				topicId: "top_4b_ma_addsub",
				chatId: "chat_demo_klara_mathe",
				message: "Ich hänge beim Borgen über Nullen fest.",
			}),
		);
		assert.equal(helpRes.status, 200);
		const helpData = await helpRes.json();
		assert.equal(helpData.alert.severity, "kritisch");
		assert.equal(helpData.alert.studentId, "stu_klara");
		assert.deepEqual(helpData.alert.signals, ["help_requested"]);

		// GET /api/school/alerts lists the created alert
		const listRes = await alertsRoute.GET();
		assert.equal(listRes.status, 200);
		const listed = await listRes.json();
		assert.equal(listed.alerts.some((a: { id: string }) => a.id === helpData.alert.id), true);

		// PATCH /api/school/alerts/[id] updates status, teacherNote, and attaches impulse
		const patchRes = await alertByIdRoute.PATCH(
			jsonReq(`http://localhost/api/school/alerts/${helpData.alert.id}`, "PATCH", {
				status: "resolved",
				teacherNote: "Im Einzelgespräch geklärt.",
				sendImpulse: "Noch ein Beispiel mit einfachem Faktor 2 rechnen lassen.",
			}),
			{ params: Promise.resolve({ id: helpData.alert.id }) },
		);
		assert.equal(patchRes.status, 200);
		const patched = await patchRes.json();
		assert.equal(patched.alert.status, "resolved");
		assert.equal(patched.alert.teacherNote, "Im Einzelgespräch geklärt.");
		assert.ok(patched.impulse);
		assert.match(patched.impulse.message, /Faktor 2/);

		// Unknown alert -> 404; invalid status -> 400
		assert.equal(
			(
				await alertByIdRoute.PATCH(
					jsonReq("http://localhost/api/school/alerts/alert_missing", "PATCH", { status: "resolved" }),
					{ params: Promise.resolve({ id: "alert_missing" }) },
				)
			).status,
			404,
		);
		assert.equal(
			(
				await alertByIdRoute.PATCH(
					jsonReq(`http://localhost/api/school/alerts/${helpData.alert.id}`, "PATCH", {
						status: "invalid_status",
					}),
					{ params: Promise.resolve({ id: helpData.alert.id }) },
				)
			).status,
			400,
		);

		// PUT /api/school/students/[id] updates profile, assignedTopicIds & topic overrides
		const stuPutRes = await studentByIdRoute.PUT(
			jsonReq("http://localhost/api/school/students/stu_mia", "PUT", {
				teacherNote: "Mehr visuelle Hilfen einsetzen",
				weeklyGoalMinutes: 120,
				assignedTopicIds: ["top_4b_ma_zahlen", "top_4b_ma_addsub", "top_4b_nmg_wasser"],
				topicOverrides: {
					top_4b_ma_addsub: { difficultyOverride: "basis", extraHint: "Mit Stellenwerttafel starten." },
				},
			}),
			{ params: Promise.resolve({ id: "stu_mia" }) },
		);
		assert.equal(stuPutRes.status, 200);
		const stuPut = await stuPutRes.json();
		assert.equal(stuPut.student.teacherNote, "Mehr visuelle Hilfen einsetzen");
		assert.equal(stuPut.student.weeklyGoalMinutes, 120);
		assert.deepEqual(stuPut.student.assignedTopicIds, [
			"top_4b_ma_zahlen",
			"top_4b_ma_addsub",
			"top_4b_nmg_wasser",
		]);
		assert.equal(stuPut.student.topicOverrides.top_4b_ma_addsub.difficultyOverride, "basis");

		// POST /api/school/students/[id] sends a teacher impulse
		const impulseRes = await studentByIdRoute.POST(
			jsonReq("http://localhost/api/school/students/stu_mia", "POST", {
				topicId: "top_4b_ma_addsub",
				message: "Bitte zuerst den geborgten Zehner markieren.",
			}),
			{ params: Promise.resolve({ id: "stu_mia" }) },
		);
		assert.equal(impulseRes.status, 200);
		const impulseData = await impulseRes.json();
		assert.ok(impulseData.impulse.id.startsWith("imp_"));
		assert.match(impulseData.impulse.message, /Zehner/);

		// PUT /api/school/hooks updates hook config
		const hookRes = await hooksRoute.PUT(
			jsonReq("http://localhost/api/school/hooks", "PUT", {
				enabled: true,
				wrongAnswerStreakThreshold: 3,
				webhookUrl: "https://schule.example.de/hooks/alerts",
			}),
		);
		assert.equal(hookRes.status, 200);
		const hookData = await hookRes.json();
		assert.equal(hookData.hookConfig.wrongAnswerStreakThreshold, 3);
		assert.equal(hookData.hookConfig.webhookUrl, "https://schule.example.de/hooks/alerts");

		// Invalid hook field -> 400
		assert.equal(
			(
				await hooksRoute.PUT(
					jsonReq("http://localhost/api/school/hooks", "PUT", { enabled: "yes" }),
				)
			).status,
			400,
		);

		// POST /api/school/alerts with action="scan" scans all sessions
		const scanRes = await alertsRoute.POST(
			jsonReq("http://localhost/api/school/alerts", "POST", { action: "scan" }),
		);
		assert.equal(scanRes.status, 200);
		const scanData = await scanRes.json();
		assert.ok(scanData.scanned >= 10);
		assert.equal(typeof scanData.alertsCreatedOrUpdated, "number");
		assert.ok(Array.isArray(scanData.openAlerts));
		assert.ok(scanData.state);
		assert.ok(scanData.overview);

		// Invalid action -> 400
		assert.equal(
			(
				await alertsRoute.POST(
					jsonReq("http://localhost/api/school/alerts", "POST", { action: "unknown" }),
				)
			).status,
			400,
		);
	});
});

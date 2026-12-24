/**
 * Unit & integration tests for school authentication, salted scrypt credentials,
 * HS256 JWT sessions, role/chat isolation, HTTP guards, and Gemini auto-config.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";

const TMP_DATA = fs.mkdtempSync(path.join(os.tmpdir(), "lh-school-auth-"));
process.env.LH_DATA_DIR = TMP_DATA;
process.env.LH_AUTH_FILE = path.join(TMP_DATA, "auth.json");
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

const coreAuth = await import("../src/core/school-auth.ts");
const serverAuth = await import("../src/server/school-auth.ts");
const settingsStore = await import("../src/store/settings.ts");

after(() => fs.rmSync(TMP_DATA, { recursive: true, force: true }));

describe("school-auth: hashing, JWT, credentials, isolation, and guards", () => {
	it("hashes and verifies passwords/PINs with salted scrypt and constant-time comparison", () => {
		const hashA = serverAuth.hashSecret("lehrer123");
		const hashB = serverAuth.hashSecret("lehrer123");

		assert.notEqual(hashA, hashB, "each hash must use a fresh random salt");
		assert.ok(hashA.startsWith("scrypt$"));
		assert.equal(serverAuth.verifySecret("lehrer123", hashA), true);
		assert.equal(serverAuth.verifySecret("lehrer123", hashB), true);
		assert.equal(serverAuth.verifySecret("wrong123", hashA), false);
		assert.equal(serverAuth.verifySecret("", hashA), false);
		assert.equal(serverAuth.verifySecret("lehrer123", "not-a-valid-hash"), false);
		assert.equal(serverAuth.verifySecret("lehrer123", "scrypt$salt$zzzz"), false);
	});

	it("signs and verifies HS256 JWT session tokens and rejects tampered or malformed tokens", async () => {
		const teacherUser = {
			id: "acc_teacher_weber",
			username: "weber@schule.ch",
			displayName: "Frau Dr. Weber",
			role: "teacher" as const,
			classId: "cls_9b",
			initials: "DW",
			avatarHue: 182,
		};

		const token = await serverAuth.createSessionToken(teacherUser);
		assert.equal(token.split(".").length, 3);

		// Secret file was auto-generated in LH_DATA_DIR/school/auth-secret.txt
		const secretPath = path.join(TMP_DATA, "school", "auth-secret.txt");
		assert.equal(fs.existsSync(secretPath), true);
		if (process.platform !== "win32") {
			const mode = fs.statSync(secretPath).mode & 0o777;
			assert.equal(mode, 0o600);
		}

		const verified = await serverAuth.verifySessionToken(token);
		assert.deepEqual(verified, teacherUser);

		// Tamper with the payload (middle segment) -> must be rejected
		const parts = token.split(".");
		const decodedPayload = JSON.parse(Buffer.from(parts[1]!, "base64url").toString("utf-8")) as Record<
			string,
			unknown
		>;
		decodedPayload.role = "student";
		const tamperedPayload = Buffer.from(JSON.stringify(decodedPayload)).toString("base64url");
		const tamperedToken = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
		assert.equal(await serverAuth.verifySessionToken(tamperedToken), null);

		// Tamper with signature -> must be rejected
		const badSigToken = `${parts[0]}.${parts[1]}.${parts[2]!.slice(0, -2)}AA`;
		assert.equal(await serverAuth.verifySessionToken(badSigToken), null);

		// Empty / malformed tokens -> null
		assert.equal(await serverAuth.verifySessionToken(null), null);
		assert.equal(await serverAuth.verifySessionToken(undefined), null);
		assert.equal(await serverAuth.verifySessionToken("not.a.jwt"), null);
	});

	it("authenticates pre-seeded teachers and students case-insensitively and rejects wrong secrets", async () => {
		const accounts = serverAuth.ensureAuthAccounts();
		assert.equal(accounts.length, 10);

		// Valid teacher by email and by alias, case-insensitive
		const weberByEmail = await serverAuth.authenticateCredentials("WEBER@SCHULE.CH", "lehrer123");
		assert.ok(weberByEmail);
		assert.equal(weberByEmail.role, "teacher");
		assert.equal(weberByEmail.displayName, "Frau Dr. Weber");
		assert.equal(weberByEmail.classId, "cls_4b");

		const weberByAlias = await serverAuth.authenticateCredentials("  weber  ", "lehrer123");
		assert.ok(weberByAlias);
		assert.equal(weberByAlias.id, weberByEmail.id);

		const keller = await serverAuth.authenticateCredentials("keller", "lehrer123");
		assert.ok(keller);
		assert.equal(keller.role, "teacher");
		assert.equal(keller.classId, "class_5a");

		// Valid students (Klasse 4b + Klasse 4a)
		const mia = await serverAuth.authenticateCredentials("MiA", "1234");
		assert.ok(mia);
		assert.equal(mia.role, "student");
		assert.equal(mia.studentId, "stu_mia");
		assert.equal(mia.classId, "cls_4b");

		const lena = await serverAuth.authenticateCredentials("lena", "1234");
		assert.ok(lena);
		assert.equal(lena.role, "student");
		assert.equal(lena.studentId, "stu_lena");
		assert.equal(lena.classId, "class_4a");

		// Wrong password/PIN or unknown username -> null
		assert.equal(await serverAuth.authenticateCredentials("weber@schule.ch", "falsch"), null);
		assert.equal(await serverAuth.authenticateCredentials("mia", "9999"), null);
		assert.equal(await serverAuth.authenticateCredentials("unbekannt", "1234"), null);
		assert.equal(await serverAuth.authenticateCredentials("mia", ""), null);
	});

	it("registers new student accounts with clean unique usernames and hashed PINs", async () => {
		const first = serverAuth.registerStudentAccount({
			studentId: "stu_tim_1",
			name: "Tim Becker",
			classId: "class_8c",
			initials: "TB",
			avatarHue: 210,
		});
		assert.equal(first.username, "tim");
		assert.equal(first.pin, "1234");

		const authedTim = await serverAuth.authenticateCredentials("TIM", "1234");
		assert.ok(authedTim);
		assert.equal(authedTim.studentId, "stu_tim_1");
		assert.equal(authedTim.displayName, "Tim Becker");
		assert.equal(authedTim.role, "student");

		// Second student with same first name gets first.last
		const second = serverAuth.registerStudentAccount({
			studentId: "stu_tim_2",
			name: "Tim Müller",
			classId: "class_8c",
			initials: "TM",
			avatarHue: 120,
			pin: "4821",
		});
		assert.equal(second.username, "tim.mueller");
		assert.equal(second.pin, "4821");

		assert.equal(await serverAuth.authenticateCredentials("tim.mueller", "1234"), null);
		const authedTim2 = await serverAuth.authenticateCredentials("tim.mueller", "4821");
		assert.ok(authedTim2);
		assert.equal(authedTim2.studentId, "stu_tim_2");

		// Third student colliding on both first and first.last gets numeric suffix
		const third = serverAuth.registerStudentAccount({
			studentId: "stu_tim_3",
			name: "Tim Müller",
			classId: "class_8c",
			initials: "TM",
			avatarHue: 60,
		});
		assert.equal(third.username, "tim.mueller2");
	});

	it("enforces strict role & per-chat isolation via canAccessTeacherSurface and canAccessSchoolChat", () => {
		const teacher = {
			id: "acc_teacher_weber",
			username: "weber@schule.ch",
			displayName: "Frau Dr. Weber",
			role: "teacher" as const,
			classId: "cls_9b",
			initials: "DW",
			avatarHue: 182,
		};
		const mia = {
			id: "acc_stu_mia",
			username: "mia",
			displayName: "Mia Weber",
			role: "student" as const,
			studentId: "stu_mia",
			classId: "cls_9b",
			initials: "MW",
			avatarHue: 340,
		};
		const lukas = {
			id: "acc_stu_lukas",
			username: "lukas",
			displayName: "Lukas Brenner",
			role: "student" as const,
			studentId: "stu_lukas",
			classId: "cls_9b",
			initials: "LB",
			avatarHue: 205,
		};

		const sessionLinks = {
			chat_mia_mathe: { studentId: "stu_mia" },
			chat_lukas_physik: { studentId: "stu_lukas" },
		};

		// Teacher surface check
		assert.equal(coreAuth.canAccessTeacherSurface(teacher), true);
		assert.equal(coreAuth.canAccessTeacherSurface(mia), false);
		assert.equal(coreAuth.canAccessTeacherSurface(null), false);

		// Teacher can inspect EVERY student's individual thread
		assert.equal(coreAuth.canAccessSchoolChat(teacher, "chat_mia_mathe", sessionLinks), true);
		assert.equal(coreAuth.canAccessSchoolChat(teacher, "chat_lukas_physik", sessionLinks), true);
		assert.equal(coreAuth.canAccessSchoolChat(teacher, "chat_other", sessionLinks), true);

		// Student can access ONLY own threads, NEVER a peer's or unlinked thread
		assert.equal(coreAuth.canAccessSchoolChat(mia, "chat_mia_mathe", sessionLinks), true);
		assert.equal(coreAuth.canAccessSchoolChat(mia, "chat_lukas_physik", sessionLinks), false);
		assert.equal(coreAuth.canAccessSchoolChat(mia, "chat_unlinked", sessionLinks), false);
		assert.equal(coreAuth.canAccessSchoolChat(mia, "toString", sessionLinks), false);
		assert.equal(coreAuth.canAccessSchoolChat(lukas, "chat_lukas_physik", sessionLinks), true);
		assert.equal(coreAuth.canAccessSchoolChat(lukas, "chat_mia_mathe", sessionLinks), false);

		// Unauthenticated -> always false
		assert.equal(coreAuth.canAccessSchoolChat(null, "chat_mia_mathe", sessionLinks), false);
	});

	it("returns 401 when unauthenticated, 403 for students on teacher guards, and allows teachers", async () => {
		const unauthReq = new Request("http://localhost/api/school/state");
		const unauthAuth = await serverAuth.requireAuthenticatedUser(unauthReq);
		assert.ok("response" in unauthAuth);
		assert.equal(unauthAuth.response.status, 401);

		const unauthTeacher = await serverAuth.requireTeacherUser(unauthReq);
		assert.ok("response" in unauthTeacher);
		assert.equal(unauthTeacher.response.status, 401);

		// Authenticated student -> passes requireAuthenticatedUser, gets 403 on requireTeacherUser
		const mia = await serverAuth.authenticateCredentials("mia", "1234");
		assert.ok(mia);
		const miaToken = await serverAuth.createSessionToken(mia);
		const miaCookie = serverAuth.buildSessionCookieHeader(miaToken);
		assert.ok(miaCookie.startsWith(`${coreAuth.AUTH_COOKIE_NAME}=`));
		assert.ok(miaCookie.includes("HttpOnly"));
		assert.ok(miaCookie.includes("SameSite=Lax"));
		assert.ok(miaCookie.includes("Max-Age=604800"));

		const studentReq = new Request("http://localhost/api/school/topics", {
			headers: { cookie: `other=1; ${coreAuth.AUTH_COOKIE_NAME}=${miaToken}` },
		});
		const studentAuth = await serverAuth.requireAuthenticatedUser(studentReq);
		assert.ok("user" in studentAuth);
		assert.equal(studentAuth.user.studentId, "stu_mia");

		const studentOnTeacherGuard = await serverAuth.requireTeacherUser(studentReq);
		assert.ok("response" in studentOnTeacherGuard);
		assert.equal(studentOnTeacherGuard.response.status, 403);

		// Authenticated teacher -> passes requireTeacherUser
		const weber = await serverAuth.authenticateCredentials("weber@schule.ch", "lehrer123");
		assert.ok(weber);
		const weberToken = await serverAuth.createSessionToken(weber);
		const teacherReq = new Request("http://localhost/api/school/topics", {
			headers: { cookie: `${coreAuth.AUTH_COOKIE_NAME}=${weberToken}` },
		});
		const teacherGuard = await serverAuth.requireTeacherUser(teacherReq);
		assert.ok("user" in teacherGuard);
		assert.equal(teacherGuard.user.role, "teacher");
		assert.equal(teacherGuard.user.username, "weber@schule.ch");

		// Clear cookie header expires immediately
		const cleared = serverAuth.buildClearSessionCookieHeader();
		assert.ok(cleared.startsWith(`${coreAuth.AUTH_COOKIE_NAME}=;`));
		assert.ok(cleared.includes("Max-Age=0"));
	});

	it("returns demo account previews and respects NODE_ENV + existing model settings in ensureDemoGeminiSettings", () => {
		const previews = serverAuth.listDemoAccountPreviews();
		assert.ok(previews.some((p) => p.username === "weber@schule.ch" && p.role === "teacher"));
		assert.ok(previews.some((p) => p.username === "keller@schule.ch" && p.role === "teacher"));
		assert.ok(previews.some((p) => p.username === "mia" && p.role === "student"));
		assert.ok(previews.some((p) => p.username === "lena" && p.role === "student"));

		// In NODE_ENV=test, ensureDemoGeminiSettings must not write settings.json
		assert.equal(serverAuth.ensureDemoGeminiSettings(), null);
		assert.equal(settingsStore.readSettings(), null);

		// Outside NODE_ENV=test, populates Antigravity Gemini defaults and zebis theme
		const prevEnv = process.env.NODE_ENV;
		try {
			(process.env as Record<string, string | undefined>).NODE_ENV = "development";
			const configured = serverAuth.ensureDemoGeminiSettings();
			assert.ok(configured);
			assert.equal(configured.antigravity?.enabled, true);
			assert.equal(configured.models?.strong?.model?.provider, "antigravity");
			assert.equal(configured.models?.strong?.model?.id, "gemini-4-neon");
			assert.equal(configured.models?.cheap?.model?.id, "gemini-4-carbon");
			assert.equal(configured.models?.vision?.model?.id, "gemini-4-carbon");
			assert.equal(configured.appearance?.theme, "zebis");

			// Must NOT overwrite existing configured user model choices
			settingsStore.writeSettings({
				...configured,
				models: {
					strong: { model: { provider: "openai", id: "gpt-5" }, thinkingLevel: "high" },
					cheap: { model: { provider: "openai", id: "gpt-5-mini" }, thinkingLevel: "low" },
					vision: { model: { provider: "openai", id: "gpt-5" }, thinkingLevel: "medium" },
				},
			});
			const preserved = serverAuth.ensureDemoGeminiSettings();
			assert.equal(preserved?.models?.strong?.model?.provider, "openai");
			assert.equal(preserved?.models?.strong?.model?.id, "gpt-5");
		} finally {
			(process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
		}
	});
});

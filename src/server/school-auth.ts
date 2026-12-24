/**
 * School authentication server service — salted scrypt credentials,
 * per-data-dir HS256 JWT sessions (jose), HttpOnly cookies, role-guard
 * helpers, and demo Gemini (Antigravity) auto-configuration.
 */

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { SignJWT, jwtVerify } from "jose";
import { PATHS } from "../../config.ts";
import {
	AUTH_COOKIE_NAME,
	type AuthUser,
	type DemoAccountPreview,
} from "../core/school-auth.ts";
import {
	CURRENT_SETTINGS_VERSION,
	slotsConfigured,
	type UserSettings,
} from "../core/settings.ts";
import { writeFileAtomicSync } from "../store/atomic-write.ts";
import { readSettings, writeSettings } from "../store/settings.ts";

const SESSION_MAX_AGE_SECONDS = 604_800; // 7 days
const SCRYPT_KEY_LENGTH = 32;
const SCRYPT_PREFIX = "scrypt";

export interface StoredAuthAccount {
	id: string;
	username: string;
	aliases?: string[];
	displayName: string;
	role: "teacher" | "student";
	studentId?: string;
	classId?: string;
	initials: string;
	avatarHue: number;
	secretHash: string;
	createdAt: string;
}

interface StoredAccountsFile {
	version: 1;
	accounts: StoredAuthAccount[];
	updatedAt: string;
}

export interface RegisterStudentAccountInput {
	studentId: string;
	name: string;
	classId: string;
	initials: string;
	avatarHue: number;
	pin?: string;
}

export interface RegisterStudentAccountResult {
	username: string;
	pin: string;
}

interface SeedAccountSpec {
	id: string;
	username: string;
	aliases?: string[];
	displayName: string;
	role: "teacher" | "student";
	studentId?: string;
	classId: string;
	initials: string;
	avatarHue: number;
	secret: string;
}

const PRE_SEEDED_ACCOUNTS: readonly SeedAccountSpec[] = [
	// Teachers
	{
		id: "acc_teacher_weber",
		username: "weber@schule.ch",
		aliases: ["weber"],
		displayName: "Frau Dr. Weber",
		role: "teacher",
		classId: "cls_4b",
		initials: "DW",
		avatarHue: 182,
		secret: "lehrer123",
	},
	{
		id: "acc_teacher_keller",
		username: "keller@schule.ch",
		aliases: ["keller"],
		displayName: "Herr Keller",
		role: "teacher",
		classId: "class_5a",
		initials: "HK",
		avatarHue: 268,
		secret: "lehrer123",
	},
	// Students — Klasse 4b (Schweizer 4. Klasse Primarschule, Demo mit Fortschritt & Graph)
	{
		id: "acc_stu_mia",
		username: "mia",
		displayName: "Mia Weber",
		role: "student",
		studentId: "stu_mia",
		classId: "cls_4b",
		initials: "MW",
		avatarHue: 340,
		secret: "1234",
	},
	{
		id: "acc_stu_lukas",
		username: "lukas",
		displayName: "Lukas Brenner",
		role: "student",
		studentId: "stu_lukas",
		classId: "cls_4b",
		initials: "LB",
		avatarHue: 205,
		secret: "1234",
	},
	{
		id: "acc_stu_amina",
		username: "amina",
		displayName: "Amina Kaya",
		role: "student",
		studentId: "stu_amina",
		classId: "cls_4b",
		initials: "AK",
		avatarHue: 155,
		secret: "1234",
	},
	{
		id: "acc_stu_jonas",
		username: "jonas",
		displayName: "Jonas Lindner",
		role: "student",
		studentId: "stu_jonas",
		classId: "cls_4b",
		initials: "JL",
		avatarHue: 42,
		secret: "1234",
	},
	{
		id: "acc_stu_klara",
		username: "klara",
		displayName: "Klara Hofstetter",
		role: "student",
		studentId: "stu_klara",
		classId: "cls_4b",
		initials: "KH",
		avatarHue: 285,
		secret: "1234",
	},
	// Students — Klasse 4a (Schweizer 4. Klasse — Neustart mit 0 % Fortschritt)
	{
		id: "acc_stu_lena",
		username: "lena",
		displayName: "Lena Frei",
		role: "student",
		studentId: "stu_lena",
		classId: "class_4a",
		initials: "LF",
		avatarHue: 190,
		secret: "1234",
	},
	{
		id: "acc_stu_noah",
		username: "noah",
		displayName: "Noah Keller",
		role: "student",
		studentId: "stu_noah",
		classId: "class_4a",
		initials: "NK",
		avatarHue: 140,
		secret: "1234",
	},
	{
		id: "acc_stu_sofia",
		username: "sofia",
		displayName: "Sofia Meier",
		role: "student",
		studentId: "stu_sofia",
		classId: "class_4a",
		initials: "SM",
		avatarHue: 315,
		secret: "1234",
	},
];

const DEMO_ACCOUNT_PREVIEWS: readonly DemoAccountPreview[] = [
	{
		username: "weber@schule.ch",
		displayName: "Frau Dr. Weber",
		role: "teacher",
		classLabel: "4. Klasse (LP21)",
		hint: "Alle Klassen, Lehrplan & Warnungs-Leiste",
		demoSecret: "lehrer123",
	},
	{
		username: "keller@schule.ch",
		displayName: "Herr Keller",
		role: "teacher",
		classLabel: "Klasse 5a",
		hint: "Leere Klasse 5a (Lehrplan wählen)",
		demoSecret: "lehrer123",
	},
	{
		username: "mia",
		displayName: "Mia Weber",
		role: "student",
		classLabel: "Klasse 4b",
		hint: "4. Klasse · eigener Graph & Mathe-Warnung",
		demoSecret: "1234",
	},
	{
		username: "lukas",
		displayName: "Lukas Brenner",
		role: "student",
		classLabel: "Klasse 4b",
		hint: "4. Klasse · Zahlenraum & Stromkreise",
		demoSecret: "1234",
	},
	{
		username: "amina",
		displayName: "Amina Kaya",
		role: "student",
		classLabel: "Klasse 4b",
		hint: "4. Klasse · starker Fortschritt & Vertiefung",
		demoSecret: "1234",
	},
	{
		username: "lena",
		displayName: "Lena Frei",
		role: "student",
		classLabel: "Klasse 4a",
		hint: "4. Klasse · leerer Neustart (0 %)",
		demoSecret: "1234",
	},
	{
		username: "noah",
		displayName: "Noah Keller",
		role: "student",
		classLabel: "Klasse 4a",
		hint: "4. Klasse · leerer Neustart (0 %)",
		demoSecret: "1234",
	},
];

// ─── Storage paths ──────────────────────────────────────────────────────────

function schoolAuthDir(): string {
	return path.join(/* turbopackIgnore: true */ PATHS.data, "school");
}

function authSecretFile(): string {
	return path.join(/* turbopackIgnore: true */ schoolAuthDir(), "auth-secret.txt");
}

function accountsFile(): string {
	return path.join(/* turbopackIgnore: true */ schoolAuthDir(), "accounts.json");
}

// ─── Salted scrypt password / PIN hashing ───────────────────────────────────

export function hashSecret(secret: string): string {
	const salt = randomBytes(16).toString("hex");
	const derived = scryptSync(secret, salt, SCRYPT_KEY_LENGTH).toString("hex");
	return `${SCRYPT_PREFIX}$${salt}$${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
	if (!secret || typeof storedHash !== "string") return false;
	const parts = storedHash.split("$");
	if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) return false;
	const [, salt, expectedHex] = parts;
	if (!salt || !expectedHex || expectedHex.length % 2 !== 0) return false;
	if (!/^[0-9a-f]+$/i.test(expectedHex)) return false;

	const expectedBuf = Buffer.from(expectedHex, "hex");
	if (expectedBuf.length === 0) return false;
	const actualBuf = scryptSync(secret, salt, expectedBuf.length);
	if (actualBuf.length !== expectedBuf.length) return false;
	return timingSafeEqual(actualBuf, expectedBuf);
}

// ─── Per-data-dir JWT signing secret ────────────────────────────────────────

function loadOrCreateJwtSecret(): Uint8Array {
	const file = authSecretFile();
	try {
		const raw = fs.readFileSync(/* turbopackIgnore: true */ file, "utf-8").trim();
		if (raw.length >= 32) {
			return new TextEncoder().encode(raw);
		}
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
	}

	const generated = randomBytes(32).toString("hex");
	fs.mkdirSync(path.dirname(file), { recursive: true });
	writeFileAtomicSync(file, `${generated}\n`, { mode: 0o600, allowInPlaceFallback: true });
	return new TextEncoder().encode(generated);
}

// ─── Account persistence & seeding ──────────────────────────────────────────

function toAuthUser(account: StoredAuthAccount): AuthUser {
	return {
		id: account.id,
		username: account.username,
		displayName: account.displayName,
		role: account.role,
		...(account.studentId ? { studentId: account.studentId } : {}),
		...(account.classId ? { classId: account.classId } : {}),
		initials: account.initials,
		avatarHue: account.avatarHue,
	};
}

function readStoredAccounts(): StoredAuthAccount[] | null {
	const file = accountsFile();
	let raw: string;
	try {
		raw = fs.readFileSync(/* turbopackIgnore: true */ file, "utf-8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as StoredAccountsFile).accounts)) {
			return null;
		}
		return (parsed as StoredAccountsFile).accounts.filter(
			(acc): acc is StoredAuthAccount =>
				Boolean(
					acc &&
						typeof acc === "object" &&
						typeof acc.id === "string" &&
						typeof acc.username === "string" &&
						typeof acc.displayName === "string" &&
						(acc.role === "teacher" || acc.role === "student") &&
						typeof acc.secretHash === "string",
				),
		);
	} catch {
		return null;
	}
}

function writeStoredAccounts(accounts: StoredAuthAccount[]): void {
	const file = accountsFile();
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const payload: StoredAccountsFile = {
		version: 1,
		accounts,
		updatedAt: new Date().toISOString(),
	};
	writeFileAtomicSync(file, JSON.stringify(payload, null, "\t") + "\n", {
		mode: 0o600,
		allowInPlaceFallback: true,
	});
}

function materializeSeedAccount(spec: SeedAccountSpec, nowIso: string): StoredAuthAccount {
	return {
		id: spec.id,
		username: spec.username,
		...(spec.aliases && spec.aliases.length > 0 ? { aliases: [...spec.aliases] } : {}),
		displayName: spec.displayName,
		role: spec.role,
		...(spec.studentId ? { studentId: spec.studentId } : {}),
		classId: spec.classId,
		initials: spec.initials,
		avatarHue: spec.avatarHue,
		secretHash: hashSecret(spec.secret),
		createdAt: nowIso,
	};
}

export function ensureAuthAccounts(): StoredAuthAccount[] {
	const existing = readStoredAccounts();
	const nowIso = new Date().toISOString();

	if (!existing || existing.length === 0) {
		const seeded = PRE_SEEDED_ACCOUNTS.map((spec) => materializeSeedAccount(spec, nowIso));
		writeStoredAccounts(seeded);
		return seeded;
	}

	const existingIds = new Set(existing.map((acc) => acc.id));
	let changed = false;
	const merged = [...existing];
	for (const spec of PRE_SEEDED_ACCOUNTS) {
		if (!existingIds.has(spec.id)) {
			merged.push(materializeSeedAccount(spec, nowIso));
			existingIds.add(spec.id);
			changed = true;
		}
	}
	if (changed) {
		writeStoredAccounts(merged);
	}
	return merged;
}

function slugifyNamePart(part: string): string {
	return part
		.toLowerCase()
		.replace(/ä/g, "ae")
		.replace(/ö/g, "oe")
		.replace(/ü/g, "ue")
		.replace(/ß/g, "ss")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]/g, "");
}

function deriveAvailableUsername(name: string, existingAccounts: readonly StoredAuthAccount[]): string {
	const taken = new Set<string>();
	for (const acc of existingAccounts) {
		taken.add(acc.username.toLowerCase());
		for (const alias of acc.aliases ?? []) {
			taken.add(alias.toLowerCase());
		}
	}

	const parts = name
		.trim()
		.split(/\s+/)
		.map(slugifyNamePart)
		.filter(Boolean);

	const first = parts[0] || "schueler";
	const last = parts.length >= 2 ? parts[parts.length - 1] : "";

	if (!taken.has(first)) return first;
	if (last) {
		const dotted = `${first}.${last}`;
		if (!taken.has(dotted)) return dotted;
		for (let i = 2; ; i++) {
			const candidate = `${dotted}${i}`;
			if (!taken.has(candidate)) return candidate;
		}
	}
	for (let i = 2; ; i++) {
		const candidate = `${first}${i}`;
		if (!taken.has(candidate)) return candidate;
	}
}

export function registerStudentAccount(input: RegisterStudentAccountInput): RegisterStudentAccountResult {
	const accounts = ensureAuthAccounts();
	const pin = input.pin?.trim() || "1234";
	const nowIso = new Date().toISOString();

	const existingIndex = accounts.findIndex((acc) => acc.studentId === input.studentId);
	if (existingIndex >= 0) {
		const current = accounts[existingIndex]!;
		const updated: StoredAuthAccount = {
			...current,
			displayName: input.name.trim() || current.displayName,
			classId: input.classId,
			initials: input.initials.trim() || current.initials,
			avatarHue: input.avatarHue,
			secretHash: hashSecret(pin),
		};
		const next = [...accounts];
		next[existingIndex] = updated;
		writeStoredAccounts(next);
		return { username: updated.username, pin };
	}

	const username = deriveAvailableUsername(input.name, accounts);
	const created: StoredAuthAccount = {
		id: `acc_${input.studentId}`,
		username,
		displayName: input.name.trim(),
		role: "student",
		studentId: input.studentId,
		classId: input.classId,
		initials: input.initials.trim() || username.slice(0, 2).toUpperCase(),
		avatarHue: input.avatarHue,
		secretHash: hashSecret(pin),
		createdAt: nowIso,
	};
	writeStoredAccounts([...accounts, created]);
	return { username, pin };
}

// ─── Credential verification & JWT sessions ─────────────────────────────────

export async function authenticateCredentials(username: string, secret: string): Promise<AuthUser | null> {
	const normalized = typeof username === "string" ? username.trim().toLowerCase() : "";
	if (!normalized || typeof secret !== "string" || !secret) return null;

	const accounts = ensureAuthAccounts();
	const matched = accounts.find(
		(acc) =>
			acc.username.toLowerCase() === normalized ||
			Boolean(acc.aliases?.some((alias) => alias.toLowerCase() === normalized)),
	);
	if (!matched) return null;
	if (!verifySecret(secret, matched.secretHash)) return null;
	return toAuthUser(matched);
}

export async function createSessionToken(user: AuthUser): Promise<string> {
	const secret = loadOrCreateJwtSecret();
	return new SignJWT({
		username: user.username,
		displayName: user.displayName,
		role: user.role,
		...(user.studentId ? { studentId: user.studentId } : {}),
		...(user.classId ? { classId: user.classId } : {}),
		initials: user.initials,
		avatarHue: user.avatarHue,
	})
		.setProtectedHeader({ alg: "HS256" })
		.setSubject(user.id)
		.setIssuedAt()
		.setExpirationTime("7d")
		.sign(secret);
}

export async function verifySessionToken(token: string | undefined | null): Promise<AuthUser | null> {
	if (!token || typeof token !== "string") return null;
	const trimmed = token.trim();
	if (!trimmed) return null;
	try {
		const secret = loadOrCreateJwtSecret();
		const { payload } = await jwtVerify(trimmed, secret, { algorithms: ["HS256"] });
		if (
			typeof payload.sub !== "string" ||
			!payload.sub ||
			typeof payload.username !== "string" ||
			!payload.username ||
			typeof payload.displayName !== "string" ||
			!payload.displayName ||
			(payload.role !== "teacher" && payload.role !== "student") ||
			typeof payload.initials !== "string" ||
			typeof payload.avatarHue !== "number" ||
			!Number.isFinite(payload.avatarHue)
		) {
			return null;
		}
		return {
			id: payload.sub,
			username: payload.username,
			displayName: payload.displayName,
			role: payload.role,
			...(typeof payload.studentId === "string" && payload.studentId ? { studentId: payload.studentId } : {}),
			...(typeof payload.classId === "string" && payload.classId ? { classId: payload.classId } : {}),
			initials: payload.initials,
			avatarHue: payload.avatarHue,
		};
	} catch {
		return null;
	}
}

// ─── Cookie & HTTP request guards ───────────────────────────────────────────

const FORBIDDEN_COOKIE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export function parseCookieHeader(cookieHeader: string | null): Record<string, string> {
	const cookies: Record<string, string> = {};
	if (!cookieHeader) return cookies;
	for (const part of cookieHeader.split(";")) {
		const idx = part.indexOf("=");
		if (idx <= 0) continue;
		const key = part.slice(0, idx).trim();
		if (!key || FORBIDDEN_COOKIE_KEYS.has(key)) continue;
		const rawVal = part.slice(idx + 1).trim();
		try {
			cookies[key] = decodeURIComponent(rawVal);
		} catch {
			cookies[key] = rawVal;
		}
	}
	return cookies;
}

export async function getAuthUserFromCookieValue(cookieValue: string | undefined): Promise<AuthUser | null> {
	return verifySessionToken(cookieValue);
}

export async function getAuthUserFromRequest(req: Request): Promise<AuthUser | null> {
	const cookies = parseCookieHeader(req.headers.get("cookie"));
	return getAuthUserFromCookieValue(cookies[AUTH_COOKIE_NAME]);
}

export function buildSessionCookieHeader(token: string): string {
	return `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}`;
}

export function buildClearSessionCookieHeader(): string {
	return `${AUTH_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function listDemoAccountPreviews(): DemoAccountPreview[] {
	return DEMO_ACCOUNT_PREVIEWS.map((preview) => ({ ...preview }));
}

export async function requireAuthenticatedUser(
	req: Request,
): Promise<{ user: AuthUser } | { response: Response }> {
	const user = await getAuthUserFromRequest(req);
	if (!user) {
		return {
			response: Response.json({ error: "Anmeldung erforderlich." }, { status: 401 }),
		};
	}
	return { user };
}

export async function requireTeacherUser(
	req: Request,
): Promise<{ user: AuthUser } | { response: Response }> {
	const auth = await requireAuthenticatedUser(req);
	if ("response" in auth) return auth;
	if (auth.user.role !== "teacher") {
		return {
			response: Response.json({ error: "Zugriff nur für Lehrkräfte erlaubt." }, { status: 403 }),
		};
	}
	return auth;
}

// ─── Demo Gemini (Antigravity subscription) auto-configuration ──────────────

export function ensureDemoGeminiSettings(): UserSettings | null {
	const existing = readSettings();
	if (process.env.NODE_ENV === "test") return existing;
	if (slotsConfigured(existing?.models)) return existing;

	const next: UserSettings = {
		...(existing ?? { version: CURRENT_SETTINGS_VERSION }),
		version: existing?.version ?? CURRENT_SETTINGS_VERSION,
		antigravity: { enabled: true },
		models: {
			strong: existing?.models?.strong?.model
				? existing.models.strong
				: { model: { provider: "antigravity", id: "gemini-4-neon" }, thinkingLevel: "medium" },
			cheap: existing?.models?.cheap?.model
				? existing.models.cheap
				: { model: { provider: "antigravity", id: "gemini-4-carbon" }, thinkingLevel: "low" },
			vision: existing?.models?.vision?.model
				? existing.models.vision
				: { model: { provider: "antigravity", id: "gemini-4-carbon" }, thinkingLevel: "medium" },
		},
		appearance: {
			...(existing?.appearance ?? {}),
			theme: existing?.appearance?.theme ?? "zebis",
		},
	};
	return writeSettings(next);
}

/**
 * School authentication & role-isolation contracts.
 *
 * Pure browser-safe core module: never imports IO layers (agent/server/store)
 * or Node builtins.
 */

export const AUTH_COOKIE_NAME = "lw_session";

export interface AuthUser {
	id: string;
	username: string;
	displayName: string;
	role: "teacher" | "student";
	studentId?: string;
	classId?: string;
	initials: string;
	avatarHue: number;
}

export interface DemoAccountPreview {
	username: string;
	displayName: string;
	role: "teacher" | "student";
	classLabel: string;
	hint: string;
	demoSecret: string;
}

/** Only authenticated teachers may access teacher surfaces (/lehrer, class controls, alerts). */
export function canAccessTeacherSurface(user: AuthUser | null): boolean {
	return user?.role === "teacher";
}

/**
 * Enforce strict per-chat role isolation:
 *  - Teachers can inspect every student's individual learning thread.
 *  - Students can access ONLY chats linked to their own studentId.
 *  - Unauthenticated callers are denied.
 */
export function canAccessSchoolChat(
	user: AuthUser | null,
	chatId: string,
	sessionLinks: Readonly<Record<string, { studentId: string }>>,
): boolean {
	if (!user) return false;
	if (user.role === "teacher") return true;
	if (!chatId || !user.studentId) return false;
	if (!Object.hasOwn(sessionLinks, chatId)) return false;
	return sessionLinks[chatId]?.studentId === user.studentId;
}

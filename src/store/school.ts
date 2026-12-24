/**
 * SchoolStore — crash-safe filesystem adapter for data/school/school.json.
 *
 * Uses writeFileAtomicSync and PATHS.data so LH_DATA_DIR isolation works
 * identically across tests, web dev, and desktop builds.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { PATHS } from "../../config.ts";
import { emit } from "../core/events.ts";
import { CURRENT_CHAT_VERSION, type ChatRecord } from "../core/contracts/chat.ts";
import { sanitizeSchoolState, type SchoolState } from "../core/school.ts";
import { removeLeftoverTemps, writeFileAtomicSync } from "./atomic-write.ts";

export function schoolStateFile(): string {
	return path.join(/* turbopackIgnore: true */ PATHS.data, "school", "school.json");
}

export function readSchoolState(): SchoolState | null {
	let raw: string;
	try {
		raw = fs.readFileSync(/* turbopackIgnore: true */ schoolStateFile(), "utf-8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
		throw error;
	}
	try {
		const parsed: unknown = JSON.parse(raw);
		return sanitizeSchoolState(parsed);
	} catch (error) {
		console.error("[school-store] failed to parse school.json:", error);
		return null;
	}
}

export function writeSchoolState(state: SchoolState): void {
	const file = schoolStateFile();
	fs.mkdirSync(path.dirname(file), { recursive: true });
	const sanitized = sanitizeSchoolState({ ...state, updatedAt: state.updatedAt || new Date().toISOString() });
	writeFileAtomicSync(file, JSON.stringify(sanitized, null, "\t") + "\n", { allowInPlaceFallback: true });
	emit("school-changed", {});
}

export function deleteSchoolState(): boolean {
	const file = schoolStateFile();
	try {
		fs.unlinkSync(file);
		removeLeftoverTemps(file);
		return true;
	} catch {
		return false;
	}
}

/** Persist a pre-built demo ChatRecord with its deterministic ID and timestamps. */
export function writeSeedChatRecord(record: ChatRecord): void {
	if (!/^[A-Za-z0-9_-]+$/.test(record.id)) throw new Error(`Invalid seed chat id: ${record.id}`);
	fs.mkdirSync(PATHS.chats, { recursive: true });
	const file = path.join(/* turbopackIgnore: true */ PATHS.chats, `${record.id}.json`);
	writeFileAtomicSync(
		file,
		JSON.stringify({ ...record, version: CURRENT_CHAT_VERSION }, null, "\t"),
		{ allowInPlaceFallback: true },
	);
}

export const schoolStore = {
	readSchoolState,
	writeSchoolState,
	deleteSchoolState,
	writeSeedChatRecord,
};

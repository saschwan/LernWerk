"use client";

import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
} from "react";
import Link from "next/link";
import { AlertTriangle, GraduationCap, UserRound, X } from "lucide-react";
import type {
	AlertHookConfig,
	AlertSeverity,
	AlertStatus,
	AuthUser,
	ClassOverview,
	CurriculumTopic,
	SchoolClass,
	SchoolRole,
	SchoolState,
	SchoolStudent,
	TeacherAlert,
} from "@/src/core";
import { useNotifyHub, useServerEvent, useServerResync } from "@/components/server-events";

export interface SchoolContextValue {
	state: SchoolState | null;
	overview: ClassOverview | null;
	authUser: AuthUser | null;
	loading: boolean;
	error: string | null;
	role: SchoolRole;
	activeClass: SchoolClass | null;
	activeStudent: SchoolStudent | null;
	openAlerts: TeacherAlert[];
	refresh: () => Promise<void>;
	logout: () => Promise<void>;
	createClass: (input: {
		name: string;
		schoolType?: string;
		gradeLevel?: string;
		teacherName?: string;
	}) => Promise<SchoolClass | null>;
	setRole: (role: SchoolRole) => Promise<void>;
	setActiveStudent: (studentId: string) => Promise<void>;
	setActiveClass: (classId: string) => Promise<void>;
	launchTopicSession: (input: {
		studentId?: string;
		topicId: string;
		mode?: "teach" | "practice";
	}) => Promise<{ chatId: string; reused: boolean } | null>;
	requestHelp: (input: {
		studentId?: string;
		topicId: string;
		chatId: string;
		message: string;
	}) => Promise<TeacherAlert | null>;
	updateAlert: (
		alertId: string,
		patch: { status?: AlertStatus; teacherNote?: string; sendImpulse?: string },
	) => Promise<boolean>;
	saveTopic: (
		topic: Partial<CurriculumTopic> & { title: string; subjectId: string; classId: string },
	) => Promise<CurriculumTopic | null>;
	deleteTopic: (topicId: string) => Promise<boolean>;
	updateStudent: (
		studentId: string,
		patch: Partial<Pick<SchoolStudent, "teacherNote" | "weeklyGoalMinutes" | "topicOverrides" | "assignedTopicIds">>,
	) => Promise<boolean>;
	applySyllabus: (classId: string, syllabusId: string) => Promise<boolean>;
	assignTopicToClass: (classId: string, topicId: string, assigned: boolean) => Promise<boolean>;
	sendImpulse: (studentId: string, topicId: string, message: string) => Promise<boolean>;
	updateHookConfig: (patch: Partial<AlertHookConfig>) => Promise<boolean>;
	scanClass: () => Promise<{ scanned: number; alertsCreatedOrUpdated: number } | null>;
	resetDemo: () => Promise<boolean>;
}

const FALLBACK_CONTEXT: SchoolContextValue = {
	state: null,
	overview: null,
	authUser: null,
	loading: false,
	error: null,
	role: "teacher",
	activeClass: null,
	activeStudent: null,
	openAlerts: [],
	refresh: async () => {},
	logout: async () => {},
	createClass: async () => null,
	setRole: async () => {},
	setActiveStudent: async () => {},
	setActiveClass: async () => {},
	launchTopicSession: async () => null,
	requestHelp: async () => null,
	updateAlert: async () => false,
	saveTopic: async () => null,
	deleteTopic: async () => false,
	updateStudent: async () => false,
	applySyllabus: async () => false,
	assignTopicToClass: async () => false,
	sendImpulse: async () => false,
	updateHookConfig: async () => false,
	scanClass: async () => null,
	resetDemo: async () => false,
};

const SchoolContext = createContext<SchoolContextValue>(FALLBACK_CONTEXT);

interface DashboardPayload {
	state?: SchoolState;
	overview?: ClassOverview;
	error?: string;
}

interface PendingToastAlert {
	alertId: string;
	studentId: string;
	severity: string;
}

const SEVERITY_META: Record<AlertSeverity, { label: string; badgeClass: string; iconClass: string }> = {
	kritisch: {
		label: "Kritisch",
		badgeClass: "border-destructive/40 bg-destructive/15 text-destructive",
		iconClass: "text-destructive",
	},
	hoch: {
		label: "Hoch",
		badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-500",
		iconClass: "text-amber-500",
	},
	mittel: {
		label: "Mittel",
		badgeClass: "border-amber-400/35 bg-amber-400/10 text-amber-400",
		iconClass: "text-amber-400",
	},
	hinweis: {
		label: "Hinweis",
		badgeClass: "border-border bg-accent text-muted-foreground",
		iconClass: "text-muted-foreground",
	},
};

function resolveSeverity(raw: string): AlertSeverity {
	if (raw === "kritisch" || raw === "hoch" || raw === "mittel" || raw === "hinweis") {
		return raw;
	}
	return "mittel";
}

function SchoolEventsBridge({
	onSchoolChanged,
	onSchoolAlert,
}: {
	onSchoolChanged: () => void;
	onSchoolAlert: (payload: PendingToastAlert) => void;
}) {
	useServerEvent("school-changed", () => {
		onSchoolChanged();
	});
	useServerEvent("school-alert", (payload) => {
		onSchoolAlert(payload);
	});
	useServerResync(() => {
		onSchoolChanged();
	});
	return null;
}

export function TeacherAlertToast({
	studentName,
	severity,
	summary,
	onDismiss,
}: {
	studentName: string;
	severity: AlertSeverity;
	summary: string;
	onDismiss: () => void;
}) {
	const meta = SEVERITY_META[severity];

	return (
		<div
			role="status"
			aria-live="polite"
			className="fixed bottom-4 right-4 z-50 w-full max-w-sm rounded-xl border border-border bg-card p-3.5 shadow-xl"
		>
			<div className="flex items-start gap-2.5">
				<AlertTriangle className={`mt-0.5 size-4 shrink-0 ${meta.iconClass}`} aria-hidden="true" />
				<div className="min-w-0 flex-1">
					<div className="flex items-center gap-2">
						<span className="truncate text-xs font-semibold text-foreground font-ui">{studentName}</span>
						<span
							className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium font-ui ${meta.badgeClass}`}
						>
							{meta.label}
						</span>
					</div>
					<p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{summary}</p>
					<div className="mt-2.5 flex items-center gap-3">
						<Link
							href="/lehrer"
							onClick={onDismiss}
							className="inline-flex items-center rounded-md bg-accent px-2.5 py-1 text-xs font-medium text-foreground font-ui transition-colors hover:bg-accent/80"
						>
							Ansehen
						</Link>
						<button
							type="button"
							onClick={onDismiss}
							className="text-xs text-muted-foreground font-ui transition-colors hover:text-foreground"
						>
							Später
						</button>
					</div>
				</div>
				<button
					type="button"
					onClick={onDismiss}
					aria-label="Hinweis schließen"
					className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
				>
					<X className="size-3.5" aria-hidden="true" />
				</button>
			</div>
		</div>
	);
}

async function readJsonSafe<T>(res: Response): Promise<T | null> {
	try {
		return (await res.json()) as T;
	} catch {
		return null;
	}
}

export function SchoolProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<SchoolState | null>(null);
	const [overview, setOverview] = useState<ClassOverview | null>(null);
	const [authUser, setAuthUser] = useState<AuthUser | null>(null);
	const [loading, setLoading] = useState<boolean>(true);
	const [error, setError] = useState<string | null>(null);
	const [toastEvent, setToastEvent] = useState<PendingToastAlert | null>(null);

	const notifyHub = useNotifyHub();
	const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const roleRef = useRef<SchoolRole>("teacher");

	const applyDashboard = useCallback((payload: DashboardPayload | null) => {
		if (payload?.state) setState(payload.state);
		if (payload?.overview) setOverview(payload.overview);
	}, []);

	const refresh = useCallback(async () => {
		try {
			const meRes = await fetch("/api/school/auth/me", { cache: "no-store" }).catch(() => null);
			let currentUser: AuthUser | null | undefined;
			if (meRes?.ok) {
				const meData = await readJsonSafe<{ user?: AuthUser | null }>(meRes);
				currentUser = meData?.user ?? null;
				setAuthUser(currentUser);
			}
			if (currentUser === null) {
				setState(null);
				setOverview(null);
				setError(null);
				return;
			}
			const stateRes = await fetch("/api/school/state", { cache: "no-store" });
			const data = await readJsonSafe<DashboardPayload & { unauthenticated?: boolean }>(stateRes);
			if (!stateRes.ok) {
				if (stateRes.status === 401 || data?.unauthenticated) {
					setState(null);
					setOverview(null);
					setError(null);
					return;
				}
				setError(data?.error ?? "Schuldaten konnten nicht geladen werden.");
				return;
			}
			applyDashboard(data);
			setError(null);
		} catch (err) {
			setError(err instanceof Error ? err.message : "Netzwerkfehler beim Laden der Schuldaten.");
		} finally {
			setLoading(false);
		}
	}, [applyDashboard]);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	const role: SchoolRole = authUser?.role ?? state?.activeRole ?? "teacher";
	roleRef.current = role;

	const logout = useCallback(async () => {
		try {
			await fetch("/api/school/auth/logout", { method: "POST" });
		} finally {
			setAuthUser(null);
			setState(null);
			setOverview(null);
			if (typeof window !== "undefined") {
				window.location.assign("/login");
			}
		}
	}, []);

	const createClass = useCallback(
		async (input: { name: string; schoolType?: string; gradeLevel?: string; teacherName?: string }) => {
			try {
				const res = await fetch("/api/school/classes", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(input),
				});
				const data = await readJsonSafe<DashboardPayload & { schoolClass?: SchoolClass }>(res);
				if (!res.ok) {
					setError(data?.error ?? "Klasse konnte nicht erstellt werden.");
					return null;
				}
				applyDashboard(data);
				setError(null);
				return data?.schoolClass ?? null;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Erstellen der Klasse.");
				return null;
			}
		},
		[applyDashboard],
	);

	const dismissToast = useCallback(() => {
		if (toastTimerRef.current) {
			clearTimeout(toastTimerRef.current);
			toastTimerRef.current = null;
		}
		setToastEvent(null);
	}, []);

	useEffect(() => {
		if (role !== "teacher") {
			dismissToast();
		}
	}, [role, dismissToast]);

	useEffect(() => {
		return () => {
			if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
		};
	}, []);

	const handleSchoolAlert = useCallback(
		(payload: PendingToastAlert) => {
			void refresh();
			if (roleRef.current !== "teacher") return;
			setToastEvent(payload);
			if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
			toastTimerRef.current = setTimeout(() => {
				setToastEvent(null);
				toastTimerRef.current = null;
			}, 12_000);
		},
		[refresh],
	);

	const mutateState = useCallback(
		async (patch: { activeRole?: SchoolRole; activeClassId?: string; activeStudentId?: string }) => {
			try {
				const res = await fetch("/api/school/state", {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(patch),
				});
				const data = await readJsonSafe<DashboardPayload>(res);
				if (!res.ok) {
					setError(data?.error ?? "Kontext konnte nicht gespeichert werden.");
					return;
				}
				applyDashboard(data);
				setError(null);
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Speichern.");
			}
		},
		[applyDashboard],
	);

	const setRole = useCallback((nextRole: SchoolRole) => mutateState({ activeRole: nextRole }), [mutateState]);
	const setActiveStudent = useCallback(
		(studentId: string) => mutateState({ activeStudentId: studentId }),
		[mutateState],
	);
	const setActiveClass = useCallback(
		(classId: string) => mutateState({ activeClassId: classId }),
		[mutateState],
	);

	const launchTopicSession = useCallback(
		async (input: { studentId?: string; topicId: string; mode?: "teach" | "practice" }) => {
			try {
				const res = await fetch("/api/school/sessions", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(input),
				});
				const data = await readJsonSafe<{ chatId?: string; reused?: boolean; error?: string }>(res);
				if (!res.ok || !data?.chatId) {
					setError(data?.error ?? "Lernsitzung konnte nicht gestartet werden.");
					return null;
				}
				setError(null);
				void refresh();
				return { chatId: data.chatId, reused: Boolean(data.reused) };
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Starten der Lernsitzung.");
				return null;
			}
		},
		[refresh],
	);

	const requestHelp = useCallback(
		async (input: { studentId?: string; topicId: string; chatId: string; message: string }) => {
			try {
				const res = await fetch("/api/school/alerts", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ action: "help_request", ...input }),
				});
				const data = await readJsonSafe<DashboardPayload & { alert?: TeacherAlert }>(res);
				if (!res.ok || !data?.alert) {
					setError(data?.error ?? "Hilfeanfrage konnte nicht gesendet werden.");
					return null;
				}
				applyDashboard(data);
				setError(null);
				return data.alert;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler bei der Hilfeanfrage.");
				return null;
			}
		},
		[applyDashboard],
	);

	const updateAlert = useCallback(
		async (
			alertId: string,
			patch: { status?: AlertStatus; teacherNote?: string; sendImpulse?: string },
		) => {
			try {
				const res = await fetch(`/api/school/alerts/${encodeURIComponent(alertId)}`, {
					method: "PATCH",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(patch),
				});
				const data = await readJsonSafe<DashboardPayload>(res);
				if (!res.ok) {
					setError(data?.error ?? "Warnung konnte nicht aktualisiert werden.");
					return false;
				}
				applyDashboard(data);
				setError(null);
				return true;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Aktualisieren der Warnung.");
				return false;
			}
		},
		[applyDashboard],
	);

	const saveTopic = useCallback(
		async (topic: Partial<CurriculumTopic> & { title: string; subjectId: string; classId: string }) => {
			const isUpdate = Boolean(topic.id && state?.topics.some((t) => t.id === topic.id));
			const url = isUpdate ? `/api/school/topics/${encodeURIComponent(topic.id!)}` : "/api/school/topics";
			const method = isUpdate ? "PUT" : "POST";
			try {
				const res = await fetch(url, {
					method,
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(topic),
				});
				const data = await readJsonSafe<DashboardPayload & { topic?: CurriculumTopic }>(res);
				if (!res.ok || !data?.topic) {
					setError(data?.error ?? "Thema konnte nicht gespeichert werden.");
					return null;
				}
				applyDashboard(data);
				setError(null);
				return data.topic;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Speichern des Themas.");
				return null;
			}
		},
		[applyDashboard, state?.topics],
	);

	const deleteTopic = useCallback(
		async (topicId: string) => {
			try {
				const res = await fetch(`/api/school/topics/${encodeURIComponent(topicId)}`, {
					method: "DELETE",
				});
				const data = await readJsonSafe<DashboardPayload>(res);
				if (!res.ok) {
					setError(data?.error ?? "Thema konnte nicht gelöscht werden.");
					return false;
				}
				applyDashboard(data);
				setError(null);
				return true;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Löschen des Themas.");
				return false;
			}
		},
		[applyDashboard],
	);

	const updateStudent = useCallback(
		async (
			studentId: string,
			patch: Partial<Pick<SchoolStudent, "teacherNote" | "weeklyGoalMinutes" | "topicOverrides">>,
		) => {
			try {
				const res = await fetch(`/api/school/students/${encodeURIComponent(studentId)}`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(patch),
				});
				const data = await readJsonSafe<DashboardPayload>(res);
				if (!res.ok) {
					setError(data?.error ?? "Schülerprofil konnte nicht aktualisiert werden.");
					return false;
				}
				applyDashboard(data);
				setError(null);
				return true;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Speichern des Schülerprofils.");
				return false;
			}
		},
		[applyDashboard],
	);

	const sendImpulse = useCallback(
		async (studentId: string, topicId: string, message: string) => {
			try {
				const res = await fetch(`/api/school/students/${encodeURIComponent(studentId)}`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ topicId, message }),
				});
				const data = await readJsonSafe<DashboardPayload>(res);
				if (!res.ok) {
					setError(data?.error ?? "Impuls konnte nicht gesendet werden.");
					return false;
				}
				applyDashboard(data);
				setError(null);
				return true;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Senden des Impulses.");
				return false;
			}
		},
		[applyDashboard],
	);

	const applySyllabus = useCallback(
		async (classId: string, syllabusId: string) => {
			try {
				const res = await fetch("/api/school/syllabus", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ action: "apply", classId, syllabusId }),
				});
				const data = await readJsonSafe<DashboardPayload>(res);
				if (!res.ok) {
					setError(data?.error ?? "Lehrplan konnte nicht angewendet werden.");
					return false;
				}
				applyDashboard(data);
				setError(null);
				return true;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Anwenden des Lehrplans.");
				return false;
			}
		},
		[applyDashboard],
	);

	const assignTopicToClass = useCallback(
		async (classId: string, topicId: string, assigned: boolean) => {
			try {
				const res = await fetch("/api/school/syllabus", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ action: "assign_class_topic", classId, topicId, assigned }),
				});
				const data = await readJsonSafe<DashboardPayload>(res);
				if (!res.ok) {
					setError(data?.error ?? "Zuweisung konnte nicht gespeichert werden.");
					return false;
				}
				applyDashboard(data);
				setError(null);
				return true;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler bei der Themenzuweisung.");
				return false;
			}
		},
		[applyDashboard],
	);

	const updateHookConfig = useCallback(
		async (patch: Partial<AlertHookConfig>) => {
			try {
				const res = await fetch("/api/school/hooks", {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(patch),
				});
				const data = await readJsonSafe<DashboardPayload>(res);
				if (!res.ok) {
					setError(data?.error ?? "Frühwarn-Regeln konnten nicht aktualisiert werden.");
					return false;
				}
				applyDashboard(data);
				setError(null);
				return true;
			} catch (err) {
				setError(err instanceof Error ? err.message : "Netzwerkfehler beim Speichern der Frühwarn-Regeln.");
				return false;
			}
		},
		[applyDashboard],
	);

	const scanClass = useCallback(async () => {
		try {
			const res = await fetch("/api/school/alerts", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ action: "scan" }),
			});
			const data = await readJsonSafe<
				DashboardPayload & { scanned?: number; alertsCreatedOrUpdated?: number }
			>(res);
			if (!res.ok) {
				setError(data?.error ?? "Klassen-Scan konnte nicht durchgeführt werden.");
				return null;
			}
			applyDashboard(data);
			setError(null);
			return {
				scanned: data?.scanned ?? 0,
				alertsCreatedOrUpdated: data?.alertsCreatedOrUpdated ?? 0,
			};
		} catch (err) {
			setError(err instanceof Error ? err.message : "Netzwerkfehler beim Klassen-Scan.");
			return null;
		}
	}, [applyDashboard]);

	const resetDemo = useCallback(async () => {
		try {
			const res = await fetch("/api/school/demo-seed", { method: "POST" });
			const data = await readJsonSafe<DashboardPayload>(res);
			if (!res.ok) {
				setError(data?.error ?? "Demo-Klasse konnte nicht zurückgesetzt werden.");
				return false;
			}
			applyDashboard(data);
			setError(null);
			return true;
		} catch (err) {
			setError(err instanceof Error ? err.message : "Netzwerkfehler beim Zurücksetzen der Demo-Klasse.");
			return false;
		}
	}, [applyDashboard]);

	const activeClass = useMemo<SchoolClass | null>(() => {
		if (!state) return null;
		return state.classes.find((c) => c.id === state.activeClassId) ?? state.classes[0] ?? null;
	}, [state]);

	const activeStudent = useMemo<SchoolStudent | null>(() => {
		if (!state) return null;
		if (authUser?.role === "student" && authUser.studentId) {
			return state.students.find((s) => s.id === authUser.studentId) ?? state.students[0] ?? null;
		}
		return state.students.find((s) => s.id === state.activeStudentId) ?? state.students[0] ?? null;
	}, [state, authUser]);

	const openAlerts = useMemo<TeacherAlert[]>(() => {
		if (role === "student") return [];
		if (overview) return overview.openAlerts;
		if (!state) return [];
		return state.alerts.filter((a) => a.status === "open");
	}, [overview, state, role]);

	const value = useMemo<SchoolContextValue>(
		() => ({
			state,
			overview,
			authUser,
			loading,
			error,
			role,
			activeClass,
			activeStudent,
			openAlerts,
			refresh,
			logout,
			createClass,
			setRole,
			setActiveStudent,
			setActiveClass,
			launchTopicSession,
			requestHelp,
			updateAlert,
			saveTopic,
			deleteTopic,
			updateStudent,
			applySyllabus,
			assignTopicToClass,
			sendImpulse,
			updateHookConfig,
			scanClass,
			resetDemo,
		}),
		[
			state,
			overview,
			authUser,
			loading,
			error,
			role,
			activeClass,
			activeStudent,
			openAlerts,
			refresh,
			logout,
			createClass,
			setRole,
			setActiveStudent,
			setActiveClass,
			launchTopicSession,
			requestHelp,
			updateAlert,
			saveTopic,
			deleteTopic,
			updateStudent,
			applySyllabus,
			assignTopicToClass,
			sendImpulse,
			updateHookConfig,
			scanClass,
			resetDemo,
		],
	);

	const toastAlert = useMemo(() => {
		if (!toastEvent || role !== "teacher") return null;
		const matched = state?.alerts.find((a) => a.id === toastEvent.alertId);
		const student = state?.students.find((s) => s.id === (matched?.studentId ?? toastEvent.studentId));
		return {
			studentName: student?.name ?? toastEvent.studentId,
			severity: matched?.severity ?? resolveSeverity(toastEvent.severity),
			summary: matched?.summary ?? "Neuer Lernhinweis aus einer aktiven Schülersitzung.",
		};
	}, [toastEvent, role, state]);

	return (
		<SchoolContext.Provider value={value}>
			{notifyHub ? (
				<SchoolEventsBridge onSchoolChanged={refresh} onSchoolAlert={handleSchoolAlert} />
			) : null}
			{children}
			{toastAlert ? (
				<TeacherAlertToast
					studentName={toastAlert.studentName}
					severity={toastAlert.severity}
					summary={toastAlert.summary}
					onDismiss={dismissToast}
				/>
			) : null}
		</SchoolContext.Provider>
	);
}

export function useSchool(): SchoolContextValue {
	return useContext(SchoolContext);
}

export function SchoolRoleSwitcher({ className }: { className?: string }) {
	const { state, role, activeStudent, openAlerts, setRole, setActiveStudent } = useSchool();
	const students = state?.students ?? [];

	return (
		<div className={["flex w-full flex-col gap-1.5", className ?? ""].filter(Boolean).join(" ")}>
			<div
				role="group"
				aria-label="Ansicht wechseln"
				className="flex w-full items-center rounded-full border border-border bg-card p-0.5 text-xs font-ui"
			>
				<button
					type="button"
					aria-pressed={role === "teacher"}
					onClick={() => void setRole("teacher")}
					className={[
						"inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 py-1 transition-colors",
						role === "teacher"
							? "bg-accent font-medium text-foreground"
							: "text-muted-foreground hover:text-foreground",
					].join(" ")}
				>
					<GraduationCap className="size-3.5 shrink-0" aria-hidden="true" />
					<span>Lehrkraft</span>
					{openAlerts.length > 0 ? (
						<span className="inline-flex min-w-4 items-center justify-center rounded-full bg-destructive/20 px-1 text-[10px] font-semibold text-destructive">
							{openAlerts.length}
						</span>
					) : null}
				</button>
				<button
					type="button"
					aria-pressed={role === "student"}
					onClick={() => void setRole("student")}
					className={[
						"inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-2.5 py-1 transition-colors",
						role === "student"
							? "bg-accent font-medium text-foreground"
							: "text-muted-foreground hover:text-foreground",
					].join(" ")}
				>
					<UserRound className="size-3.5 shrink-0" aria-hidden="true" />
					<span>Schüler:in</span>
				</button>
			</div>

			{role === "student" && students.length > 0 ? (
				<label className="flex w-full items-center gap-1.5">
					<UserRound className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
					<span className="sr-only">Aktive Schülerin oder aktiven Schüler wählen</span>
					<select
						aria-label="Aktive Schülerin oder aktiven Schüler wählen"
						value={activeStudent?.id ?? students[0]?.id ?? ""}
						onChange={(event) => void setActiveStudent(event.target.value)}
						className="w-full min-w-0 rounded-md border border-border bg-card px-2 py-1 text-xs font-ui text-foreground transition-colors hover:bg-accent"
					>
						{students.map((student) => (
							<option key={student.id} value={student.id}>
								{student.name}
							</option>
						))}
					</select>
				</label>
			) : null}
		</div>
	);
}

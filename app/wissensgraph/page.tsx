"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeftIcon, UserIcon, UsersIcon } from "lucide-react";
import { GraphView } from "@/components/graph-view";
import { SidebarToggle } from "@/components/sidebar";
import { useSchool } from "@/components/school-context";
import { useI18n } from "@/components/i18n";

function WissensgraphContent() {
	const router = useRouter();
	const searchParams = useSearchParams();
	const school = useSchool();
	const { locale } = useI18n();
	const isDe = locale === "de";
	const [folderFilterSlot, setFolderFilterSlot] = useState<HTMLElement | null>(null);

	const isStudent = school.role === "student";
	const fach = searchParams.get("fach");
	const knoten = searchParams.get("knoten");
	const urlStudentId = searchParams.get("studentId");

	const classStudents = useMemo(() => {
		const students = school.state?.students ?? [];
		const activeClassId = school.state?.activeClassId;
		if (!activeClassId) return students;
		const inClass = students.filter((s) => s.classId === activeClassId);
		// If teacher deep-linked a student from another class, still show them in selector.
		if (urlStudentId && !inClass.some((s) => s.id === urlStudentId)) {
			const extra = students.find((s) => s.id === urlStudentId);
			if (extra) return [extra, ...inClass];
		}
		return inClass;
	}, [school.state?.students, school.state?.activeClassId, urlStudentId]);

	const activeClass = useMemo(
		() => (school.state?.classes ?? []).find((c) => c.id === school.state?.activeClassId) ?? null,
		[school.state?.classes, school.state?.activeClassId],
	);

	// Effective student filter:
	// - Student mode: ALWAYS locked to activeStudent.id (never another student).
	// - Teacher mode: ?studentId=<id> if set, otherwise null (whole active class).
	const effectiveStudentId = isStudent
		? (school.activeStudent?.id ?? school.authUser?.studentId ?? null)
		: urlStudentId && urlStudentId !== "all"
			? urlStudentId
			: null;

	const effectiveClassId =
		!isStudent && !effectiveStudentId ? (activeClass?.id ?? null) : null;

	const activeStudent = useMemo(
		() =>
			effectiveStudentId
				? (school.state?.students ?? []).find((s) => s.id === effectiveStudentId) ?? null
				: null,
		[effectiveStudentId, school.state?.students],
	);

	const backHref = isStudent ? "/lernen" : "/lehrer";
	const backLabel = isStudent
		? isDe
			? "Zurück zum Lernplan"
			: "Back to learning plan"
		: isDe
			? "Lehrer-Cockpit"
			: "Teacher Cockpit";

	const handleTeacherStudentChange = (nextId: string) => {
		const params = new URLSearchParams(searchParams.toString());
		if (!nextId || nextId === "all") {
			params.delete("studentId");
		} else {
			params.set("studentId", nextId);
		}
		const qs = params.toString();
		router.replace(qs ? `/wissensgraph?${qs}` : "/wissensgraph");
	};

	return (
		<div className="relative h-dvh w-full min-w-0 overflow-hidden bg-background">
			{/* Window-drag strip first in DOM so every later lh-no-drag control
			    carves out cleanly in Electron. */}
			<div className="lh-drag absolute inset-x-0 top-0 h-13" aria-hidden="true" />

			<main className="absolute inset-0">
				<GraphView
					folderFilterSlot={folderFilterSlot}
					hideNotesImport={isStudent}
					locale={locale}
					initialCategoryId={fach}
					initialNodeId={knoten}
					studentId={effectiveStudentId}
					classId={effectiveClassId}
					studentName={activeStudent?.name ?? null}
					isStudentView={isStudent}
				/>
			</main>

			{/* Top-left chrome band (36px height at top-2, aligned with GraphChromeRow
			    and sitting cleanly above GraphCategoryNav's top-14 pill bar). */}
			<header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-3 py-2">
				<div className="lh-no-drag pointer-events-auto flex flex-wrap items-center gap-2">
					<SidebarToggle />
					<Link
						href={backHref}
						data-testid="wissensgraph-back-link"
						className="lh-no-drag flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card/90 px-3 text-xs font-semibold text-foreground shadow-sm backdrop-blur transition-colors hover:bg-accent"
					>
						<ArrowLeftIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
						<span>{backLabel}</span>
					</Link>

					{/* Per-student identity badge (student) or student switcher (teacher) */}
					{isStudent && activeStudent ? (
						<div
							data-testid="student-graph-owner-badge"
							className="flex h-9 items-center gap-1.5 rounded-xl border border-[#3cb7ba]/40 bg-[#ecffff]/95 px-3 text-xs font-semibold text-[#1f5c5f] shadow-sm backdrop-blur"
						>
							<UserIcon className="size-3.5 shrink-0" aria-hidden="true" />
							<span>
								{isDe
									? `Persönlicher Wissensgraph · ${activeStudent.name}`
									: `Personal graph · ${activeStudent.name}`}
							</span>
						</div>
					) : !isStudent && classStudents.length > 0 ? (
						<label className="flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card/95 px-2.5 text-xs font-medium text-foreground shadow-sm backdrop-blur">
							{effectiveStudentId ? (
								<UserIcon className="size-3.5 shrink-0 text-[#297679]" aria-hidden="true" />
							) : (
								<UsersIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
							)}
							<span className="sr-only">
								{isDe ? "Wissensgraph nach Schüler:in filtern" : "Filter graph by student"}
							</span>
							<select
								data-testid="teacher-graph-student-select"
								value={effectiveStudentId ?? "all"}
								onChange={(e) => handleTeacherStudentChange(e.target.value)}
								className="cursor-pointer bg-transparent pr-1 text-xs font-semibold text-foreground outline-none"
							>
								<option value="all">
									{isDe
										? `Gesamte Klasse (${activeClass?.name ?? "Alle"})`
										: `Whole class (${activeClass?.name ?? "All"})`}
								</option>
								{classStudents.map((s) => (
									<option key={s.id} value={s.id}>
										{s.name}
									</option>
								))}
							</select>
						</label>
					) : null}

					<div
						ref={setFolderFilterSlot}
						data-testid="graph-folder-filter-slot"
						className="lh-no-drag pointer-events-auto empty:hidden"
					/>
				</div>
			</header>
		</div>
	);
}

/**
 * Dedicated full-bleed Knowledge Graph route (/wissensgraph).
 * Isolates each student's personal graph and lets teachers switch smoothly
 * between the whole class and any individual student's graph.
 */
export default function WissensgraphPage() {
	return (
		<Suspense fallback={<div className="h-dvh w-full bg-background" aria-busy="true" />}>
			<WissensgraphContent />
		</Suspense>
	);
}

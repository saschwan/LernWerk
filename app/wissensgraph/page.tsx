"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { GraphView } from "@/components/graph-view";
import { SidebarToggle } from "@/components/sidebar";
import { useSchool } from "@/components/school-context";
import { useI18n } from "@/components/i18n";

function WissensgraphCanvas({
	folderFilterSlot,
	hideNotesImport,
	locale,
}: {
	folderFilterSlot: HTMLElement | null;
	hideNotesImport: boolean;
	locale: "de" | "en";
}) {
	const searchParams = useSearchParams();
	const fach = searchParams.get("fach");
	const knoten = searchParams.get("knoten");

	return (
		<GraphView
			folderFilterSlot={folderFilterSlot}
			hideNotesImport={hideNotesImport}
			locale={locale}
			initialCategoryId={fach}
			initialNodeId={knoten}
		/>
	);
}

/**
 * Dedicated full-bleed Knowledge Graph route (/wissensgraph).
 * Works cleanly in both Teacher and Student modes without the bottom
 * composer/model-setup dock so learners and teachers get a spacious,
 * distraction-free view of the graph and its Category Atlas.
 */
export default function WissensgraphPage() {
	const { role } = useSchool();
	const { locale } = useI18n();
	const [folderFilterSlot, setFolderFilterSlot] = useState<HTMLElement | null>(null);

	const isStudent = role === "student";
	const backHref = isStudent ? "/lernen" : "/lehrer";
	const backLabel = isStudent
		? locale === "en"
			? "Back to learning plan"
			: "Zurück zum Lernplan"
		: locale === "en"
			? "Teacher Cockpit"
			: "Lehrer-Cockpit";

	return (
		<div className="relative h-dvh w-full min-w-0 overflow-hidden bg-background">
			{/* Window-drag strip first in DOM so every later lh-no-drag control
			    carves out cleanly in Electron. */}
			<div className="lh-drag absolute inset-x-0 top-0 h-13" aria-hidden="true" />

			<main className="absolute inset-0">
				<Suspense fallback={<div className="h-full w-full" aria-busy="true" />}>
					<WissensgraphCanvas
						folderFilterSlot={folderFilterSlot}
						hideNotesImport={isStudent}
						locale={locale}
					/>
				</Suspense>
			</main>

			{/* Top-left chrome band (36px height at top-2, aligned with GraphChromeRow
			    and sitting cleanly above GraphCategoryNav's top-14 pill bar). */}
			<header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-3 py-2">
				<div className="lh-no-drag pointer-events-auto flex items-center gap-2">
					<SidebarToggle />
					<Link
						href={backHref}
						data-testid="wissensgraph-back-link"
						className="lh-no-drag flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card/85 px-3 text-xs font-medium text-foreground shadow-lg backdrop-blur transition-colors hover:bg-accent"
					>
						<ArrowLeftIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
						<span>{backLabel}</span>
					</Link>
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

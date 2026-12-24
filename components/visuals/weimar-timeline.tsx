"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Landmark } from "lucide-react";
import { cn } from "@/lib/utils";

export interface WeimarTimelineProps {
	compact?: boolean;
	className?: string;
}

type EraId = "crisis" | "golden" | "collapse";

interface EraSpec {
	id: EraId;
	label: string;
	years: string;
	startYear: number;
	endYear: number;
	color: string;
	badgeClass: string;
}

interface MilestoneSpec {
	id: string;
	year: number;
	dateLabel: string;
	shortLabel: string;
	title: string;
	era: EraId;
	summary: string;
	sourceNote: string;
	examTakeaway: string;
}

const ERAS: readonly EraSpec[] = [
	{
		id: "crisis",
		label: "Krisenjahre",
		years: "1918–1923",
		startYear: 1918,
		endYear: 1923.5,
		color: "#ed9a62",
		badgeClass:
			"border-[#ed9a62]/45 bg-[#ed9a62]/15 text-[#9c501f] dark:text-[#f5b98e]",
	},
	{
		id: "golden",
		label: "Goldene Zwanziger",
		years: "1924–1929",
		startYear: 1923.5,
		endYear: 1929.3,
		color: "#52b89a",
		badgeClass:
			"border-[#52b89a]/45 bg-[#52b89a]/15 text-[#1d6b53] dark:text-[#7cdbb9]",
	},
	{
		id: "collapse",
		label: "Weltwirtschaftskrise & Ende",
		years: "1929–1933",
		startYear: 1929.3,
		endYear: 1933.4,
		color: "#e4706e",
		badgeClass:
			"border-[#e4706e]/45 bg-[#e4706e]/12 text-[#b43c3a] dark:text-[#f29b99]",
	},
];

const MILESTONES: readonly MilestoneSpec[] = [
	{
		id: "novemberrevolution",
		year: 1918.2,
		dateLabel: "9. November 1918",
		shortLabel: "Novemberrev.",
		title: "Novemberrevolution & Ausrufung der Republik",
		era: "crisis",
		summary:
			"Nach der militärischen Niederlage im Ersten Weltkrieg dankt Kaiser Wilhelm II. ab. Philipp Scheidemann ruft in Berlin die deutsche Republik aus.",
		sourceNote:
			"Quellenbezug: Doppelte Ausrufung der Republik (Scheidemann vs. Liebknecht) zeigt die tiefe politische Spaltung der Anfangszeit.",
		examTakeaway:
			"Die junge Demokratie übernimmt das schwere Erbe des verlorenen Krieges („Dolchstoßlegende“).",
	},
	{
		id: "verfassung",
		year: 1919.6,
		dateLabel: "11. August 1919",
		shortLabel: "Verfassung",
		title: "Weimarer Reichsverfassung",
		era: "crisis",
		summary:
			"Erste parlamentarische Demokratie Deutschlands mit Frauenwahlrecht und Grundrechten — aber auch starkem Reichspräsidenten (Art. 48) und reinem Verhältniswahlrecht.",
		sourceNote:
			"Artikel 48 WRV erlaubt Notverordnungen des Reichspräsidenten ohne vorherige Zustimmung des Reichstags.",
		examTakeaway:
			"Fehlende Sperrklausel begünstigt Parteienzersplitterung; Art. 48 wirkt später als Einfallstor für Präsidialkabinette.",
	},
	{
		id: "hyperinflation",
		year: 1923.0,
		dateLabel: "1923",
		shortLabel: "Krisenjahr '23",
		title: "Ruhrkampf, Hyperinflation & Hitlerputsch",
		era: "crisis",
		summary:
			"Französisch-belgische Ruhrbesetzung, passiver Widerstand und Geldentwertung vernichten Ersparnisse. Im November scheitert Hitlers Putschversuch in München.",
		sourceNote:
			"Im November 1923 entspricht 1 US-Dollar rund 4,2 Billionen Mark; erst die Rentenmark stabilisiert die Währung.",
		examTakeaway:
			"Der Mittelstand verliert Vertrauen in die Republik, obwohl die Krise 1923 zunächst noch überwunden wird.",
	},
	{
		id: "dawes_locarno",
		year: 1925.2,
		dateLabel: "1924 / 1925",
		shortLabel: "Dawes & Locarno",
		title: "Dawes-Plan & Verträge von Locarno",
		era: "golden",
		summary:
			"US-Kredite beleben die deutsche Wirtschaft und regeln die Reparationen neu. Mit Locarno (1925) und dem Völkerbundbeitritt (1926) gelingt die außenpolitische Aussöhnung.",
		sourceNote:
			"Außenminister Gustav Stresemann erreicht eine schrittweise Revision des Versailler Systems auf friedlichem Weg.",
		examTakeaway:
			"Scheinblüte: Die wirtschaftliche Erholung bleibt stark abhängig von kurzfristigen amerikanischen Krediten.",
	},
	{
		id: "boersencrash",
		year: 1929.5,
		dateLabel: "24. Oktober 1929",
		shortLabel: "Börsencrash",
		title: "Weltwirtschaftskrise (Schwarzer Freitag)",
		era: "collapse",
		summary:
			"Der New Yorker Börsencrash führt zum sofortigen Abzug von US-Krediten aus Deutschland. Betriebe schließen, die Arbeitslosigkeit steigt bis 1932 auf über 6 Millionen.",
		sourceNote:
			"Im März 1930 zerbricht die letzte parlamentarisch gestützte Große Koalition am Streit um die Arbeitslosenversicherung.",
		examTakeaway:
			"Wirtschaftskrise allein zerstört die Demokratie nicht — sie wirkt als Brandbeschleuniger bestehender Strukturprobleme.",
	},
	{
		id: "praesidialkabinette",
		year: 1931.2,
		dateLabel: "1930–1932",
		shortLabel: "Präsidialkab.",
		title: "Präsidialkabinette & Regieren per Notverordnung",
		era: "collapse",
		summary:
			"Die Kanzler Brüning, von Papen und von Schleicher regieren ohne Parlamentsmehrheit mithilfe von Reichspräsident Hindenburg und Artikel 48.",
		sourceNote:
			"1932 verabschiedet der Reichstag nur noch 5 Gesetze, während 66 Notverordnungen erlassen werden.",
		examTakeaway:
			"Aushöhlung des Parlamentarismus: Demokratische Verfahren werden schon vor 1933 weitgehend außer Kraft gesetzt.",
	},
	{
		id: "machtuebertragung",
		year: 1933.1,
		dateLabel: "30. Januar 1933",
		shortLabel: "30. Jan. 1933",
		title: "Machtübertragung an Adolf Hitler",
		era: "collapse",
		summary:
			"Reichspräsident von Hindenburg ernennt Hitler zum Reichskanzler einer konservativ-nationalsozialistischen Koalition — im Irrglauben, ihn „einrahmen“ zu können.",
		sourceNote:
			"Bei der letzten freien Reichstagswahl (Nov. 1932) erreichte die NSDAP 33,1 % — keine absolute Mehrheit!",
		examTakeaway:
			"Multikausalität: Verfassungsschwächen, Wirtschaftskrise, antidemokratische Eliten und NS-Terror wirken zusammen.",
	},
];

const SVG_W = 600;
const SVG_H = 184;
const PAD_X = 38;
const AXIS_Y = 96;
const YEAR_MIN = 1918;
const YEAR_MAX = 1933.4;

function yearToX(year: number): number {
	return PAD_X + ((year - YEAR_MIN) / (YEAR_MAX - YEAR_MIN)) * (SVG_W - PAD_X * 2);
}

function eraColor(eraId: EraId): string {
	return ERAS.find((e) => e.id === eraId)?.color ?? "#297679";
}

export function WeimarTimeline({
	compact = false,
	className,
}: WeimarTimelineProps) {
	const [selectedIndex, setSelectedIndex] = useState<number>(1);

	const active = MILESTONES[selectedIndex] ?? MILESTONES[0]!;
	const activeEra = ERAS.find((e) => e.id === active.era) ?? ERAS[0]!;

	const goPrev = () =>
		setSelectedIndex((idx) => (idx > 0 ? idx - 1 : MILESTONES.length - 1));
	const goNext = () =>
		setSelectedIndex((idx) => (idx < MILESTONES.length - 1 ? idx + 1 : 0));

	return (
		<div
			className={cn(
				"rounded-xl border border-[#e8e8e8] bg-white text-[#09090b] dark:border-border dark:bg-card dark:text-foreground",
				compact ? "p-3" : "p-4",
				className,
			)}
		>
			{/* Era legend */}
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-2">
					{ERAS.map((era) => (
						<span
							key={era.id}
							className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e8e8] bg-[#fcfbfa] px-2.5 py-0.5 text-[11px] font-medium dark:border-border dark:bg-muted/40"
						>
							<span
								className="h-2 w-2 rounded-full"
								style={{ backgroundColor: era.color }}
							/>
							<span>{era.label}</span>
							<span className="font-mono text-[#71717a] dark:text-muted-foreground">
								{era.years}
							</span>
						</span>
					))}
				</div>
				<span className="font-mono text-xs text-[#52525b] tabular-nums dark:text-muted-foreground">
					{selectedIndex + 1} / {MILESTONES.length}
				</span>
			</div>

			{/* Interactive SVG Timeline */}
			<div className="overflow-hidden rounded-lg border border-[#e8e8e8] bg-[#fcfbfa] dark:border-border dark:bg-[#171a1d]">
				<svg
					viewBox={`0 0 ${SVG_W} ${SVG_H}`}
					className="block h-auto w-full select-none"
					role="img"
					aria-label="Interaktive Zeitachse der Weimarer Republik von 1918 bis 1933"
				>
					{/* Era colored bands */}
					{ERAS.map((era) => {
						const x1 = yearToX(era.startYear);
						const x2 = yearToX(era.endYear);
						return (
							<g key={era.id}>
								<rect
									x={x1}
									y={14}
									width={Math.max(4, x2 - x1)}
									height={152}
									rx={6}
									fill={era.color}
									fillOpacity={0.07}
								/>
								<line
									x1={x1}
									y1={AXIS_Y}
									x2={x2}
									y2={AXIS_Y}
									stroke={era.color}
									strokeWidth={4}
									strokeLinecap="round"
								/>
								<text
									x={(x1 + x2) / 2}
									y={29}
									textAnchor="middle"
									fontSize={9.5}
									fontWeight={700}
									fill={era.color}
								>
									{era.years}
								</text>
							</g>
						);
					})}

					{/* Milestone nodes with alternating callout stems */}
					{MILESTONES.map((node, index) => {
						const cx = yearToX(node.year);
						const isSelected = index === selectedIndex;
						const color = eraColor(node.era);
						const isAbove = index % 2 === 0;
						const labelY = isAbove ? AXIS_Y - 30 : AXIS_Y + 42;
						const yearY = isAbove ? AXIS_Y - 17 : AXIS_Y + 28;
						const stemEnd = isAbove ? AXIS_Y - 10 : AXIS_Y + 10;

						return (
							<g
								key={node.id}
								onClick={() => setSelectedIndex(index)}
								className="cursor-pointer"
								role="button"
								tabIndex={0}
								aria-label={`${node.dateLabel}: ${node.title}`}
								onKeyDown={(ev) => {
									if (ev.key === "Enter" || ev.key === " ") {
										ev.preventDefault();
										setSelectedIndex(index);
									}
								}}
							>
								<line
									x1={cx}
									y1={AXIS_Y}
									x2={cx}
									y2={stemEnd}
									stroke={color}
									strokeWidth={isSelected ? 2 : 1.2}
									strokeOpacity={isSelected ? 1 : 0.6}
								/>
								{isSelected && (
									<circle cx={cx} cy={AXIS_Y} r={13} fill={color} fillOpacity={0.22} />
								)}
								<circle
									cx={cx}
									cy={AXIS_Y}
									r={isSelected ? 7.5 : 5.5}
									fill={isSelected ? color : "#ffffff"}
									stroke={color}
									strokeWidth={2.5}
								/>
								<text
									x={cx}
									y={yearY}
									textAnchor="middle"
									fontSize={9.5}
									fontWeight={700}
									fill={isSelected ? color : "currentColor"}
									fillOpacity={isSelected ? 1 : 0.7}
									fontFamily="var(--font-mono)"
								>
									{Math.floor(node.year)}
								</text>
								<text
									x={cx}
									y={labelY}
									textAnchor="middle"
									fontSize={9.5}
									fontWeight={isSelected ? 700 : 500}
									fill="currentColor"
									fillOpacity={isSelected ? 1 : 0.72}
								>
									{node.shortLabel}
								</text>
							</g>
						);
					})}
				</svg>
			</div>

			{/* Selected milestone source card */}
			<div className="mt-3 rounded-lg border border-[#e8e8e8] bg-[#f5f1ed] p-3 dark:border-border dark:bg-muted/50">
				<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
					<div className="flex flex-wrap items-center gap-2">
						<span
							className={cn(
								"rounded-full border px-2 py-0.5 text-[11px] font-semibold",
								activeEra.badgeClass,
							)}
						>
							{activeEra.label} ({activeEra.years})
						</span>
						<span className="font-mono text-xs font-semibold text-[#52525b] dark:text-muted-foreground">
							{active.dateLabel}
						</span>
					</div>

					<div className="flex items-center gap-1">
						<button
							type="button"
							onClick={goPrev}
							aria-label="Vorheriger Meilenstein"
							className="rounded-md border border-[#dcd6cf] bg-white p-1 text-[#09090b] hover:border-[#297679] dark:border-border dark:bg-card dark:text-foreground"
						>
							<ChevronLeft className="h-3.5 w-3.5" />
						</button>
						<button
							type="button"
							onClick={goNext}
							aria-label="Nächster Meilenstein"
							className="rounded-md border border-[#dcd6cf] bg-white p-1 text-[#09090b] hover:border-[#297679] dark:border-border dark:bg-card dark:text-foreground"
						>
							<ChevronRight className="h-3.5 w-3.5" />
						</button>
					</div>
				</div>

				<div className="rounded-lg border border-[#e8e8e8] bg-white p-3 dark:border-border dark:bg-card">
					<div className="flex items-start gap-2">
						<Landmark className="mt-0.5 h-4 w-4 shrink-0 text-[#297679] dark:text-[#3cb7ba]" />
						<div className="space-y-1.5">
							<h4 className="text-sm font-semibold text-[#09090b] dark:text-foreground">
								{active.title}
							</h4>
							<p className="text-xs leading-relaxed text-[#09090b] dark:text-foreground">
								{active.summary}
							</p>
							<p className="text-xs leading-relaxed text-[#52525b] dark:text-muted-foreground">
								{active.sourceNote}
							</p>
							<div className="rounded-md border border-[#297679]/25 bg-[#297679]/8 px-2.5 py-1.5 text-xs font-medium text-[#1f5c5f] dark:border-[#3cb7ba]/30 dark:bg-[#3cb7ba]/10 dark:text-[#7cd6d8]">
								Einordnung: {active.examTakeaway}
							</div>
						</div>
					</div>
				</div>

				{/* Quick milestone jump pills */}
				<div className="mt-2.5 flex flex-wrap gap-1">
					{MILESTONES.map((node, index) => {
						const isSelected = index === selectedIndex;
						return (
							<button
								key={node.id}
								type="button"
								onClick={() => setSelectedIndex(index)}
								className={cn(
									"rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors",
									isSelected
										? "border-[#297679] bg-[#297679] text-white"
										: "border-[#dcd6cf] bg-white text-[#52525b] hover:text-[#09090b] dark:border-border dark:bg-card dark:text-muted-foreground dark:hover:text-foreground",
								)}
							>
								{Math.floor(node.year)} · {node.shortLabel}
							</button>
						);
					})}
				</div>
			</div>
		</div>
	);
}

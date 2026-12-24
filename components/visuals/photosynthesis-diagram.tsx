"use client";

import { useId, useMemo, useState } from "react";
import { Leaf, Sun, Wind } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PhotosynthesisDiagramProps {
	compact?: boolean;
	className?: string;
}

type StageId = "light" | "carriers" | "calvin";

interface StageInfo {
	id: StageId;
	label: string;
	location: string;
	equation: string;
	explanation: string;
	misconceptionNote: string;
}

const STAGES: readonly StageInfo[] = [
	{
		id: "light",
		label: "Lichtreaktion",
		location: "Thylakoidmembran (Grana)",
		equation: "Licht + H₂O → O₂ + ATP + NADPH",
		explanation:
			"Chlorophyll fängt Lichtenergie ein. Wasser wird durch Fotolyse gespalten — dabei entsteht Sauerstoff (O₂), und die Energieträger ATP sowie NADPH werden aufgeladen.",
		misconceptionNote:
			"Wichtig: Der freigesetzte Sauerstoff (O₂) stammt aus der Spaltung von Wasser (H₂O), nicht aus CO₂!",
	},
	{
		id: "carriers",
		label: "Energieträger ATP/NADPH",
		location: "Übergang Thylakoid ↔ Stroma",
		equation: "ATP + NADPH ⇄ ADP + Pᵢ + NADP⁺",
		explanation:
			"ATP und NADPH funktionieren wie wiederaufladbare Akkus: Sie transportieren chemische Energie und Elektronen aus der Lichtreaktion in den Calvin-Zyklus.",
		misconceptionNote:
			"Ohne Licht fehlen aufgeladenes ATP und NADPH — deshalb kommt bald auch der Calvin-Zyklus zum Stillstand.",
	},
	{
		id: "calvin",
		label: "Calvin-Zyklus",
		location: "Stroma (Chloroplastenplasma)",
		equation: "CO₂ + ATP + NADPH → Glucose (C₆H₁₂O₆)",
		explanation:
			"In der lichtunabhängigen Reaktion wird Kohlenstoffdioxid (CO₂) schrittweise gebunden und mithilfe von ATP und NADPH zu energiereicher Glucose aufgebaut.",
		misconceptionNote:
			"Merksatz: Die „Dunkelreaktion“ läuft nicht nur nachts ab — sie braucht lediglich kein direktes Licht, wohl aber ATP & NADPH aus der Lichtreaktion.",
	},
];

export function PhotosynthesisDiagram({
	compact = false,
	className,
}: PhotosynthesisDiagramProps) {
	const [lightIntensity, setLightIntensity] = useState<number>(80);
	const [co2Level, setCo2Level] = useState<number>(75);
	const [activeStage, setActiveStage] = useState<StageId>("light");

	const rawId = useId();
	const idPrefix = `photo-${rawId.replace(/:/g, "")}`;

	// Blackman limiting-factor model: overall glucose rate is limited by the scarcer input.
	const glucoseOutput = useMemo(
		() => Math.round(Math.min(lightIntensity, co2Level)),
		[lightIntensity, co2Level],
	);

	const limitingHint = useMemo(() => {
		if (lightIntensity === 0 && co2Level === 0) {
			return "Keine Lichtenergie & kein CO₂ → Fotosynthese ruht (0 %).";
		}
		if (lightIntensity === 0) {
			return "Ohne Licht kein ATP/NADPH → Glucose-Synthese stoppt.";
		}
		if (co2Level === 0) {
			return "Ohne CO₂ fehlt der Kohlenstoff für den Calvin-Zyklus → 0 % Glucose.";
		}
		if (lightIntensity + 8 < co2Level) {
			return "Limitierender Faktor: Lichtintensität bremst die Gesamtrate.";
		}
		if (co2Level + 8 < lightIntensity) {
			return "Limitierender Faktor: CO₂-Konzentration bremst den Calvin-Zyklus.";
		}
		return "Ausgewogene Versorgung: Lichtreaktion und Calvin-Zyklus laufen synchron.";
	}, [lightIntensity, co2Level]);

	const stageInfo =
		STAGES.find((stage) => stage.id === activeStage) ?? STAGES[0]!;

	const lightOpacity = Math.max(0.18, lightIntensity / 100);
	const co2Opacity = Math.max(0.18, co2Level / 100);
	const glucoseOpacity = Math.max(0.18, glucoseOutput / 100);

	return (
		<div
			className={cn(
				"rounded-xl border border-[#e8e8e8] bg-white text-[#09090b] dark:border-border dark:bg-card dark:text-foreground",
				compact ? "p-3" : "p-4",
				className,
			)}
		>
			{/* Header meter */}
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<span className="inline-flex items-center gap-1.5 rounded-lg border border-[#52b89a]/40 bg-[#52b89a]/12 px-2.5 py-1 text-xs font-semibold text-[#1d6b53] dark:text-[#7cdbb9]">
						<Leaf className="h-3.5 w-3.5" />
						Chloroplast · 6 CO₂ + 6 H₂O → C₆H₁₂O₆ + 6 O₂
					</span>
				</div>
				<div className="flex items-center gap-2">
					<span className="text-xs text-[#52525b] dark:text-muted-foreground">
						Glucose-Ausbeute
					</span>
					<span className="rounded-md border border-[#297679]/30 bg-[#297679]/10 px-2 py-0.5 font-mono text-xs font-bold text-[#1f5c5f] tabular-nums dark:text-[#7cd6d8]">
						{glucoseOutput} %
					</span>
				</div>
			</div>

			{/* Interactive Chloroplast SVG */}
			<div className="overflow-hidden rounded-lg border border-[#e8e8e8] bg-[#fcfbfa] dark:border-border dark:bg-[#171a1d]">
				<svg
					viewBox="0 0 560 288"
					className="block h-auto w-full select-none"
					role="img"
					aria-label={`Chloroplast-Diagramm: Lichtintensität ${lightIntensity} Prozent, CO2 ${co2Level} Prozent, Glucose-Ausbeute ${glucoseOutput} Prozent`}
				>
					<defs>
						<marker
							id={`${idPrefix}-teal`}
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="6"
							markerHeight="6"
							orient="auto"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#297679" />
						</marker>
						<marker
							id={`${idPrefix}-terra`}
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="6"
							markerHeight="6"
							orient="auto"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#ed9a62" />
						</marker>
						<marker
							id={`${idPrefix}-sage`}
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="6"
							markerHeight="6"
							orient="auto"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#52b89a" />
						</marker>
					</defs>

					{/* Outer & inner chloroplast membrane */}
					<rect
						x={22}
						y={34}
						width={516}
						height={224}
						rx={86}
						fill="#52b89a"
						fillOpacity={0.07}
						stroke="#297679"
						strokeWidth={2.5}
					/>
					<rect
						x={31}
						y={43}
						width={498}
						height={206}
						rx={78}
						fill="#52b89a"
						fillOpacity={0.05}
						stroke="#52b89a"
						strokeWidth={1.4}
						strokeDasharray="6 4"
					/>
					<text
						x={280}
						y={238}
						textAnchor="middle"
						fontSize={10}
						fontWeight={600}
						fill="currentColor"
						fillOpacity={0.5}
					>
						Äußere & innere Membran · Stroma (Innenraum)
					</text>

					{/* Light rays entering from top left */}
					<g opacity={lightOpacity}>
						<circle cx={68} cy={22} r={14} fill="#ed9a62" fillOpacity={0.25} />
						<circle cx={68} cy={22} r={8} fill="#ed9a62" />
						<line
							x1={78}
							y1={32}
							x2={122}
							y2={74}
							stroke="#ed9a62"
							strokeWidth={2.4}
							strokeLinecap="round"
							markerEnd={`url(#${idPrefix}-terra)`}
						/>
						<line
							x1={92}
							y1={28}
							x2={142}
							y2={74}
							stroke="#ed9a62"
							strokeWidth={2.4}
							strokeLinecap="round"
							markerEnd={`url(#${idPrefix}-terra)`}
						/>
						<text
							x={108}
							y={22}
							fontSize={10.5}
							fontWeight={700}
							fill="#c96f34"
						>
							Licht ({lightIntensity} %)
						</text>
					</g>

					{/* Stage 1: Thylakoid Grana (Lichtreaktion) */}
					<g
						onClick={() => setActiveStage("light")}
						className="cursor-pointer"
						role="button"
						tabIndex={0}
						aria-label="Lichtreaktion in den Thylakoiden auswählen"
						onKeyDown={(ev) => {
							if (ev.key === "Enter" || ev.key === " ") {
								ev.preventDefault();
								setActiveStage("light");
							}
						}}
					>
						<rect
							x={66}
							y={76}
							width={158}
							height={138}
							rx={18}
							fill="#52b89a"
							fillOpacity={activeStage === "light" ? 0.16 : 0.08}
							stroke={activeStage === "light" ? "#297679" : "#52b89a"}
							strokeWidth={activeStage === "light" ? 2.2 : 1.2}
						/>
						{/* Grana stacks */}
						{[92, 108, 124, 140].map((yPos) => (
							<rect
								key={`g1-${yPos}`}
								x={84}
								y={yPos}
								width={50}
								height={12}
								rx={6}
								fill="#297679"
								fillOpacity={0.35 + lightOpacity * 0.45}
								stroke="#297679"
								strokeWidth={1.2}
							/>
						))}
						{[100, 116, 132].map((yPos) => (
							<rect
								key={`g2-${yPos}`}
								x={156}
								y={yPos}
								width={50}
								height={12}
								rx={6}
								fill="#52b89a"
								fillOpacity={0.35 + lightOpacity * 0.45}
								stroke="#297679"
								strokeWidth={1.2}
							/>
						))}
						{/* Stroma lamellae */}
						<line
							x1={134}
							y1={114}
							x2={156}
							y2={114}
							stroke="#297679"
							strokeWidth={2.5}
						/>
						<line
							x1={134}
							y1={134}
							x2={156}
							y2={134}
							stroke="#297679"
							strokeWidth={2.5}
						/>
						<text
							x={145}
							y={174}
							textAnchor="middle"
							fontSize={12}
							fontWeight={700}
							fill="currentColor"
						>
							Lichtreaktion
						</text>
						<text
							x={145}
							y={191}
							textAnchor="middle"
							fontSize={9.5}
							fill="currentColor"
							fillOpacity={0.65}
						>
							Thylakoide (Grana)
						</text>
					</g>

					{/* H₂O input & O₂ output */}
					<g opacity={lightOpacity}>
						<line
							x1={112}
							y1={274}
							x2={112}
							y2={218}
							stroke="#297679"
							strokeWidth={2.5}
							markerEnd={`url(#${idPrefix}-teal)`}
						/>
						<text
							x={98}
							y={272}
							textAnchor="end"
							fontSize={11}
							fontWeight={700}
							fill="#297679"
							fontFamily="var(--font-mono)"
						>
							H₂O
						</text>

						<line
							x1={178}
							y1={214}
							x2={178}
							y2={270}
							stroke="#52b89a"
							strokeWidth={2.5}
							markerEnd={`url(#${idPrefix}-sage)`}
						/>
						<text
							x={190}
							y={272}
							textAnchor="start"
							fontSize={11}
							fontWeight={700}
							fill="#237a60"
							fontFamily="var(--font-mono)"
						>
							O₂ (Fotolyse)
						</text>
					</g>

					{/* Stage 2: ATP / NADPH shuttle */}
					<g
						onClick={() => setActiveStage("carriers")}
						className="cursor-pointer"
						role="button"
						tabIndex={0}
						aria-label="Energieträger ATP und NADPH auswählen"
						onKeyDown={(ev) => {
							if (ev.key === "Enter" || ev.key === " ") {
								ev.preventDefault();
								setActiveStage("carriers");
							}
						}}
					>
						<rect
							x={230}
							y={98}
							width={106}
							height={92}
							rx={12}
							fill="#ed9a62"
							fillOpacity={activeStage === "carriers" ? 0.16 : 0.06}
							stroke={activeStage === "carriers" ? "#ed9a62" : "#dcd6cf"}
							strokeWidth={activeStage === "carriers" ? 2 : 1}
						/>
						{/* Forward charged carriers */}
						<line
							x1={238}
							y1={126}
							x2={326}
							y2={126}
							stroke="#ed9a62"
							strokeWidth={2.6}
							opacity={lightOpacity}
							markerEnd={`url(#${idPrefix}-terra)`}
						/>
						<text
							x={283}
							y={117}
							textAnchor="middle"
							fontSize={10}
							fontWeight={700}
							fill="#c96f34"
							fontFamily="var(--font-mono)"
						>
							ATP + NADPH
						</text>
						{/* Return discharged carriers */}
						<line
							x1={326}
							y1={164}
							x2={238}
							y2={164}
							stroke="#297679"
							strokeWidth={2}
							strokeDasharray="4 3"
							opacity={Math.max(0.3, glucoseOpacity)}
							markerEnd={`url(#${idPrefix}-teal)`}
						/>
						<text
							x={283}
							y={180}
							textAnchor="middle"
							fontSize={9}
							fontWeight={600}
							fill="currentColor"
							fillOpacity={0.65}
							fontFamily="var(--font-mono)"
						>
							ADP + NADP⁺
						</text>
					</g>

					{/* Stage 3: Stroma / Calvin-Zyklus */}
					<g
						onClick={() => setActiveStage("calvin")}
						className="cursor-pointer"
						role="button"
						tabIndex={0}
						aria-label="Calvin-Zyklus im Stroma auswählen"
						onKeyDown={(ev) => {
							if (ev.key === "Enter" || ev.key === " ") {
								ev.preventDefault();
								setActiveStage("calvin");
							}
						}}
					>
						<rect
							x={344}
							y={76}
							width={158}
							height={138}
							rx={18}
							fill="#297679"
							fillOpacity={activeStage === "calvin" ? 0.14 : 0.06}
							stroke={activeStage === "calvin" ? "#297679" : "#3cb7ba"}
							strokeWidth={activeStage === "calvin" ? 2.2 : 1.2}
						/>
						{/* Calvin cycle ring */}
						<circle
							cx={423}
							cy={138}
							r={39}
							fill="none"
							stroke="#297679"
							strokeWidth={3.2}
							strokeDasharray="18 7"
							opacity={Math.max(0.25, glucoseOpacity)}
						/>
						<circle
							cx={423}
							cy={138}
							r={28}
							fill="#52b89a"
							fillOpacity={glucoseOpacity * 0.22}
						/>
						<text
							x={423}
							y={134}
							textAnchor="middle"
							fontSize={11.5}
							fontWeight={700}
							fill="currentColor"
						>
							Calvin-
						</text>
						<text
							x={423}
							y={149}
							textAnchor="middle"
							fontSize={11.5}
							fontWeight={700}
							fill="currentColor"
						>
							Zyklus
						</text>
						<text
							x={423}
							y={197}
							textAnchor="middle"
							fontSize={9.5}
							fill="currentColor"
							fillOpacity={0.65}
						>
							Stroma (lichtunabhängig)
						</text>
					</g>

					{/* CO₂ input */}
					<g opacity={co2Opacity}>
						<line
							x1={423}
							y1={18}
							x2={423}
							y2={72}
							stroke="#297679"
							strokeWidth={2.6}
							markerEnd={`url(#${idPrefix}-teal)`}
						/>
						<text
							x={435}
							y={26}
							fontSize={11}
							fontWeight={700}
							fill="#297679"
							fontFamily="var(--font-mono)"
						>
							CO₂ ({co2Level} %)
						</text>
					</g>

					{/* Glucose output */}
					<g opacity={glucoseOpacity}>
						<line
							x1={423}
							y1={214}
							x2={423}
							y2={270}
							stroke="#52b89a"
							strokeWidth={3}
							markerEnd={`url(#${idPrefix}-sage)`}
						/>
						<text
							x={435}
							y={272}
							fontSize={11}
							fontWeight={700}
							fill="#237a60"
							fontFamily="var(--font-mono)"
						>
							Glucose ({glucoseOutput} %)
						</text>
					</g>
				</svg>
			</div>

			{/* Clickable stage selector + explanation card */}
			<div className="mt-3 space-y-2">
				<div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Phasen der Fotosynthese">
					{STAGES.map((stage) => {
						const isActive = stage.id === activeStage;
						return (
							<button
								key={stage.id}
								type="button"
								role="tab"
								aria-selected={isActive}
								onClick={() => setActiveStage(stage.id)}
								className={cn(
									"rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
									isActive
										? "border-[#297679] bg-[#297679] text-white"
										: "border-[#e8e8e8] bg-[#fcfbfa] text-[#09090b] hover:border-[#297679]/60 dark:border-border dark:bg-muted/40 dark:text-foreground",
								)}
							>
								{stage.label}
							</button>
						);
					})}
				</div>

				<div className="rounded-lg border border-[#e8e8e8] bg-[#fcfbfa] p-3 text-xs leading-relaxed dark:border-border dark:bg-muted/35">
					<div className="mb-1 flex flex-wrap items-center justify-between gap-2">
						<span className="font-semibold text-[#09090b] dark:text-foreground">
							{stageInfo.label} ·{" "}
							<span className="font-normal text-[#52525b] dark:text-muted-foreground">
								{stageInfo.location}
							</span>
						</span>
						<span className="rounded border border-[#297679]/25 bg-[#297679]/8 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1f5c5f] dark:text-[#7cd6d8]">
							{stageInfo.equation}
						</span>
					</div>
					<p className="text-[#09090b] dark:text-foreground">
						{stageInfo.explanation}
					</p>
					<p className="mt-1.5 font-medium text-[#9c501f] dark:text-[#f5b98e]">
						{stageInfo.misconceptionNote}
					</p>
				</div>
			</div>

			{/* Warm stone controls panel */}
			<div className="mt-3 rounded-lg border border-[#e8e8e8] bg-[#f5f1ed] p-3 dark:border-border dark:bg-muted/50">
				<div className="grid gap-3 sm:grid-cols-2">
					<label className="block space-y-1">
						<div className="flex items-center justify-between text-xs">
							<span className="inline-flex items-center gap-1.5 font-medium text-[#09090b] dark:text-foreground">
								<Sun className="h-3.5 w-3.5 text-[#c96f34]" />
								Lichtintensität
							</span>
							<span className="font-mono font-semibold text-[#c96f34] tabular-nums dark:text-[#ed9a62]">
								{lightIntensity} %
							</span>
						</div>
						<input
							type="range"
							min={0}
							max={100}
							step={5}
							value={lightIntensity}
							onChange={(ev) => setLightIntensity(Number(ev.target.value))}
							aria-label="Lichtintensität in Prozent"
							className="h-1.5 w-full cursor-pointer accent-[#ed9a62]"
						/>
					</label>

					<label className="block space-y-1">
						<div className="flex items-center justify-between text-xs">
							<span className="inline-flex items-center gap-1.5 font-medium text-[#09090b] dark:text-foreground">
								<Wind className="h-3.5 w-3.5 text-[#297679]" />
								CO₂-Konzentration
							</span>
							<span className="font-mono font-semibold text-[#297679] tabular-nums dark:text-[#3cb7ba]">
								{co2Level} %
							</span>
						</div>
						<input
							type="range"
							min={0}
							max={100}
							step={5}
							value={co2Level}
							onChange={(ev) => setCo2Level(Number(ev.target.value))}
							aria-label="CO2-Konzentration in Prozent"
							className="h-1.5 w-full cursor-pointer accent-[#297679]"
						/>
					</label>
				</div>

				{/* Glucose output progress bar */}
				<div className="mt-3 space-y-1">
					<div className="flex items-center justify-between text-xs">
						<span className="font-medium text-[#09090b] dark:text-foreground">
							Glucose-Syntheserate
						</span>
						<span className="font-mono font-bold text-[#237a60] tabular-nums dark:text-[#52b89a]">
							{glucoseOutput} %
						</span>
					</div>
					<div className="h-2 w-full overflow-hidden rounded-full bg-white dark:bg-card">
						<div
							className="h-full rounded-full bg-[#52b89a] transition-all duration-200"
							style={{ width: `${glucoseOutput}%` }}
						/>
					</div>
					<p className="text-[11px] text-[#52525b] dark:text-muted-foreground">
						{limitingHint}
					</p>
				</div>
			</div>
		</div>
	);
}

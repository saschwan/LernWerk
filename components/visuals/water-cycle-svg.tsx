"use client";

import { useState } from "react";
import { CloudRain, Droplets, Mountain, Sun } from "lucide-react";

type StageId = "verdunstung" | "kondensation" | "niederschlag" | "rueckfluss";

interface StageInfo {
	id: StageId;
	step: number;
	title: string;
	shortTitle: string;
	stateOfWater: string;
	explanation: string;
	alpineExample: string;
}

const STAGES: readonly StageInfo[] = [
	{
		id: "verdunstung",
		step: 1,
		title: "1. Verdunstung",
		shortTitle: "Verdunstung",
		stateOfWater: "flüssig → gasförmig (unsichtbar)",
		explanation:
			"Die Sonne wärmt das Wasser im See und in Bächen. Winzige Wasserteilchen steigen als unsichtbarer Wasserdampf in die Luft auf.",
		alpineExample: "Je wärmer die Sonne scheint, desto schneller trocknet auch eine Pfütze auf dem Pausenplatz.",
	},
	{
		id: "kondensation",
		step: 2,
		title: "2. Kondensation & Wolken",
		shortTitle: "Wolkenbildung",
		stateOfWater: "gasförmig → winzige Wassertröpfchen",
		explanation:
			"Weit oben in der kühlen Luft kühlt der Wasserdampf wieder ab. Er wird zu Millionen winziger Wassertröpfchen — daraus entstehen sichtbare Wolken!",
		alpineExample: "Genau dasselbe passiert, wenn dein warmer Atem im Winter in der kalten Luft kleine Nebelwölkchen bildet.",
	},
	{
		id: "niederschlag",
		step: 3,
		title: "3. Niederschlag",
		shortTitle: "Regen / Schnee",
		stateOfWater: "flüssig (Regen) oder fest (Schnee)",
		explanation:
			"Stossen viele kleine Tröpfchen in der Wolke zusammen, werden sie zu schwer und fallen als Regen oder — wenn es kalt genug ist — als Schnee herunter.",
		alpineExample: "In den Schweizer Alpen fällt bei kalten Temperaturen Schnee, der im Frühling wieder schmilzt.",
	},
	{
		id: "rueckfluss",
		step: 4,
		title: "4. Versickerung & Fluss",
		shortTitle: "Grundwasser & Fluss",
		stateOfWater: "flüssig (Grundwasser & Bach)",
		explanation:
			"Ein Teil des Wassers versickert durch Erde und Kies ins saubere Grundwasser. Ein anderer Teil fliesst über Bäche und Flüsse zurück in den See.",
		alpineExample: "So schliesst sich der Kreislauf — dasselbe Wasser reist schon seit Millionen Jahren über die Erde!",
	},
];

export function WaterCycleLab({ compact = false }: { compact?: boolean }) {
	const [sunHeat, setSunHeat] = useState(24);
	const [mountainCold, setMountainCold] = useState(2);
	const [activeStage, setActiveStage] = useState<StageId>("verdunstung");

	const stage = STAGES.find((s) => s.id === activeStage) ?? STAGES[0]!;
	const isSnow = mountainCold <= 0;
	const vaporOpacity = Math.min(1, 0.35 + ((sunHeat - 5) / 30) * 0.65);
	const cloudDensity = Math.min(1, 0.55 + ((sunHeat - 5) / 30) * 0.45);
	const sunRadius = 22 + ((sunHeat - 5) / 30) * 10;

	return (
		<div className="space-y-3">
			{/* Interactive Alpine Water Cycle SVG */}
			<div className="overflow-hidden rounded-xl border border-[#e2ecec] bg-[#f4fbfb]">
				<svg
					viewBox="0 0 680 310"
					className="block h-auto w-full"
					role="img"
					aria-label="Interaktiver Wasserkreislauf in den Schweizer Alpen"
				>
					<defs>
						<linearGradient id="lw-sky" x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="#d9f4f6" />
							<stop offset="100%" stopColor="#f5fbfb" />
						</linearGradient>
						<linearGradient id="lw-lake" x1="0" y1="0" x2="0" y2="1">
							<stop offset="0%" stopColor="#3cb7ba" />
							<stop offset="100%" stopColor="#297679" />
						</linearGradient>
						<linearGradient id="lw-groundwater" x1="0" y1="0" x2="1" y2="0">
							<stop offset="0%" stopColor="#297679" stopOpacity="0.28" />
							<stop offset="100%" stopColor="#3cb7ba" stopOpacity="0.45" />
						</linearGradient>
					</defs>

					{/* Sky */}
					<rect width="680" height="310" fill="url(#lw-sky)" />

					{/* Sun (top-left) */}
					<g
						className="cursor-pointer"
						onClick={() => setActiveStage("verdunstung")}
					>
						<circle cx="88" cy="64" r={sunRadius + 10} fill="#ed9a62" fillOpacity="0.2" />
						<circle cx="88" cy="64" r={sunRadius} fill="#ed9a62" />
						<text x="88" y="68" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ffffff">
							{sunHeat}°C
						</text>
					</g>

					{/* Mountains (right) */}
					<polygon points="360,235 495,88 615,235" fill="#9fb7b8" />
					<polygon points="445,235 568,72 680,235" fill="#7d9d9f" />
					{/* Snow cap when cold */}
					<polygon
						points="495,88 467,122 490,116 508,125 524,120"
						fill="#ffffff"
						opacity={isSnow ? 1 : 0.7}
					/>
					<polygon
						points="568,72 537,114 562,107 583,116 599,110"
						fill="#ffffff"
						opacity={isSnow ? 1 : 0.75}
					/>

					{/* Meadow & Valley ground */}
					<path d="M0,230 Q180,218 350,232 L680,232 L680,310 L0,310 Z" fill="#d9e7df" />
					{/* Ground cross-section + groundwater layer */}
					<rect x="0" y="264" width="680" height="46" fill="#c7b9aa" fillOpacity="0.45" />
					<path
						d="M270,276 Q430,270 595,286 L595,298 Q430,285 270,290 Z"
						fill="url(#lw-groundwater)"
					/>

					{/* Lake (left) */}
					<path d="M0,230 Q140,222 282,238 L275,274 L0,274 Z" fill="url(#lw-lake)" />
					<text x="115" y="258" textAnchor="middle" fontSize="12" fontWeight="700" fill="#ffffff">
						See &amp; Fluss
					</text>

					{/* River flowing from mountain back to lake */}
					<path
						d="M522,190 Q460,218 410,232 Q345,244 275,248"
						fill="none"
						stroke={activeStage === "rueckfluss" ? "#1f5c5f" : "#3cb7ba"}
						strokeWidth={activeStage === "rueckfluss" ? 7 : 5}
						strokeLinecap="round"
					/>

					{/* Stage 1: Rising water vapor arrows */}
					<g
						className="cursor-pointer"
						opacity={activeStage === "verdunstung" ? 1 : vaporOpacity}
						onClick={() => setActiveStage("verdunstung")}
					>
						{[115, 165, 215].map((x) => (
							<g key={x}>
								<path
									d={`M${x},220 Q${x - 8},185 ${x},155 Q${x + 8},130 ${x},110`}
									fill="none"
									stroke={activeStage === "verdunstung" ? "#c96a2b" : "#ed9a62"}
									strokeWidth={activeStage === "verdunstung" ? 3.5 : 2.5}
									strokeDasharray="6 4"
									strokeLinecap="round"
								/>
								<polygon
									points={`${x},102 ${x - 5},113 ${x + 5},113`}
									fill={activeStage === "verdunstung" ? "#c96a2b" : "#ed9a62"}
								/>
							</g>
						))}
						<rect
							x="98"
							y="156"
							width="134"
							height="24"
							rx="12"
							fill={activeStage === "verdunstung" ? "#297679" : "#ffffff"}
							stroke="#297679"
							strokeWidth="1.5"
						/>
						<text
							x="165"
							y="172"
							textAnchor="middle"
							fontSize="11.5"
							fontWeight="700"
							fill={activeStage === "verdunstung" ? "#ffffff" : "#1f5c5f"}
						>
							1. Verdunstung
						</text>
					</g>

					{/* Stage 2: Cloud condensation */}
					<g
						className="cursor-pointer"
						opacity={activeStage === "kondensation" ? 1 : cloudDensity}
						onClick={() => setActiveStage("kondensation")}
					>
						<g fill="#ffffff" stroke={activeStage === "kondensation" ? "#297679" : "#96b8ba"} strokeWidth={activeStage === "kondensation" ? 2.5 : 1.5}>
							<circle cx="290" cy="76" r="24" />
							<circle cx="322" cy="64" r="30" />
							<circle cx="358" cy="74" r="25" />
							<rect x="288" y="74" width="72" height="24" stroke="none" />
						</g>
						{/* Wind arrow towards mountain cloud */}
						<path d="M392,76 L450,76" stroke="#297679" strokeWidth="2.5" strokeDasharray="5 4" />
						<polygon points="458,76 447,71 447,81" fill="#297679" />
						<rect
							x="255"
							y="22"
							width="142"
							height="24"
							rx="12"
							fill={activeStage === "kondensation" ? "#297679" : "#ffffff"}
							stroke="#297679"
							strokeWidth="1.5"
						/>
						<text
							x="326"
							y="38"
							textAnchor="middle"
							fontSize="11.5"
							fontWeight="700"
							fill={activeStage === "kondensation" ? "#ffffff" : "#1f5c5f"}
						>
							2. Wolkenbildung
						</text>
					</g>

					{/* Stage 3: Precipitation over mountain */}
					<g
						className="cursor-pointer"
						onClick={() => setActiveStage("niederschlag")}
					>
						<g fill="#e4eff0" stroke={activeStage === "niederschlag" ? "#297679" : "#7e9fa1"} strokeWidth={activeStage === "niederschlag" ? 2.5 : 1.5}>
							<circle cx="485" cy="68" r="23" />
							<circle cx="518" cy="58" r="28" />
							<circle cx="552" cy="68" r="22" />
							<rect x="485" y="66" width="68" height="22" stroke="none" />
						</g>
						{[485, 508, 530, 550].map((x, idx) =>
							isSnow ? (
								<text
									key={x}
									x={x}
									y={114 + (idx % 2) * 18}
									fontSize="14"
									fontWeight="700"
									fill="#297679"
								>
									*
								</text>
							) : (
								<line
									key={x}
									x1={x}
									y1={96 + (idx % 2) * 10}
									x2={x - 5}
									y2={114 + (idx % 2) * 10}
									stroke="#297679"
									strokeWidth="2.5"
									strokeLinecap="round"
								/>
							),
						)}
						<rect
							x="448"
							y="16"
							width="142"
							height="24"
							rx="12"
							fill={activeStage === "niederschlag" ? "#297679" : "#ffffff"}
							stroke="#297679"
							strokeWidth="1.5"
						/>
						<text
							x="519"
							y="32"
							textAnchor="middle"
							fontSize="11.5"
							fontWeight="700"
							fill={activeStage === "niederschlag" ? "#ffffff" : "#1f5c5f"}
						>
							3. {isSnow ? "Schnee" : "Regen"} ({mountainCold}°C)
						</text>
					</g>

					{/* Stage 4: Groundwater & River Return */}
					<g
						className="cursor-pointer"
						onClick={() => setActiveStage("rueckfluss")}
					>
						<rect
							x="336"
							y="268"
							width="184"
							height="24"
							rx="12"
							fill={activeStage === "rueckfluss" ? "#297679" : "#ffffff"}
							stroke="#297679"
							strokeWidth="1.5"
						/>
						<text
							x="428"
							y="284"
							textAnchor="middle"
							fontSize="11.5"
							fontWeight="700"
							fill={activeStage === "rueckfluss" ? "#ffffff" : "#1f5c5f"}
						>
							4. Grundwasser &amp; Fluss
						</text>
					</g>
				</svg>
			</div>

			{/* Stage Selector Pills */}
			<div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
				{STAGES.map((item) => {
					const active = item.id === activeStage;
					return (
						<button
							key={item.id}
							type="button"
							onClick={() => setActiveStage(item.id)}
							className={`rounded-lg border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
								active
									? "border-[#297679] bg-[#297679] text-white"
									: "border-[#e2e2e2] bg-white text-[#18181b] hover:border-[#297679]/60"
							}`}
						>
							{item.title}
						</button>
					);
				})}
			</div>

			{/* Active stage explanation */}
			<div className="rounded-xl border border-[#e4ecec] bg-[#f8fcfc] p-3.5 text-xs">
				<div className="flex flex-wrap items-center justify-between gap-2">
					<span className="font-bold text-[#1f5c5f]">{stage.title}</span>
					<span className="rounded-full border border-[#3cb7ba]/40 bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1f5c5f]">
						Zustand: {stage.stateOfWater}
					</span>
				</div>
				<p className="mt-1.5 leading-relaxed text-[#27272a]">{stage.explanation}</p>
				{!compact && (
					<p className="mt-1.5 text-[11px] text-[#52525b]">
						<strong>Alltagsbeispiel:</strong> {stage.alpineExample}
					</p>
				)}
			</div>

			{/* Interactive sliders */}
			<div className="grid grid-cols-1 gap-3 rounded-xl border border-[#e8e8e8] bg-white p-3 sm:grid-cols-2">
				<label className="space-y-1 text-xs">
					<div className="flex items-center justify-between font-medium text-[#18181b]">
						<span className="inline-flex items-center gap-1.5">
							<Sun className="size-3.5 text-[#ed9a62]" />
							Sonnenwärme am See
						</span>
						<span className="font-bold text-[#297679] tabular-nums">{sunHeat} °C</span>
					</div>
					<input
						type="range"
						min={5}
						max={35}
						value={sunHeat}
						onChange={(e) => setSunHeat(Number(e.target.value))}
						className="w-full accent-[#297679]"
					/>
					<p className="text-[11px] text-[#52525b]">
						{sunHeat >= 25
							? "Viel Sonne → starke Verdunstung und rasche Wolkenbildung."
							: sunHeat <= 12
								? "Kühle Luft → es verdunstet nur langsam Wasser."
								: "Milde Wärme → stetige Verdunstung über dem See."}
					</p>
				</label>

				<label className="space-y-1 text-xs">
					<div className="flex items-center justify-between font-medium text-[#18181b]">
						<span className="inline-flex items-center gap-1.5">
							{isSnow ? (
								<Mountain className="size-3.5 text-[#297679]" />
							) : (
								<CloudRain className="size-3.5 text-[#3cb7ba]" />
							)}
							Temperatur in den Bergen
						</span>
						<span className="font-bold text-[#297679] tabular-nums">{mountainCold} °C</span>
					</div>
					<input
						type="range"
						min={-8}
						max={12}
						value={mountainCold}
						onChange={(e) => setMountainCold(Number(e.target.value))}
						className="w-full accent-[#297679]"
					/>
					<p className="text-[11px] text-[#52525b]">
						<Droplets className="mr-1 inline size-3 text-[#297679]" />
						{isSnow
							? "Unter 0 °C gefrieren die Tröpfchen → es fällt Schnee auf die Gipfel."
							: "Über 0 °C fallen die Tröpfchen als Regen ins Tal."}
					</p>
				</label>
			</div>
		</div>
	);
}

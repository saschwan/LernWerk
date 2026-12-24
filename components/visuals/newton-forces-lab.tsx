"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

export interface NewtonForcesLabProps {
	compact?: boolean;
	className?: string;
}

const SVG_W = 560;
const SVG_H = 224;
const BLOCK_CX = 280;
const BLOCK_W = 92;
const BLOCK_H = 54;
const TRACK_Y = 166;
const BLOCK_Y = TRACK_Y - BLOCK_H - 8;
const MAX_ARROW_PX = 148;
const PIXELS_PER_METER = 18;

function fmt(value: number, decimals = 1): string {
	return value.toFixed(decimals).replace(".", ",");
}

interface PresetSpec {
	id: string;
	label: string;
	f1: number;
	fr: number;
	mass: number;
	initialV: number;
}

const PRESETS: readonly PresetSpec[] = [
	{
		id: "equilibrium",
		label: "Kräftegleichgewicht",
		f1: 15,
		fr: 15,
		mass: 5,
		initialV: 4,
	},
	{
		id: "accelerate",
		label: "Beschleunigung",
		f1: 24,
		fr: 4,
		mass: 4,
		initialV: 0,
	},
	{
		id: "brake",
		label: "Abbremsen",
		f1: 4,
		fr: 14,
		mass: 5,
		initialV: 9,
	},
];

export function NewtonForcesLab({
	compact = false,
	className,
}: NewtonForcesLabProps) {
	const [driveForce, setDriveForce] = useState<number>(16);
	const [frictionForce, setFrictionForce] = useState<number>(6);
	const [mass, setMass] = useState<number>(5);
	const [running, setRunning] = useState<boolean>(false);
	const [velocity, setVelocity] = useState<number>(0);
	const [distance, setDistance] = useState<number>(0);

	const rawId = useId();
	const idPrefix = `newton-${rawId.replace(/:/g, "")}`;

	const simRef = useRef({
		v: 0,
		x: 0,
		lastTs: 0,
	});

	const forcesRef = useRef({ driveForce, frictionForce, mass });
	forcesRef.current = { driveForce, frictionForce, mass };

	useEffect(() => {
		if (!running) {
			simRef.current.lastTs = 0;
			return;
		}

		let rafId = 0;
		const step = (ts: number) => {
			if (simRef.current.lastTs === 0) {
				simRef.current.lastTs = ts;
				rafId = window.requestAnimationFrame(step);
				return;
			}

			const dt = Math.min(0.05, Math.max(0, (ts - simRef.current.lastTs) / 1000));
			simRef.current.lastTs = ts;

			const { driveForce: f1, frictionForce: fr, mass: m } = forcesRef.current;
			const fResNow = f1 - fr;
			const aNow = fResNow / m;

			let nextV = simRef.current.v;
			if (nextV > 0 || fResNow > 0) {
				nextV = nextV + aNow * dt;
				// Sliding friction slows a moving sled down to rest without accelerating it backwards.
				if (fResNow < 0 && nextV < 0) {
					nextV = 0;
				}
			}
			nextV = Math.max(0, Math.min(30, nextV));

			const nextX = simRef.current.x + nextV * dt;
			simRef.current.v = nextV;
			simRef.current.x = nextX;

			setVelocity(nextV);
			setDistance(nextX);

			rafId = window.requestAnimationFrame(step);
		};

		rafId = window.requestAnimationFrame(step);
		return () => {
			window.cancelAnimationFrame(rafId);
		};
	}, [running]);

	const fRes = driveForce - frictionForce;
	const acceleration = fRes / mass;

	const f1Len = (driveForce / 40) * MAX_ARROW_PX;
	const frLen = (frictionForce / 40) * MAX_ARROW_PX;
	const fResLen = (Math.abs(fRes) / 40) * MAX_ARROW_PX;

	const insight = useMemo(() => {
		if (fRes === 0 && velocity > 0.05) {
			return {
				text: "Kräftegleichgewicht → Geschwindigkeit bleibt konstant! (1. Newtonsches Gesetz)",
				badgeClass:
					"border-[#52b89a]/45 bg-[#52b89a]/15 text-[#1d6b53] dark:text-[#7cdbb9]",
			};
		}
		if (fRes === 0) {
			return {
				text: "Kräftegleichgewicht (F_res = 0 N) → Geschwindigkeit bleibt unverändert (Ruhe oder gleichförmige Fahrt).",
				badgeClass:
					"border-[#52b89a]/45 bg-[#52b89a]/15 text-[#1d6b53] dark:text-[#7cdbb9]",
			};
		}
		if (fRes > 0) {
			return {
				text: `Antrieb überwiegt (+${fRes} N) → Gleichmäßige Beschleunigung mit a = F_res / m = +${fmt(acceleration, 2)} m/s².`,
				badgeClass:
					"border-[#297679]/35 bg-[#297679]/10 text-[#1f5c5f] dark:text-[#7cd6d8]",
			};
		}
		if (velocity > 0.05) {
			return {
				text: `Reibung überwiegt (${fRes} N) → Der Schlitten bremst mit a = ${fmt(acceleration, 2)} m/s² ab.`,
				badgeClass:
					"border-[#e4706e]/45 bg-[#e4706e]/12 text-[#b43c3a] dark:text-[#f29b99]",
			};
		}
		return {
			text: "Reibung überwiegt im Stillstand → Reibung hemmt Bewegung, beschleunigt aber nicht rückwärts.",
			badgeClass:
				"border-[#ed9a62]/45 bg-[#ed9a62]/14 text-[#9c501f] dark:text-[#f5b98e]",
		};
	}, [fRes, velocity, acceleration]);

	const applyPreset = (preset: PresetSpec) => {
		setDriveForce(preset.f1);
		setFrictionForce(preset.fr);
		setMass(preset.mass);
		simRef.current.v = preset.initialV;
		simRef.current.x = 0;
		simRef.current.lastTs = 0;
		setVelocity(preset.initialV);
		setDistance(0);
		setRunning(true);
	};

	const resetSimulation = () => {
		setRunning(false);
		simRef.current.v = 0;
		simRef.current.x = 0;
		simRef.current.lastTs = 0;
		setVelocity(0);
		setDistance(0);
	};

	// Scrolling rail markers (every 5 m) give immediate visual feedback of speed & constant glide.
	const meterSpacingPx = 5 * PIXELS_PER_METER;
	const scrollOffsetPx = (distance * PIXELS_PER_METER) % meterSpacingPx;
	const baseMeter = Math.floor(distance / 5) * 5;
	const markerIndices = [-2, -1, 0, 1, 2, 3, 4, 5, 6];

	const fResColor = fRes > 0 ? "#52b89a" : "#e4706e";

	return (
		<div
			className={cn(
				"rounded-xl border border-[#e8e8e8] bg-white text-[#09090b] dark:border-border dark:bg-card dark:text-foreground",
				compact ? "p-3" : "p-4",
				className,
			)}
		>
			{/* Telemetry bar */}
			<div className="mb-3 grid grid-cols-3 gap-2">
				<div className="rounded-lg border border-[#e8e8e8] bg-[#fcfbfa] px-2.5 py-1.5 dark:border-border dark:bg-muted/40">
					<div className="text-[11px] text-[#52525b] dark:text-muted-foreground">
						Resultierende F_res
					</div>
					<div
						className={cn(
							"font-mono text-sm font-bold tabular-nums",
							fRes > 0
								? "text-[#237a60] dark:text-[#52b89a]"
								: fRes < 0
									? "text-[#c24140] dark:text-[#e4706e]"
									: "text-[#09090b] dark:text-foreground",
						)}
					>
						{fRes > 0 ? `+${fRes}` : fRes} N
					</div>
				</div>

				<div className="rounded-lg border border-[#e8e8e8] bg-[#fcfbfa] px-2.5 py-1.5 dark:border-border dark:bg-muted/40">
					<div className="text-[11px] text-[#52525b] dark:text-muted-foreground">
						Beschleunigung a = F_res / m
					</div>
					<div className="font-mono text-sm font-bold text-[#297679] tabular-nums dark:text-[#3cb7ba]">
						{acceleration > 0 ? `+${fmt(acceleration, 2)}` : fmt(acceleration, 2)}{" "}
						m/s²
					</div>
				</div>

				<div className="rounded-lg border border-[#e8e8e8] bg-[#fcfbfa] px-2.5 py-1.5 dark:border-border dark:bg-muted/40">
					<div className="text-[11px] text-[#52525b] dark:text-muted-foreground">
						Geschwindigkeit v
					</div>
					<div className="font-mono text-sm font-bold text-[#09090b] tabular-nums dark:text-foreground">
						{fmt(velocity, 1)} m/s
					</div>
				</div>
			</div>

			{/* SVG Physics Track */}
			<div className="overflow-hidden rounded-lg border border-[#e8e8e8] bg-[#fcfbfa] dark:border-border dark:bg-[#171a1d]">
				<svg
					viewBox={`0 0 ${SVG_W} ${SVG_H}`}
					className="block h-auto w-full select-none"
					role="img"
					aria-label={`Kräfte-Simulation: Antriebskraft ${driveForce} N, Reibungskraft ${frictionForce} N, resultierende Kraft ${fRes} N, Masse ${mass} kg`}
				>
					<defs>
						<marker
							id={`${idPrefix}-teal`}
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="6.5"
							markerHeight="6.5"
							orient="auto"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#297679" />
						</marker>
						<marker
							id={`${idPrefix}-terra`}
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="6.5"
							markerHeight="6.5"
							orient="auto"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#ed9a62" />
						</marker>
						<marker
							id={`${idPrefix}-sage`}
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="6.5"
							markerHeight="6.5"
							orient="auto"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#52b89a" />
						</marker>
						<marker
							id={`${idPrefix}-rose`}
							viewBox="0 0 10 10"
							refX="8"
							refY="5"
							markerWidth="6.5"
							markerHeight="6.5"
							orient="auto"
						>
							<path d="M 0 1 L 10 5 L 0 9 z" fill="#e4706e" />
						</marker>
					</defs>

					{/* Resultant Force Vector (above sled) */}
					<g>
						{fRes === 0 ? (
							<g transform={`translate(${BLOCK_CX}, 56)`}>
								<rect
									x={-72}
									y={-14}
									width={144}
									height={24}
									rx={12}
									fill="#52b89a"
									fillOpacity={0.16}
									stroke="#52b89a"
									strokeWidth={1.2}
									strokeDasharray="4 3"
								/>
								<text
									x={0}
									y={2}
									textAnchor="middle"
									fontSize={11}
									fontWeight={700}
									fill="#237a60"
									fontFamily="var(--font-mono)"
								>
									F_res = 0 N (Gleichgewicht)
								</text>
							</g>
						) : (
							<g>
								<line
									x1={BLOCK_CX}
									y1={56}
									x2={
										fRes > 0
											? BLOCK_CX + Math.max(24, fResLen)
											: BLOCK_CX - Math.max(24, fResLen)
									}
									y2={56}
									stroke={fResColor}
									strokeWidth={4}
									strokeLinecap="round"
									markerEnd={`url(#${idPrefix}-${fRes > 0 ? "sage" : "rose"})`}
								/>
								<circle cx={BLOCK_CX} cy={56} r={3.5} fill={fResColor} />
								<text
									x={
										fRes > 0
											? BLOCK_CX + Math.max(24, fResLen) / 2
											: BLOCK_CX - Math.max(24, fResLen) / 2
									}
									y={40}
									textAnchor="middle"
									fontSize={11}
									fontWeight={700}
									fill={fResColor}
									fontFamily="var(--font-mono)"
								>
									F_res = {fRes > 0 ? `+${fRes}` : fRes} N
								</text>
							</g>
						)}
					</g>

					{/* Motion speed streaks behind sled */}
					{velocity > 0.4 && (
						<g opacity={Math.min(0.75, velocity / 12)}>
							<line
								x1={BLOCK_CX - BLOCK_W / 2 - 14}
								y1={BLOCK_Y + 14}
								x2={BLOCK_CX - BLOCK_W / 2 - 14 - Math.min(48, velocity * 3.5)}
								y2={BLOCK_Y + 14}
								stroke="#3cb7ba"
								strokeWidth={2}
								strokeLinecap="round"
							/>
							<line
								x1={BLOCK_CX - BLOCK_W / 2 - 22}
								y1={BLOCK_Y + 28}
								x2={BLOCK_CX - BLOCK_W / 2 - 22 - Math.min(36, velocity * 2.5)}
								y2={BLOCK_Y + 28}
								stroke="#3cb7ba"
								strokeWidth={1.6}
								strokeLinecap="round"
							/>
						</g>
					)}

					{/* Drive force vector F₁ (teal, pointing right) */}
					{driveForce > 0 && (
						<g>
							<line
								x1={BLOCK_CX + BLOCK_W / 2 + 2}
								y1={BLOCK_Y + BLOCK_H / 2}
								x2={BLOCK_CX + BLOCK_W / 2 + 12 + Math.max(18, f1Len)}
								y2={BLOCK_Y + BLOCK_H / 2}
								stroke="#297679"
								strokeWidth={3.5}
								strokeLinecap="round"
								markerEnd={`url(#${idPrefix}-teal)`}
							/>
							<text
								x={BLOCK_CX + BLOCK_W / 2 + 12 + Math.max(18, f1Len) / 2}
								y={BLOCK_Y + BLOCK_H / 2 - 10}
								textAnchor="middle"
								fontSize={11}
								fontWeight={700}
								fill="#297679"
								fontFamily="var(--font-mono)"
							>
								F₁ = {driveForce} N
							</text>
						</g>
					)}

					{/* Friction force vector F_R (terracotta, pointing left) */}
					{frictionForce > 0 && (
						<g>
							<line
								x1={BLOCK_CX - BLOCK_W / 2 - 2}
								y1={BLOCK_Y + BLOCK_H / 2}
								x2={BLOCK_CX - BLOCK_W / 2 - 12 - Math.max(18, frLen)}
								y2={BLOCK_Y + BLOCK_H / 2}
								stroke="#ed9a62"
								strokeWidth={3.5}
								strokeLinecap="round"
								markerEnd={`url(#${idPrefix}-terra)`}
							/>
							<text
								x={BLOCK_CX - BLOCK_W / 2 - 12 - Math.max(18, frLen) / 2}
								y={BLOCK_Y + BLOCK_H / 2 - 10}
								textAnchor="middle"
								fontSize={11}
								fontWeight={700}
								fill="#c96f34"
								fontFamily="var(--font-mono)"
							>
								F_R = {frictionForce} N
							</text>
						</g>
					)}

					{/* Sled / Mass block */}
					<g>
						<rect
							x={BLOCK_CX - BLOCK_W / 2}
							y={BLOCK_Y}
							width={BLOCK_W}
							height={BLOCK_H}
							rx={8}
							fill="#297679"
							fillOpacity={0.14}
							stroke="#297679"
							strokeWidth={2}
						/>
						<text
							x={BLOCK_CX}
							y={BLOCK_Y + 24}
							textAnchor="middle"
							fontSize={12}
							fontWeight={700}
							fill="currentColor"
						>
							Körper
						</text>
						<text
							x={BLOCK_CX}
							y={BLOCK_Y + 41}
							textAnchor="middle"
							fontSize={11}
							fontWeight={600}
							fill="#297679"
							fontFamily="var(--font-mono)"
						>
							m = {fmt(mass, 1)} kg
						</text>
						{/* Runners / wheels */}
						<circle
							cx={BLOCK_CX - 26}
							cy={TRACK_Y - 5}
							r={5.5}
							fill="none"
							stroke="#297679"
							strokeWidth={2}
						/>
						<circle
							cx={BLOCK_CX + 26}
							cy={TRACK_Y - 5}
							r={5.5}
							fill="none"
							stroke="#297679"
							strokeWidth={2}
						/>
					</g>

					{/* Track surface & scrolling distance markers */}
					<line
						x1={16}
						y1={TRACK_Y}
						x2={SVG_W - 16}
						y2={TRACK_Y}
						stroke="currentColor"
						strokeOpacity={0.45}
						strokeWidth={2}
					/>
					<rect
						x={16}
						y={TRACK_Y + 1}
						width={SVG_W - 32}
						height={24}
						fill="currentColor"
						fillOpacity={0.04}
					/>

					{markerIndices.map((idx) => {
						const xPos = idx * meterSpacingPx - scrollOffsetPx + 60;
						if (xPos < 20 || xPos > SVG_W - 20) return null;
						const meterValue = Math.max(0, baseMeter + idx * 5);
						return (
							<g key={idx}>
								<line
									x1={xPos}
									y1={TRACK_Y}
									x2={xPos}
									y2={TRACK_Y + 8}
									stroke="currentColor"
									strokeOpacity={0.35}
									strokeWidth={1.3}
								/>
								<text
									x={xPos}
									y={TRACK_Y + 21}
									textAnchor="middle"
									fontSize={9.5}
									fill="currentColor"
									fillOpacity={0.55}
									fontFamily="var(--font-mono)"
								>
									{meterValue} m
								</text>
							</g>
						);
					})}

					{/* Distance readout in bottom right */}
					<text
						x={SVG_W - 20}
						y={SVG_H - 8}
						textAnchor="end"
						fontSize={10}
						fill="currentColor"
						fillOpacity={0.5}
						fontFamily="var(--font-mono)"
					>
						Strecke s = {fmt(distance, 1)} m
					</text>
				</svg>
			</div>

			{/* Dynamic physics insight badge */}
			<div
				className={cn(
					"mt-3 rounded-lg border px-3 py-2 text-xs font-medium",
					insight.badgeClass,
				)}
			>
				{insight.text}
			</div>

			{/* Warm stone controls */}
			<div className="mt-3 rounded-lg border border-[#e8e8e8] bg-[#f5f1ed] p-3 dark:border-border dark:bg-muted/50">
				<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
					<div className="flex flex-wrap items-center gap-1.5">
						<button
							type="button"
							onClick={() => setRunning((prev) => !prev)}
							className="inline-flex items-center gap-1.5 rounded-md bg-[#297679] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#226467]"
						>
							{running ? (
								<>
									<Pause className="h-3.5 w-3.5" />
									Pause
								</>
							) : (
								<>
									<Play className="h-3.5 w-3.5" />
									Start
								</>
							)}
						</button>
						<button
							type="button"
							onClick={resetSimulation}
							className="inline-flex items-center gap-1 rounded-md border border-[#dcd6cf] bg-white px-2.5 py-1.5 text-xs font-medium text-[#09090b] hover:border-[#297679]/60 dark:border-border dark:bg-card dark:text-foreground"
						>
							<RotateCcw className="h-3.5 w-3.5" />
							Zurücksetzen
						</button>
					</div>

					<div className="flex flex-wrap gap-1.5">
						{PRESETS.map((preset) => (
							<button
								key={preset.id}
								type="button"
								onClick={() => applyPreset(preset)}
								className="rounded-md border border-[#dcd6cf] bg-white px-2.5 py-1 text-xs font-medium text-[#09090b] hover:border-[#297679] hover:text-[#297679] dark:border-border dark:bg-card dark:text-foreground dark:hover:text-[#3cb7ba]"
							>
								{preset.label}
							</button>
						))}
					</div>
				</div>

				<div className="grid gap-3 sm:grid-cols-3">
					<label className="block space-y-1">
						<div className="flex items-center justify-between text-xs">
							<span className="font-medium text-[#09090b] dark:text-foreground">
								Antriebskraft <span className="font-mono">F₁</span>
							</span>
							<span className="font-mono font-semibold text-[#297679] tabular-nums dark:text-[#3cb7ba]">
								{driveForce} N
							</span>
						</div>
						<input
							type="range"
							min={0}
							max={40}
							step={1}
							value={driveForce}
							onChange={(ev) => setDriveForce(Number(ev.target.value))}
							aria-label="Antriebskraft F1 in Newton"
							className="h-1.5 w-full cursor-pointer accent-[#297679]"
						/>
						<div className="flex justify-between font-mono text-[10px] text-[#71717a] dark:text-muted-foreground">
							<span>0 N</span>
							<span>40 N</span>
						</div>
					</label>

					<label className="block space-y-1">
						<div className="flex items-center justify-between text-xs">
							<span className="font-medium text-[#09090b] dark:text-foreground">
								Reibungskraft <span className="font-mono">F_R</span>
							</span>
							<span className="font-mono font-semibold text-[#c96f34] tabular-nums dark:text-[#ed9a62]">
								{frictionForce} N
							</span>
						</div>
						<input
							type="range"
							min={0}
							max={30}
							step={1}
							value={frictionForce}
							onChange={(ev) => setFrictionForce(Number(ev.target.value))}
							aria-label="Reibungskraft FR in Newton"
							className="h-1.5 w-full cursor-pointer accent-[#ed9a62]"
						/>
						<div className="flex justify-between font-mono text-[10px] text-[#71717a] dark:text-muted-foreground">
							<span>0 N</span>
							<span>30 N</span>
						</div>
					</label>

					<label className="block space-y-1">
						<div className="flex items-center justify-between text-xs">
							<span className="font-medium text-[#09090b] dark:text-foreground">
								Masse <span className="font-mono">m</span>
							</span>
							<span className="font-mono font-semibold text-[#09090b] tabular-nums dark:text-foreground">
								{fmt(mass, 1)} kg
							</span>
						</div>
						<input
							type="range"
							min={1}
							max={10}
							step={0.5}
							value={mass}
							onChange={(ev) => setMass(Number(ev.target.value))}
							aria-label="Masse m in Kilogramm"
							className="h-1.5 w-full cursor-pointer accent-[#52b89a]"
						/>
						<div className="flex justify-between font-mono text-[10px] text-[#71717a] dark:text-muted-foreground">
							<span>1 kg</span>
							<span>10 kg</span>
						</div>
					</label>
				</div>
			</div>
		</div>
	);
}

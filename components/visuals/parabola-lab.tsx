"use client";

import { useId, useMemo, useState } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ParabolaLabProps {
	compact?: boolean;
	className?: string;
}

const SVG_W = 480;
const SVG_H = 336;
const PAD_L = 42;
const PAD_R = 22;
const PAD_T = 20;
const PAD_B = 30;
const X_MIN = -6;
const X_MAX = 6;
const Y_MIN = -5;
const Y_MAX = 7;

const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

function toSvgX(x: number): number {
	return PAD_L + ((x - X_MIN) / (X_MAX - X_MIN)) * PLOT_W;
}

function toSvgY(y: number): number {
	return PAD_T + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * PLOT_H;
}

function formatNum(value: number): string {
	const rounded = Math.round(value * 100) / 100;
	if (Object.is(rounded, -0) || rounded === 0) return "0";
	return Number.isInteger(rounded)
		? String(rounded)
		: String(rounded).replace(".", ",");
}

function formatEquation(a: number, d: number, e: number): string {
	if (a === 0) {
		return `f(x) = ${formatNum(e)}`;
	}

	let aPart = "";
	if (a === -1) aPart = "−";
	else if (a !== 1) aPart = `${formatNum(a)} · `;

	let bracketPart = "x²";
	if (d > 0) bracketPart = `(x − ${formatNum(d)})²`;
	else if (d < 0) bracketPart = `(x + ${formatNum(Math.abs(d))})²`;

	let ePart = "";
	if (e > 0) ePart = ` + ${formatNum(e)}`;
	else if (e < 0) ePart = ` − ${formatNum(Math.abs(e))}`;

	return `f(x) = ${aPart}${bracketPart}${ePart}`;
}

function buildCurvePath(fn: (x: number) => number, steps = 160): string {
	const parts: string[] = [];
	for (let i = 0; i <= steps; i++) {
		const x = X_MIN + (i / steps) * (X_MAX - X_MIN);
		const y = fn(x);
		// Clamp far-away coordinates to keep SVG path numerically clean inside clipPath.
		const clampedY = Math.max(Y_MIN - 8, Math.min(Y_MAX + 8, y));
		const px = toSvgX(x).toFixed(2);
		const py = toSvgY(clampedY).toFixed(2);
		parts.push(i === 0 ? `M ${px} ${py}` : `L ${px} ${py}`);
	}
	return parts.join(" ");
}

function describeShape(a: number): { label: string; toneClass: string } {
	if (a === 0) {
		return {
			label: "Waagrechte Gerade (a = 0)",
			toneClass:
				"border-[#e4706e]/40 bg-[#e4706e]/10 text-[#b43c3a] dark:text-[#f29b99]",
		};
	}
	const dir = a > 0 ? "nach oben geöffnet" : "nach unten geöffnet";
	const absA = Math.abs(a);
	const width =
		absA === 1
			? "Normalbreite"
			: absA > 1
				? "gestreckt (schmaler)"
				: "gestaucht (breiter)";
	return {
		label: `${dir} · ${width}`,
		toneClass:
			a > 0
				? "border-[#297679]/30 bg-[#297679]/10 text-[#1f5c5f] dark:text-[#7cd6d8]"
				: "border-[#ed9a62]/40 bg-[#ed9a62]/15 text-[#9c501f] dark:text-[#f5b98e]",
	};
}

const PRESETS = [
	{ id: "normal", label: "Normalparabel", a: 1, d: 0, e: 0 },
	{ id: "right", label: "Nach rechts (d = +3)", a: 1, d: 3, e: -1 },
	{ id: "down", label: "Nach unten geöffnet", a: -0.5, d: -2, e: 3 },
] as const;

export function ParabolaLab({ compact = false, className }: ParabolaLabProps) {
	const [a, setA] = useState<number>(1);
	const [d, setD] = useState<number>(3);
	const [e, setE] = useState<number>(-1);

	const rawId = useId();
	const clipId = `parabola-clip-${rawId.replace(/:/g, "")}`;

	const ghostPath = useMemo(() => buildCurvePath((x) => x * x), []);
	const activePath = useMemo(
		() => buildCurvePath((x) => a * (x - d) * (x - d) + e),
		[a, d, e],
	);

	const equation = useMemo(() => formatEquation(a, d, e), [a, d, e]);
	const shape = useMemo(() => describeShape(a), [a]);

	const originX = toSvgX(0);
	const originY = toSvgY(0);
	const vertexX = toSvgX(d);
	const vertexY = toSvgY(e);

	// Position vertex pill so it stays comfortably inside the plot frame.
	const labelOffsetX = d >= 3 ? -78 : 12;
	const labelOffsetY = e >= 5 ? 22 : -14;

	const xTicks = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];
	const yTicks = [-4, -3, -2, -1, 1, 2, 3, 4, 5, 6];

	const signCallout = useMemo(() => {
		if (d > 0) {
			const dFmt = formatNum(d);
			return {
				formula: `(x − ${dFmt})²`,
				headline: `Scheitelpunkt liegt bei x = +${dFmt} (rechts!)`,
				detail: `Weil x − ${dFmt} genau für x = +${dFmt} gleich Null wird, verschiebt ein Minus in der Klammer die Parabel nach rechts.`,
			};
		}
		if (d < 0) {
			const absFmt = formatNum(Math.abs(d));
			return {
				formula: `(x + ${absFmt})²`,
				headline: `Scheitelpunkt liegt bei x = −${absFmt} (links!)`,
				detail: `Weil (x + ${absFmt}) = (x − (−${absFmt})) für x = −${absFmt} gleich Null wird, verschiebt ein Plus in der Klammer nach links.`,
			};
		}
		return {
			formula: "x²",
			headline: "Scheitelpunkt liegt auf der y-Achse (x = 0)",
			detail:
				"Ohne Klammerverschiebung (d = 0) bleibt die Symmetrieachse genau auf der y-Achse.",
		};
	}, [d]);

	return (
		<div
			className={cn(
				"rounded-xl border border-[#e8e8e8] bg-white text-[#09090b] dark:border-border dark:bg-card dark:text-foreground",
				compact ? "p-3" : "p-4",
				className,
			)}
		>
			{/* Header: live equation + shape badge */}
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-2">
					<span className="rounded-lg border border-[#297679]/25 bg-[#297679]/8 px-2.5 py-1 font-mono text-sm font-semibold text-[#1f5c5f] tabular-nums dark:border-[#3cb7ba]/30 dark:bg-[#3cb7ba]/12 dark:text-[#7cd6d8]">
						{equation}
					</span>
					<span className="rounded-md border border-[#ed9a62]/40 bg-[#ed9a62]/15 px-2 py-0.5 font-mono text-xs font-semibold text-[#9c501f] tabular-nums dark:text-[#f5b98e]">
						S({formatNum(d)} | {formatNum(e)})
					</span>
				</div>
				<span
					className={cn(
						"rounded-full border px-2.5 py-0.5 text-xs font-medium",
						shape.toneClass,
					)}
				>
					{shape.label}
				</span>
			</div>

			{/* Responsive SVG coordinate plane */}
			<div className="overflow-hidden rounded-lg border border-[#e8e8e8] bg-[#fcfbfa] dark:border-border dark:bg-[#171a1d]">
				<svg
					viewBox={`0 0 ${SVG_W} ${SVG_H}`}
					className="block h-auto w-full select-none"
					role="img"
					aria-label={`Koordinatensystem mit Parabel ${equation} und Scheitelpunkt S(${formatNum(d)}|${formatNum(e)})`}
				>
					<defs>
						<clipPath id={clipId}>
							<rect x={PAD_L} y={PAD_T} width={PLOT_W} height={PLOT_H} rx={4} />
						</clipPath>
					</defs>

					{/* Grid lines */}
					{Array.from({ length: X_MAX - X_MIN + 1 }, (_, i) => X_MIN + i).map(
						(gx) => (
							<line
								key={`gx-${gx}`}
								x1={toSvgX(gx)}
								y1={PAD_T}
								x2={toSvgX(gx)}
								y2={SVG_H - PAD_B}
								stroke="currentColor"
								strokeOpacity={gx === 0 ? 0.35 : 0.1}
								strokeWidth={gx === 0 ? 1.4 : 1}
							/>
						),
					)}
					{Array.from({ length: Y_MAX - Y_MIN + 1 }, (_, i) => Y_MIN + i).map(
						(gy) => (
							<line
								key={`gy-${gy}`}
								x1={PAD_L}
								y1={toSvgY(gy)}
								x2={SVG_W - PAD_R}
								y2={toSvgY(gy)}
								stroke="currentColor"
								strokeOpacity={gy === 0 ? 0.35 : 0.1}
								strokeWidth={gy === 0 ? 1.4 : 1}
							/>
						),
					)}

					{/* Axes arrowheads & labels */}
					<path
						d={`M ${SVG_W - PAD_R - 6} ${originY - 3.5} L ${SVG_W - PAD_R + 2} ${originY} L ${SVG_W - PAD_R - 6} ${originY + 3.5}`}
						fill="none"
						stroke="currentColor"
						strokeOpacity={0.55}
						strokeWidth={1.5}
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
					<path
						d={`M ${originX - 3.5} ${PAD_T + 6} L ${originX} ${PAD_T - 2} L ${originX + 3.5} ${PAD_T + 6}`}
						fill="none"
						stroke="currentColor"
						strokeOpacity={0.55}
						strokeWidth={1.5}
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
					<text
						x={SVG_W - PAD_R - 2}
						y={originY - 8}
						textAnchor="end"
						fontSize={11}
						fontWeight={600}
						fill="currentColor"
						fillOpacity={0.65}
					>
						x
					</text>
					<text
						x={originX + 9}
						y={PAD_T + 10}
						textAnchor="start"
						fontSize={11}
						fontWeight={600}
						fill="currentColor"
						fillOpacity={0.65}
					>
						y
					</text>

					{/* Axis tick labels */}
					{xTicks.map((tx) => (
						<text
							key={`xt-${tx}`}
							x={toSvgX(tx)}
							y={originY + 14}
							textAnchor="middle"
							fontSize={9.5}
							fill="currentColor"
							fillOpacity={0.55}
						>
							{tx}
						</text>
					))}
					{yTicks.map((ty) => (
						<text
							key={`yt-${ty}`}
							x={originX - 7}
							y={toSvgY(ty) + 3.5}
							textAnchor="end"
							fontSize={9.5}
							fill="currentColor"
							fillOpacity={0.55}
						>
							{ty}
						</text>
					))}

					{/* Clipped curves & vertex drop-lines */}
					<g clipPath={`url(#${clipId})`}>
						{/* Ghost normal parabola y = x² */}
						<path
							d={ghostPath}
							fill="none"
							stroke="#8c8c96"
							strokeWidth={1.6}
							strokeDasharray="5 4"
							strokeOpacity={0.65}
						/>
						<text
							x={toSvgX(2.45)}
							y={toSvgY(5.6)}
							fontSize={10}
							fill="#7a7a85"
							fontFamily="var(--font-mono)"
						>
							y = x²
						</text>

						{/* Vertex drop-lines to axes */}
						<line
							x1={vertexX}
							y1={vertexY}
							x2={vertexX}
							y2={originY}
							stroke="#ed9a62"
							strokeWidth={1.4}
							strokeDasharray="4 3"
							strokeOpacity={0.9}
						/>
						<line
							x1={vertexX}
							y1={vertexY}
							x2={originX}
							y2={vertexY}
							stroke="#ed9a62"
							strokeWidth={1.4}
							strokeDasharray="4 3"
							strokeOpacity={0.9}
						/>

						{/* Active parabola curve */}
						<path
							d={activePath}
							fill="none"
							stroke="#297679"
							strokeWidth={3}
							strokeLinecap="round"
							strokeLinejoin="round"
						/>

						{/* Glowing vertex dot S(d|e) */}
						<circle cx={vertexX} cy={vertexY} r={11} fill="#ed9a62" fillOpacity={0.22} />
						<circle
							cx={vertexX}
							cy={vertexY}
							r={5.5}
							fill="#ed9a62"
							stroke="#ffffff"
							strokeWidth={2}
						/>

						{/* Axis intercept ticks for d and e */}
						{d !== 0 && (
							<circle cx={vertexX} cy={originY} r={3} fill="#ed9a62" />
						)}
						{e !== 0 && (
							<circle cx={originX} cy={vertexY} r={3} fill="#ed9a62" />
						)}

						{/* Floating vertex pill */}
						<g
							transform={`translate(${Math.max(PAD_L + 4, Math.min(SVG_W - PAD_R - 80, vertexX + labelOffsetX))}, ${Math.max(PAD_T + 14, Math.min(SVG_H - PAD_B - 6, vertexY + labelOffsetY))})`}
						>
							<rect
								x={-4}
								y={-12}
								width={76}
								height={18}
								rx={5}
								fill="#ed9a62"
								fillOpacity={0.95}
							/>
							<text
								x={34}
								y={0}
								textAnchor="middle"
								fontSize={10}
								fontWeight={700}
								fill="#ffffff"
								fontFamily="var(--font-mono)"
							>
								S({formatNum(d)}|{formatNum(e)})
							</text>
						</g>
					</g>
				</svg>
			</div>

			{/* Vorzeichen-Merksatz callout */}
			<div className="mt-3 rounded-lg border border-[#ed9a62]/40 bg-[#ed9a62]/10 px-3 py-2 text-xs leading-relaxed">
				<div className="flex items-start gap-2">
					<Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c96f34] dark:text-[#ed9a62]" />
					<div>
						<span className="font-semibold text-[#09090b] dark:text-foreground">
							Vorzeichen-Merksatz:{" "}
						</span>
						<span className="font-mono font-semibold text-[#9c501f] dark:text-[#f5b98e]">
							{signCallout.formula}
						</span>
						<span className="font-semibold text-[#09090b] dark:text-foreground">
							{" "}
							→ {signCallout.headline}
						</span>
						<p className="mt-0.5 text-[#52525b] dark:text-muted-foreground">
							{signCallout.detail}
						</p>
					</div>
				</div>
			</div>

			{/* Warm stone controls panel */}
			<div className="mt-3 rounded-lg border border-[#e8e8e8] bg-[#f5f1ed] p-3 dark:border-border dark:bg-muted/50">
				<div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
					<div className="flex flex-wrap gap-1.5">
						{PRESETS.map((preset) => {
							const active = a === preset.a && d === preset.d && e === preset.e;
							return (
								<button
									key={preset.id}
									type="button"
									onClick={() => {
										setA(preset.a);
										setD(preset.d);
										setE(preset.e);
									}}
									className={cn(
										"rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
										active
											? "border-[#297679] bg-[#297679] text-white"
											: "border-[#dcd6cf] bg-white text-[#09090b] hover:border-[#297679]/60 dark:border-border dark:bg-card dark:text-foreground",
									)}
								>
									{preset.label}
								</button>
							);
						})}
					</div>
					<button
						type="button"
						onClick={() => {
							setA(1);
							setD(0);
							setE(0);
						}}
						className="inline-flex items-center gap-1 rounded-md border border-[#dcd6cf] bg-white px-2 py-1 text-xs text-[#52525b] hover:text-[#09090b] dark:border-border dark:bg-card dark:text-muted-foreground dark:hover:text-foreground"
						title="Auf Normalparabel zurücksetzen"
					>
						<RotateCcw className="h-3 w-3" />
						Reset
					</button>
				</div>

				<div className="grid gap-3 sm:grid-cols-3">
					<label className="block space-y-1">
						<div className="flex items-center justify-between text-xs">
							<span className="font-medium text-[#09090b] dark:text-foreground">
								Streckfaktor <span className="font-mono">a</span>
							</span>
							<span className="font-mono font-semibold text-[#297679] tabular-nums dark:text-[#3cb7ba]">
								{formatNum(a)}
							</span>
						</div>
						<input
							type="range"
							min={-2}
							max={2}
							step={0.25}
							value={a}
							onChange={(ev) => setA(Number(ev.target.value))}
							aria-label="Streckfaktor a"
							className="h-1.5 w-full cursor-pointer accent-[#297679]"
						/>
						<div className="flex justify-between font-mono text-[10px] text-[#71717a] dark:text-muted-foreground">
							<span>−2</span>
							<span>0</span>
							<span>+2</span>
						</div>
					</label>

					<label className="block space-y-1">
						<div className="flex items-center justify-between text-xs">
							<span className="font-medium text-[#09090b] dark:text-foreground">
								x-Verschiebung <span className="font-mono">d</span>
							</span>
							<span className="font-mono font-semibold text-[#c96f34] tabular-nums dark:text-[#ed9a62]">
								{d > 0 ? `+${formatNum(d)}` : formatNum(d)}
							</span>
						</div>
						<input
							type="range"
							min={-4}
							max={4}
							step={0.5}
							value={d}
							onChange={(ev) => setD(Number(ev.target.value))}
							aria-label="x-Verschiebung d"
							className="h-1.5 w-full cursor-pointer accent-[#ed9a62]"
						/>
						<div className="flex justify-between font-mono text-[10px] text-[#71717a] dark:text-muted-foreground">
							<span>−4 (links)</span>
							<span>0</span>
							<span>+4 (rechts)</span>
						</div>
					</label>

					<label className="block space-y-1">
						<div className="flex items-center justify-between text-xs">
							<span className="font-medium text-[#09090b] dark:text-foreground">
								y-Verschiebung <span className="font-mono">e</span>
							</span>
							<span className="font-mono font-semibold text-[#237a60] tabular-nums dark:text-[#52b89a]">
								{e > 0 ? `+${formatNum(e)}` : formatNum(e)}
							</span>
						</div>
						<input
							type="range"
							min={-4}
							max={4}
							step={0.5}
							value={e}
							onChange={(ev) => setE(Number(ev.target.value))}
							aria-label="y-Verschiebung e"
							className="h-1.5 w-full cursor-pointer accent-[#52b89a]"
						/>
						<div className="flex justify-between font-mono text-[10px] text-[#71717a] dark:text-muted-foreground">
							<span>−4</span>
							<span>0</span>
							<span>+4</span>
						</div>
					</label>
				</div>
			</div>
		</div>
	);
}

"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
	AlertCircle,
	ArrowRight,
	BookOpen,
	GraduationCap,
	KeyRound,
	Loader2,
	ShieldCheck,
	Sparkles,
	UserRound,
} from "lucide-react";
import type { AuthUser, DemoAccountPreview } from "@/src/core";

type LoginTab = "student" | "teacher";

interface LoginScreenProps {
	initialDemoAccounts?: DemoAccountPreview[];
}

interface LoginResponse {
	user?: AuthUser;
	error?: string;
}

interface MeResponse {
	user?: AuthUser | null;
	demoAccounts?: DemoAccountPreview[];
}

function redirectForUser(user: AuthUser): void {
	const target = user.role === "teacher" ? "/lehrer" : "/lernen";
	window.location.assign(target);
}

export function LoginScreen({ initialDemoAccounts }: LoginScreenProps) {
	const [activeTab, setActiveTab] = useState<LoginTab>("student");
	const [username, setUsername] = useState("");
	const [secret, setSecret] = useState("");
	const [submitting, setSubmitting] = useState(false);
	const [activeDemoUsername, setActiveDemoUsername] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [demoAccounts, setDemoAccounts] = useState<DemoAccountPreview[]>(initialDemoAccounts ?? []);

	useEffect(() => {
		if (initialDemoAccounts && initialDemoAccounts.length > 0) return;
		let cancelled = false;
		void (async () => {
			try {
				const res = await fetch("/api/school/auth/me", { cache: "no-store" });
				if (!res.ok) return;
				const data = (await res.json()) as MeResponse;
				if (!cancelled && Array.isArray(data.demoAccounts)) {
					setDemoAccounts(data.demoAccounts);
				}
			} catch {
				// Demo account preview fetch is optional when server-rendered.
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [initialDemoAccounts]);

	const groupedDemos = useMemo(() => {
		const teachers = demoAccounts.filter((acc) => acc.role === "teacher");
		const activeStudents = demoAccounts.filter(
			(acc) => acc.role === "student" && acc.classLabel.toLowerCase().includes("4b"),
		);
		const freshStudents = demoAccounts.filter(
			(acc) => acc.role === "student" && acc.classLabel.toLowerCase().includes("4a"),
		);
		const otherStudents = demoAccounts.filter(
			(acc) =>
				acc.role === "student" &&
				!acc.classLabel.toLowerCase().includes("4b") &&
				!acc.classLabel.toLowerCase().includes("4a"),
		);
		return {
			teachers,
			activeStudents: [...activeStudents, ...otherStudents],
			freshStudents,
		};
	}, [demoAccounts]);

	const performLogin = async (loginUsername: string, loginSecret: string, demoKey?: string) => {
		setError(null);
		setSubmitting(true);
		setActiveDemoUsername(demoKey ?? null);

		try {
			const res = await fetch("/api/school/auth/login", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					username: loginUsername.trim(),
					secret: loginSecret,
				}),
			});
			const data = (await res.json().catch(() => null)) as LoginResponse | null;
			if (!res.ok || !data?.user) {
				setError(data?.error ?? "Anmeldung fehlgeschlagen. Bitte überprüfe deine Zugangsdaten.");
				setSubmitting(false);
				setActiveDemoUsername(null);
				return;
			}
			redirectForUser(data.user);
		} catch {
			setError("Verbindung zum Server fehlgeschlagen. Bitte versuche es erneut.");
			setSubmitting(false);
			setActiveDemoUsername(null);
		}
	};

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault();
		if (submitting) return;
		if (!username.trim() || !secret) {
			setError(
				activeTab === "student"
					? "Bitte gib deinen Benutzernamen und deine 4-stellige PIN ein."
					: "Bitte gib deine E-Mail-Adresse und dein Passwort ein.",
			);
			return;
		}
		void performLogin(username, secret);
	};

	const handleTabChange = (nextTab: LoginTab) => {
		if (submitting) return;
		setActiveTab(nextTab);
		setUsername("");
		setSecret("");
		setError(null);
	};

	return (
		<div className="min-h-dvh w-full bg-[#ffffff] px-4 py-8 text-[#1f2933] sm:px-6 sm:py-12">
			<div className="mx-auto max-w-3xl rounded-3xl bg-[#f5f1ed] p-5 sm:p-8 md:p-10">
				{/* Header */}
				<header className="mb-6 flex flex-col items-center text-center sm:mb-8">
					<div className="mb-3 inline-flex size-12 items-center justify-center rounded-2xl bg-[#3cb7ba]/15 text-[#297679]">
						<BookOpen className="size-6" aria-hidden="true" />
					</div>
					<h1 className="text-2xl font-semibold tracking-tight text-[#1f2933] sm:text-3xl">
						LernWerk
					</h1>
					<p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#52606d]">
						Melde dich mit deinem Schulkonto an, um in deinem persönlichen Lernraum weiterzuarbeiten.
					</p>
				</header>

				{/* Main Login Card */}
				<section
					aria-label="Anmeldeformular"
					className="mx-auto max-w-md rounded-2xl border border-[#e8e8e8] bg-[#ffffff] p-5 shadow-sm sm:p-7"
				>
					{/* 2-Tab Role Toggle */}
					<div
						role="tablist"
						aria-label="Anmelderolle wählen"
						className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl bg-[#f5f1ed] p-1"
					>
						<button
							type="button"
							role="tab"
							aria-selected={activeTab === "student"}
							onClick={() => handleTabChange("student")}
							className={[
								"inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
								activeTab === "student"
									? "bg-[#ffffff] text-[#297679] shadow-xs ring-1 ring-[#3cb7ba]/35"
									: "text-[#52606d] hover:text-[#1f2933]",
							].join(" ")}
						>
							<UserRound className="size-4" aria-hidden="true" />
							<span>Schüler:in</span>
						</button>
						<button
							type="button"
							role="tab"
							aria-selected={activeTab === "teacher"}
							onClick={() => handleTabChange("teacher")}
							className={[
								"inline-flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
								activeTab === "teacher"
									? "bg-[#ffffff] text-[#297679] shadow-xs ring-1 ring-[#3cb7ba]/35"
									: "text-[#52606d] hover:text-[#1f2933]",
							].join(" ")}
						>
							<GraduationCap className="size-4" aria-hidden="true" />
							<span>Lehrkraft</span>
						</button>
					</div>

					<form onSubmit={handleSubmit} className="space-y-4" noValidate>
						<div>
							<label
								htmlFor="lw-login-username"
								className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#52606d]"
							>
								{activeTab === "student" ? "Benutzername" : "E-Mail / Benutzername"}
							</label>
							<input
								id="lw-login-username"
								name="username"
								type={activeTab === "teacher" ? "email" : "text"}
								autoComplete="username"
								autoCapitalize="none"
								autoCorrect="off"
								spellCheck={false}
								disabled={submitting}
								value={username}
								onChange={(e) => setUsername(e.target.value)}
								placeholder={activeTab === "student" ? "z. B. mia oder lena" : "weber@schule.ch"}
								className="w-full rounded-xl border border-[#dcd6cf] bg-[#ffffff] px-3.5 py-2.5 text-sm text-[#1f2933] placeholder:text-[#9aa5b1] transition-colors focus:border-[#3cb7ba] focus:ring-2 focus:ring-[#3cb7ba]/20 disabled:opacity-60"
							/>
						</div>

						<div>
							<label
								htmlFor="lw-login-secret"
								className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#52606d]"
							>
								{activeTab === "student" ? "4-stellige PIN" : "Passwort"}
							</label>
							<div className="relative">
								<input
									id="lw-login-secret"
									name="secret"
									type="password"
									inputMode={activeTab === "student" ? "numeric" : "text"}
									autoComplete="current-password"
									disabled={submitting}
									value={secret}
									onChange={(e) => setSecret(e.target.value)}
									placeholder={activeTab === "student" ? "1234" : "lehrer123"}
									className="w-full rounded-xl border border-[#dcd6cf] bg-[#ffffff] px-3.5 py-2.5 pr-10 text-sm text-[#1f2933] placeholder:text-[#9aa5b1] transition-colors focus:border-[#3cb7ba] focus:ring-2 focus:ring-[#3cb7ba]/20 disabled:opacity-60"
								/>
								<KeyRound
									className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#9aa5b1]"
									aria-hidden="true"
								/>
							</div>
						</div>

						{error ? (
							<div
								role="alert"
								className="flex items-start gap-2 rounded-xl border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-xs leading-relaxed text-[#991b1b]"
							>
								<AlertCircle className="mt-0.5 size-4 shrink-0 text-[#dc2626]" aria-hidden="true" />
								<span>{error}</span>
							</div>
						) : null}

						<button
							type="submit"
							disabled={submitting}
							className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#761aae] px-5 py-2.5 text-sm font-semibold text-[#ffffff] shadow-xs transition-colors hover:bg-[#5e148c] disabled:cursor-not-allowed disabled:opacity-60"
						>
							{submitting && activeDemoUsername === null ? (
								<>
									<Loader2 className="size-4 animate-spin" aria-hidden="true" />
									<span>Wird angemeldet …</span>
								</>
							) : (
								<>
									<span>Anmelden</span>
									<ArrowRight className="size-4" aria-hidden="true" />
								</>
							)}
						</button>
					</form>

					<div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#7b8794]">
						<ShieldCheck className="size-3.5 text-[#3cb7ba]" aria-hidden="true" />
						<span>Sichere Sitzung mit Rollentrennung (Schüler:in / Lehrkraft)</span>
					</div>
				</section>

				{/* Live-Demo Quick Login Section */}
				{demoAccounts.length > 0 ? (
					<section
						aria-label="Live-Demo Direkt anmelden"
						className="mt-7 rounded-2xl border border-[#e8e8e8] bg-[#ffffff]/85 p-5 sm:mt-8 sm:p-6"
					>
						<div className="mb-4 flex items-center justify-between gap-2">
							<div className="flex items-center gap-2">
								<span className="inline-flex size-7 items-center justify-center rounded-lg bg-[#3cb7ba]/15 text-[#297679]">
									<Sparkles className="size-4" aria-hidden="true" />
								</span>
								<div>
									<h2 className="text-sm font-semibold text-[#1f2933]">
										Live-Demo: Direkt anmelden
									</h2>
									<p className="text-xs text-[#616e7c]">
										Ein Klick meldet dich mit einer echten Sitzung an und wechselt direkt in die passende Ansicht.
									</p>
								</div>
							</div>
						</div>

						<div className="space-y-5">
							{/* Group 1: Lehrkräfte */}
							{groupedDemos.teachers.length > 0 ? (
								<div>
									<h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#297679]">
										Lehrkräfte
									</h3>
									<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
										{groupedDemos.teachers.map((account) => {
											const isLoading = activeDemoUsername === account.username;
											return (
												<button
													key={account.username}
													type="button"
													disabled={submitting}
													onClick={() =>
														void performLogin(account.username, account.demoSecret, account.username)
													}
													className="group flex items-start justify-between gap-3 rounded-xl border border-[#e8e8e8] bg-[#ffffff] p-3.5 text-left transition-all hover:border-[#3cb7ba] hover:bg-[#f8fcfc] disabled:cursor-not-allowed disabled:opacity-60"
												>
													<div className="min-w-0">
														<div className="flex items-center gap-2">
															<span className="truncate text-sm font-semibold text-[#1f2933]">
																{account.displayName}
															</span>
															<span className="shrink-0 rounded-full bg-[#3cb7ba]/15 px-2 py-0.5 text-[10px] font-semibold text-[#297679]">
																{account.classLabel}
															</span>
														</div>
														<p className="mt-1 text-xs text-[#616e7c]">{account.hint}</p>
														<p className="mt-1.5 font-mono text-[11px] text-[#7b8794]">
															{account.username}
														</p>
													</div>
													<span className="mt-0.5 shrink-0 text-[#9aa5b1] transition-colors group-hover:text-[#761aae]">
														{isLoading ? (
															<Loader2 className="size-4 animate-spin text-[#761aae]" aria-hidden="true" />
														) : (
															<ArrowRight className="size-4" aria-hidden="true" />
														)}
													</span>
												</button>
											);
										})}
									</div>
								</div>
							) : null}

							{/* Group 2: Klasse 4b (Schweizer 4. Klasse — Demo mit Fortschritt & Graph) */}
							{groupedDemos.activeStudents.length > 0 ? (
								<div>
									<h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#297679]">
										Klasse 4b — 4. Klasse (Demo mit Fortschritt &amp; Wissensgraph)
									</h3>
									<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
										{groupedDemos.activeStudents.map((account) => {
											const isLoading = activeDemoUsername === account.username;
											return (
												<button
													key={account.username}
													type="button"
													disabled={submitting}
													onClick={() =>
														void performLogin(account.username, account.demoSecret, account.username)
													}
													className="group flex flex-col justify-between rounded-xl border border-[#e8e8e8] bg-[#ffffff] p-3.5 text-left transition-all hover:border-[#3cb7ba] hover:bg-[#f8fcfc] disabled:cursor-not-allowed disabled:opacity-60"
												>
													<div>
														<div className="flex items-center justify-between gap-2">
															<span className="truncate text-sm font-semibold text-[#1f2933]">
																{account.displayName}
															</span>
															{isLoading ? (
																<Loader2 className="size-3.5 shrink-0 animate-spin text-[#761aae]" aria-hidden="true" />
															) : (
																<ArrowRight
																	className="size-3.5 shrink-0 text-[#9aa5b1] transition-colors group-hover:text-[#761aae]"
																	aria-hidden="true"
																/>
															)}
														</div>
														<p className="mt-1 text-xs leading-snug text-[#616e7c]">
															{account.hint}
														</p>
													</div>
													<p className="mt-2.5 font-mono text-[11px] text-[#7b8794]">
														{account.username} · PIN {account.demoSecret}
													</p>
												</button>
											);
										})}
									</div>
								</div>
							) : null}

							{/* Group 3: Klasse 4a (Schweizer 4. Klasse — Leerer Neustart) */}
							{groupedDemos.freshStudents.length > 0 ? (
								<div>
									<h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#297679]">
										Klasse 4a — 4. Klasse (Leerer Neustart, 0 %)
									</h3>
									<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
										{groupedDemos.freshStudents.map((account) => {
											const isLoading = activeDemoUsername === account.username;
											return (
												<button
													key={account.username}
													type="button"
													disabled={submitting}
													onClick={() =>
														void performLogin(account.username, account.demoSecret, account.username)
													}
													className="group flex items-start justify-between gap-3 rounded-xl border border-[#e8e8e8] bg-[#ffffff] p-3.5 text-left transition-all hover:border-[#3cb7ba] hover:bg-[#f8fcfc] disabled:cursor-not-allowed disabled:opacity-60"
												>
													<div className="min-w-0">
														<span className="block truncate text-sm font-semibold text-[#1f2933]">
															{account.displayName}
														</span>
														<p className="mt-1 text-xs text-[#616e7c]">{account.hint}</p>
														<p className="mt-1.5 font-mono text-[11px] text-[#7b8794]">
															{account.username} · PIN {account.demoSecret}
														</p>
													</div>
													<span className="mt-0.5 shrink-0 text-[#9aa5b1] transition-colors group-hover:text-[#761aae]">
														{isLoading ? (
															<Loader2 className="size-4 animate-spin text-[#761aae]" aria-hidden="true" />
														) : (
															<ArrowRight className="size-4" aria-hidden="true" />
														)}
													</span>
												</button>
											);
										})}
									</div>
								</div>
							) : null}
						</div>
					</section>
				) : null}
			</div>
		</div>
	);
}

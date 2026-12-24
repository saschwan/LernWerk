import type { Metadata } from "next";
import { connection } from "next/server";
import "katex/dist/katex.min.css";
import "./globals.css";
import { AppShell, SidebarProvider } from "@/components/sidebar";
import { ActivityProvider } from "@/components/activity-dock";
import { ServerEventsProvider } from "@/components/server-events";
import { AppearanceProvider } from "@/components/settings/appearance";
import UpdateBanner from "@/components/update-banner";
import { PluginsProvider } from "@/components/plugins";
import { I18nProvider } from "@/components/i18n";
import { SchoolProvider } from "@/components/school-context";
import { readThemeBoot } from "@/src/server";

// Chrome = monospace stack (--font-jetbrains), teaching prose = sans stack (--font-sans3),
// titles = bundled CMU Serif (lh-cmu @font-face in globals.css — 100% offline & DSGVO-safe, no Google Fonts CDN).

export const metadata: Metadata = {
	title: "LernWerk — Adaptive Schul- & Lernplattform",
	description: "Adaptive KI-Lernplattform für Schulen mit Lehrplan-Steuerung, Fortschrittsmonitoring, Frühwarnsystem und Wissensgraph.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
	// The theme is server-rendered — its class AND its color variables —
	// so no first frame ever shows the wrong theme. connection(): the
	// record and the theme files are per-machine disk state — without it a
	// prerendered route (settings) would bake the BUILD machine's record.
	await connection();
	const { appearance, theme, vars } = readThemeBoot();
	return (
		<html
			lang="de"
			className={theme.mode}
			style={vars as React.CSSProperties}
			suppressHydrationWarning
		>
			<body className="min-h-dvh antialiased">
			{/* The notification channel rides OUTSIDE everything: sidebar, dock,
				 and pages all subscribe as the polls retire (push S3, 2026-10-02). */}
			<ServerEventsProvider>
				<I18nProvider initialLocale="de">
					<SchoolProvider>
						<PluginsProvider>
							<AppearanceProvider initialAppearance={appearance} initialTheme={theme}>
								<SidebarProvider>
									<ActivityProvider>
										<AppShell>{children}</AppShell>
									</ActivityProvider>
								</SidebarProvider>
							</AppearanceProvider>
						</PluginsProvider>
					</SchoolProvider>
				</I18nProvider>
			</ServerEventsProvider>
			{/* Auto-update banner (Wave C): fixed card, Electron-only pushes. */}
			<UpdateBanner />
		</body>
		</html>
	);
}

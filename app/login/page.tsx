import type { Metadata } from "next";
import { LoginScreen } from "@/components/auth/login-screen";
import { ensureDemoGeminiSettings, listDemoAccountPreviews } from "@/src/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
	title: "Anmelden — LernWerk",
	description: "Anmeldung für Schülerinnen, Schüler und Lehrkräfte bei LernWerk.",
};

export default function LoginPage() {
	ensureDemoGeminiSettings();
	const demoAccounts = listDemoAccountPreviews();
	return <LoginScreen initialDemoAccounts={demoAccounts} />;
}

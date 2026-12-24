import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { StudentDashboard } from "@/components/student/student-dashboard";
import { AUTH_COOKIE_NAME } from "@/src/core";
import { ensureDemoGeminiSettings, ensureSchoolState, getAuthUserFromCookieValue } from "@/src/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
	title: "Mein Lernplan — LernWerk",
	description: "Dein persönlicher Lernplan mit klaren Lernschritten und direktem Start.",
};

export default async function LernenPage() {
	ensureDemoGeminiSettings();
	ensureSchoolState();
	const cookieStore = await cookies();
	const user = await getAuthUserFromCookieValue(cookieStore.get(AUTH_COOKIE_NAME)?.value);
	if (!user) redirect("/login");
	return <StudentDashboard />;
}

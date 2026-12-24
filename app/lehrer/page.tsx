import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { TeacherDashboard } from "@/components/teacher/teacher-dashboard";
import { AUTH_COOKIE_NAME } from "@/src/core";
import { ensureDemoGeminiSettings, ensureSchoolState, getAuthUserFromCookieValue } from "@/src/server";

export const dynamic = "force-dynamic";

export default async function LehrerPage() {
	ensureDemoGeminiSettings();
	ensureSchoolState();
	const cookieStore = await cookies();
	const user = await getAuthUserFromCookieValue(cookieStore.get(AUTH_COOKIE_NAME)?.value);
	if (!user) redirect("/login");
	if (user.role !== "teacher") redirect("/lernen");
	return <TeacherDashboard />;
}

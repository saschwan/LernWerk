import { getSchoolDashboardData, resetDemoClassroom } from "@/src/server";

export const dynamic = "force-dynamic";

export async function POST() {
	resetDemoClassroom();
	return Response.json(getSchoolDashboardData());
}

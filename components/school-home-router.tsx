"use client";

import { useSchool } from "@/components/school-context";
import { StudentDashboard } from "@/components/student/student-dashboard";
import { TeacherDashboard } from "@/components/teacher/teacher-dashboard";
import type { SchoolRole } from "@/src/core";

export function SchoolHomeRouter({ initialRole }: { initialRole: SchoolRole }) {
	const { state, role } = useSchool();
	const effectiveRole = state ? role : initialRole;
	return effectiveRole === "student" ? <StudentDashboard /> : <TeacherDashboard />;
}

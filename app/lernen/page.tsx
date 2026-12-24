import type { Metadata } from "next";
import { StudentDashboard } from "@/components/student/student-dashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
	title: "Mein Lernplan — LernWerk",
	description: "Dein persönlicher Lernplan mit klaren Lernschritten und direktem Start.",
};

export default function LernenPage() {
	return <StudentDashboard />;
}

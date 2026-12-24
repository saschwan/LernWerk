import { SchoolHomeRouter } from "@/components/school-home-router";
import { ensureSchoolState } from "@/src/server";

export const dynamic = "force-dynamic";

export default function HomePage() {
	const school = ensureSchoolState();
	return <SchoolHomeRouter initialRole={school.activeRole} />;
}

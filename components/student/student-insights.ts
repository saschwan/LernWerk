import {
	effectiveTopicReleaseStatus,
	isTopicAssignedToStudent,
	type ClassOverview,
	type CurriculumTopic,
	type SchoolState,
	type SchoolStudent,
	type StudentTopicProgressStatus,
} from "@/src/core";

export interface StudentMilestone {
	id: string;
	title: string;
	description: string;
	earned: boolean;
	icon: "sparkles" | "flame" | "award" | "compass";
}

export interface StudentInsights {
	strongestSubject: { id: string; name: string; hue: number; percent: number } | null;
	recommendedMicroGoal: string;
	earnedMilestonesCount: number;
	milestones: StudentMilestone[];
}

interface ResolvedTopicEntry {
	topic: CurriculumTopic;
	status: StudentTopicProgressStatus;
	percentComplete: number;
	activeMinutes: number;
	isCompleted: boolean;
	isStarted: boolean;
}

export function computeStudentInsights(
	student: SchoolStudent,
	state: SchoolState,
	overview: ClassOverview | null,
): StudentInsights {
	const allClassTopics = (
		student.classId
			? state.topics.filter((topic) => topic.classId === student.classId)
			: state.topics
	)
		.slice()
		.sort((a, b) => a.order - b.order);
	const assignedTopics = allClassTopics.filter((topic) =>
		isTopicAssignedToStudent(student, topic.id),
	);
	const classTopics = assignedTopics.length > 0 ? assignedTopics : allClassTopics;

	const matrixRow = overview?.matrix[student.id];
	const linkedTopicIds = new Set<string>();
	const linkedSubjectIds = new Set<string>();
	for (const link of Object.values(state.sessionLinks)) {
		if (link.studentId !== student.id) continue;
		linkedTopicIds.add(link.topicId);
		if (link.subjectId) linkedSubjectIds.add(link.subjectId);
	}

	const entries: ResolvedTopicEntry[] = classTopics.map((topic) => {
		const cell = matrixRow?.[topic.id];
		const hasLink = linkedTopicIds.has(topic.id);
		const status: StudentTopicProgressStatus =
			cell?.status ??
			(hasLink ? "in_progress" : effectiveTopicReleaseStatus(student, topic));
		const percentComplete = cell?.percentComplete ?? 0;
		const activeMinutes = cell?.activeMinutes ?? 0;
		const isCompleted = status === "completed" || percentComplete >= 100;
		const isStarted =
			isCompleted ||
			status === "in_progress" ||
			status === "struggling" ||
			percentComplete > 0 ||
			activeMinutes > 0 ||
			Boolean(cell?.chatId) ||
			hasLink;

		return {
			topic,
			status,
			percentComplete,
			activeMinutes,
			isCompleted,
			isStarted,
		};
	});

	const startedEntries = entries.filter((entry) => entry.isStarted);
	const completedEntries = entries.filter((entry) => entry.isCompleted);

	const activeSubjectIds = new Set<string>();
	for (const entry of startedEntries) {
		if (entry.topic.subjectId) {
			activeSubjectIds.add(entry.topic.subjectId);
		}
	}
	if (entries.length === 0) {
		for (const subjectId of linkedSubjectIds) {
			activeSubjectIds.add(subjectId);
		}
	}

	const startedCount =
		entries.length > 0 ? startedEntries.length : linkedTopicIds.size;
	const completedCount = completedEntries.length;

	const milestones: StudentMilestone[] = [
		{
			id: "first-step",
			title: "Erster Schritt",
			description: "Mindestens ein Thema gestartet und losgelegt.",
			earned: startedCount >= 1,
			icon: "sparkles",
		},
		{
			id: "streak-3",
			title: "Dranbleiber",
			description: "Mindestens 3 Tage in Folge drangeblieben.",
			earned: student.streakDays >= 3,
			icon: "flame",
		},
		{
			id: "topic-master",
			title: "Themen-Meister:in",
			description: "Mindestens ein Thema vollständig abgeschlossen.",
			earned: completedCount >= 1,
			icon: "award",
		},
		{
			id: "knowledge-explorer",
			title: "Wissens-Entdecker:in",
			description: "In mindestens 2 verschiedenen Fächern aktiv gelernt.",
			earned: activeSubjectIds.size >= 2,
			icon: "compass",
		},
	];

	const earnedMilestonesCount = milestones.filter((m) => m.earned).length;

	// Determine strongest subject (highest average progress > 0 across unlocked topics).
	interface SubjectCandidate {
		id: string;
		name: string;
		hue: number;
		percent: number;
		completedCount: number;
		startedCount: number;
		orderIndex: number;
	}

	const subjectCandidates: SubjectCandidate[] = [];
	for (let i = 0; i < state.subjects.length; i++) {
		const subject = state.subjects[i]!;
		const subjectEntries = entries.filter(
			(entry) => entry.topic.subjectId === subject.id && entry.status !== "locked",
		);
		if (subjectEntries.length === 0) continue;

		const totalPercent = subjectEntries.reduce(
			(sum, entry) => sum + entry.percentComplete,
			0,
		);
		const avgPercent = Math.round(totalPercent / subjectEntries.length);
		if (avgPercent <= 0) continue;

		subjectCandidates.push({
			id: subject.id,
			name: subject.name,
			hue: subject.hue,
			percent: avgPercent,
			completedCount: subjectEntries.filter((e) => e.isCompleted).length,
			startedCount: subjectEntries.filter((e) => e.isStarted).length,
			orderIndex: i,
		});
	}

	subjectCandidates.sort((a, b) => {
		if (b.percent !== a.percent) return b.percent - a.percent;
		if (b.completedCount !== a.completedCount) {
			return b.completedCount - a.completedCount;
		}
		if (b.startedCount !== a.startedCount) {
			return b.startedCount - a.startedCount;
		}
		return a.orderIndex - b.orderIndex;
	});

	const bestSubject = subjectCandidates[0] ?? null;
	const strongestSubject = bestSubject
		? {
				id: bestSubject.id,
				name: bestSubject.name,
				hue: bestSubject.hue,
				percent: bestSubject.percent,
			}
		: null;

	// Craft encouraging, non-punitive German micro-goal.
	const studentSummary =
		overview?.students.find((s) => s.studentId === student.id) ?? null;
	const activeMinutes =
		studentSummary?.activeMinutes ??
		entries.reduce((sum, entry) => sum + entry.activeMinutes, 0);
	const weeklyGoalMinutes = Math.max(1, student.weeklyGoalMinutes || 90);
	const remainingMinutes = weeklyGoalMinutes - activeMinutes;

	const unfinishedActive = entries
		.filter((entry) => entry.isStarted && !entry.isCompleted)
		.sort((a, b) => {
			if (b.percentComplete !== a.percentComplete) {
				return b.percentComplete - a.percentComplete;
			}
			return a.topic.order - b.topic.order;
		});
	const closestActive = unfinishedActive[0] ?? null;

	const nextStartEntry =
		entries.find((entry) => !entry.isStarted && entry.status === "recommended") ??
		entries.find((entry) => !entry.isStarted && entry.status === "available") ??
		null;

	let recommendedMicroGoal: string;
	if (startedCount === 0) {
		recommendedMicroGoal = nextStartEntry
			? `Starte deinen ersten Lernschritt mit „${nextStartEntry.topic.title}“.`
			: "Wähle ein Thema aus und starte entspannt in deine erste Einheit.";
	} else if (closestActive && closestActive.percentComplete >= 60) {
		recommendedMicroGoal = `Nächster Meilenstein: ${closestActive.topic.title} abschließen`;
	} else if (remainingMinutes > 0 && remainingMinutes <= 30) {
		recommendedMicroGoal = `Noch ${remainingMinutes} Min. bis zu deinem Wochenziel!`;
	} else if (closestActive) {
		recommendedMicroGoal = `Nächster Meilenstein: ${closestActive.topic.title} Schritt für Schritt weiterführen`;
	} else if (remainingMinutes > 0) {
		recommendedMicroGoal = nextStartEntry
			? `Noch ${remainingMinutes} Min. bis zu deinem Wochenziel — z. B. mit „${nextStartEntry.topic.title}“.`
			: `Noch ${remainingMinutes} Min. bis zu deinem Wochenziel!`;
	} else if (nextStartEntry) {
		recommendedMicroGoal = `Wochenziel erreicht! Entdecke als Nächstes „${nextStartEntry.topic.title}“.`;
	} else {
		recommendedMicroGoal =
			"Wochenziel erreicht — schau in deinen Wissensgraph oder vertiefe ein Lieblingsthema.";
	}

	return {
		strongestSubject,
		recommendedMicroGoal,
		earnedMilestonesCount,
		milestones,
	};
}

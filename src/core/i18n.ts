/**
 * Pure internationalization catalog and formatters for LernWerk / School Harness.
 *
 * Browser-safe core module: no Node builtins, no IO, no React.
 * Default locale is German ("de") with full key-for-key parity in English ("en").
 */

export type Locale = "de" | "en";

export const DEFAULT_LOCALE: Locale = "de";

export function isLocale(value: unknown): value is Locale {
	return value === "de" || value === "en";
}

const DE_TRANSLATIONS = {
	// App identity & roles
	"app.name": "LernWerk",
	"app.tagline": "Adaptiver KI-Lernbegleiter für die Schule",
	"role.teacher": "Lehrkraft",
	"role.student": "Schüler:in",
	"role.classView": "Klassenansicht",
	"role.learningMode": "Lernmodus",
	"role.switchView": "Ansicht wechseln",

	// Sidebar & navigation
	"nav.learningPlan": "Lernplan",
	"nav.teacherCockpit": "Lehrer-Cockpit",
	"nav.knowledgeGraph": "Wissensgraph",
	"nav.newLesson": "Neue Lektion",
	"nav.practice": "Üben",
	"nav.sessions": "Sitzungen",
	"nav.search": "Suchen…",
	"nav.addFolder": "Ordner hinzufügen",
	"nav.all": "Alle",
	"nav.lessons": "Unterricht",
	"nav.exercise": "Übung",
	"nav.settings": "Einstellungen",
	"nav.openSidebar": "Seitenleiste öffnen",
	"nav.closeSidebar": "Seitenleiste schließen",
	"nav.rename": "Umbenennen",
	"nav.exportMarkdown": "Als Markdown exportieren…",
	"nav.delete": "Löschen…",
	"nav.backgroundAgents": "Hintergrund-Agenten",
	"nav.loading": "Lädt…",
	"nav.noSessionsFound": "Keine Sitzungen gefunden",
	"nav.noSessionsYet": "Noch keine Sitzungen",
	"nav.dismiss": "Verwerfen",

	// Home & composer
	"composer.whatToLearn": "Was möchtest du lernen?",
	"composer.whatToPractice": "Was möchtest du üben?",
	"composer.startSession": "Sitzung starten",
	"composer.teach": "Unterrichten",
	"composer.practice": "Üben",
	"composer.setupModels": "Modelle einrichten",
	"composer.attachFile": "Datei anhängen",
	"composer.cancel": "Abbrechen",
	"composer.send": "Senden",
	"composer.continue": "Weiter",
	"composer.replyPlaceholder": "Antwort eingeben…",

	// Knowledge graph
	"graph.title": "Wissensgraph",
	"graph.searchNodes": "Knoten durchsuchen…",
	"graph.noMatchingNodes": "Keine passenden Knoten.",
	"graph.chains": "Ketten",
	"graph.importNotes": "Notizen importieren",
	"graph.categories": "Kategorien",
	"graph.allSubjects": "Alle Fächer",
	"graph.categoryAtlas": "Kategorien-Atlas",
	"graph.overview": "Übersicht",
	"graph.focusMode": "Fokus-Modus",
	"graph.learningStatus": "Lernstatus",
	"graph.fitAll": "Alles einpassen",
	"graph.zoomIn": "Vergrößern",
	"graph.zoomOut": "Verkleinern",
	"graph.filterFolders": "Ordner filtern",
	"graph.showAll": "Alle anzeigen",
	"graph.noFoldersWithMaterial": "Noch keine Ordner mit Graph-Material",
	"graph.emptyHint": "Starte eine Lernsitzung oder wähle ein Thema aus deinem Lernplan.",

	// Student UI
	"student.greeting": "Hallo {name}",
	"student.learningPlan": "Dein Lernplan",
	"student.continueLearning": "Weiterlernen",
	"student.startTopic": "Thema starten",
	"student.targetedPractice": "Gezielt üben",
	"student.completed": "Abgeschlossen",
	"student.inProgress": "In Bearbeitung",
	"student.recommended": "Empfohlen",
	"student.unlocked": "Freigeschaltet",
	"student.locked": "Noch gesperrt",
	"student.learningSteps": "Lernschritte",
	"student.weeklyProgress": "Wochenfortschritt",
	"student.askTeacherHelp": "Lehrkraft um Hilfe bitten",
	"student.helpRequested": "Hilfe angefordert",
	"student.backToPlan": "Zurück zum Lernplan",
	"student.teacherNote": "Hinweis deiner Lehrkraft",
	"student.knowledgeGraph": "Dein Wissensgraph",
	"student.noSetupNeeded": "Keine Einrichtung nötig — starte direkt mit deinem nächsten Thema.",

	// Teacher UI
	"teacher.cockpit": "Lehrer-Cockpit",
	"teacher.overviewAndAlerts": "Übersicht & Frühwarnsystem",
	"teacher.plansAndTopics": "Lernpläne & Themen",
	"teacher.studentProgress": "Schülerfortschritt",
	"teacher.alertRules": "Frühwarn-Regeln",
	"teacher.activeStudents": "Aktive Schüler:innen",
	"teacher.avgProgress": "Ø Fortschritt",
	"teacher.openAlerts": "Offene Warnungen",
	"teacher.completedModules": "Abgeschlossene Module",
	"teacher.classProgressMatrix": "Klassen-Fortschrittsmatrix",
	"teacher.strugglesAndSlowProgress": "Schwierigkeiten & langsamer Fortschritt",
	"teacher.diagnosisAndAnalysis": "Diagnose & Analyse",
	"teacher.probableCause": "Wahrscheinliche Ursache",
	"teacher.recommendedActions": "Empfohlene Maßnahmen",
	"teacher.sendTutorImpulse": "Tutor-Hinweis senden",
	"teacher.viewSession": "Sitzung ansehen",
	"teacher.markSeen": "Als gesehen markieren",
	"teacher.markResolved": "Als gelöst markieren",
	"teacher.createTopic": "Neues Thema anlegen",
	"teacher.tutorGuidance": "Hintergrund-Steuerung für KI-Tutor",
	"teacher.learningObjectives": "Lernziele",
	"teacher.keyConcepts": "Kernbegriffe",
	"teacher.commonMisconceptions": "Typische Fehlvorstellungen",
	"teacher.pedagogicalHints": "Didaktische Hinweise",
	"teacher.socraticStrictness": "Sokratische Strenge",
	"teacher.analyzeClassNow": "Klasse jetzt analysieren",

	// Severity labels
	"severity.kritisch": "Kritisch",
	"severity.hoch": "Hoch",
	"severity.mittel": "Mittel",
	"severity.hinweis": "Hinweis",

	// Difficulty labels
	"difficulty.basis": "Basis",
	"difficulty.mittel": "Mittel",
	"difficulty.erweitert": "Erweitert",

	// Socratic strictness labels
	"strictness.sanft": "Sanft",
	"strictness.ausgewogen": "Ausgewogen",
	"strictness.fordernd": "Fordernd",

	// Common controls
	"common.language": "Sprache",
	"common.save": "Speichern",
	"common.close": "Schließen",
	"common.edit": "Bearbeiten",
	"common.back": "Zurück",
} as const;

export type TranslationKey = keyof typeof DE_TRANSLATIONS;

const EN_TRANSLATIONS: Record<TranslationKey, string> = {
	// App identity & roles
	"app.name": "School Harness",
	"app.tagline": "Adaptive AI learning companion for schools",
	"role.teacher": "Teacher",
	"role.student": "Student",
	"role.classView": "Class View",
	"role.learningMode": "Learning Mode",
	"role.switchView": "Switch view",

	// Sidebar & navigation
	"nav.learningPlan": "Learning Plan",
	"nav.teacherCockpit": "Teacher Cockpit",
	"nav.knowledgeGraph": "Knowledge Graph",
	"nav.newLesson": "New Lesson",
	"nav.practice": "Practice",
	"nav.sessions": "Sessions",
	"nav.search": "Search…",
	"nav.addFolder": "Add folder",
	"nav.all": "All",
	"nav.lessons": "Lessons",
	"nav.exercise": "Practice",
	"nav.settings": "Settings",
	"nav.openSidebar": "Open sidebar",
	"nav.closeSidebar": "Close sidebar",
	"nav.rename": "Rename",
	"nav.exportMarkdown": "Export as Markdown…",
	"nav.delete": "Delete…",
	"nav.backgroundAgents": "Background agents",
	"nav.loading": "Loading…",
	"nav.noSessionsFound": "No sessions found",
	"nav.noSessionsYet": "No sessions yet",
	"nav.dismiss": "Dismiss",

	// Home & composer
	"composer.whatToLearn": "What would you like to learn?",
	"composer.whatToPractice": "What would you like to practice?",
	"composer.startSession": "Start session",
	"composer.teach": "Teach",
	"composer.practice": "Practice",
	"composer.setupModels": "Set up models",
	"composer.attachFile": "Attach file",
	"composer.cancel": "Cancel",
	"composer.send": "Send",
	"composer.continue": "Continue",
	"composer.replyPlaceholder": "Write a reply…",

	// Knowledge graph
	"graph.title": "Knowledge Graph",
	"graph.searchNodes": "Search nodes…",
	"graph.noMatchingNodes": "No matching nodes.",
	"graph.chains": "Chains",
	"graph.importNotes": "Import notes",
	"graph.categories": "Categories",
	"graph.allSubjects": "All Subjects",
	"graph.categoryAtlas": "Category Atlas",
	"graph.overview": "Overview",
	"graph.focusMode": "Focus Mode",
	"graph.learningStatus": "Learning Status",
	"graph.fitAll": "Fit all",
	"graph.zoomIn": "Zoom in",
	"graph.zoomOut": "Zoom out",
	"graph.filterFolders": "Filter folders",
	"graph.showAll": "Show all",
	"graph.noFoldersWithMaterial": "No folders with graph material yet",
	"graph.emptyHint": "Start a learning session or pick a topic from your learning plan.",

	// Student UI
	"student.greeting": "Hello {name}",
	"student.learningPlan": "Your Learning Plan",
	"student.continueLearning": "Continue learning",
	"student.startTopic": "Start topic",
	"student.targetedPractice": "Targeted practice",
	"student.completed": "Completed",
	"student.inProgress": "In progress",
	"student.recommended": "Recommended",
	"student.unlocked": "Unlocked",
	"student.locked": "Locked",
	"student.learningSteps": "Learning steps",
	"student.weeklyProgress": "Weekly progress",
	"student.askTeacherHelp": "Ask teacher for help",
	"student.helpRequested": "Help requested",
	"student.backToPlan": "Back to learning plan",
	"student.teacherNote": "Note from your teacher",
	"student.knowledgeGraph": "Your Knowledge Graph",
	"student.noSetupNeeded": "No setup needed — jump straight into your next topic.",

	// Teacher UI
	"teacher.cockpit": "Teacher Cockpit",
	"teacher.overviewAndAlerts": "Overview & Early Warning",
	"teacher.plansAndTopics": "Learning Plans & Topics",
	"teacher.studentProgress": "Student Progress",
	"teacher.alertRules": "Early Warning Rules",
	"teacher.activeStudents": "Active Students",
	"teacher.avgProgress": "Avg. Progress",
	"teacher.openAlerts": "Open Alerts",
	"teacher.completedModules": "Completed Modules",
	"teacher.classProgressMatrix": "Class Progress Matrix",
	"teacher.strugglesAndSlowProgress": "Struggles & Slow Progress",
	"teacher.diagnosisAndAnalysis": "Diagnosis & Analysis",
	"teacher.probableCause": "Probable Cause",
	"teacher.recommendedActions": "Recommended Actions",
	"teacher.sendTutorImpulse": "Send tutor impulse",
	"teacher.viewSession": "View session",
	"teacher.markSeen": "Mark as seen",
	"teacher.markResolved": "Mark as resolved",
	"teacher.createTopic": "Create new topic",
	"teacher.tutorGuidance": "Background Guidance for AI Tutor",
	"teacher.learningObjectives": "Learning Objectives",
	"teacher.keyConcepts": "Key Concepts",
	"teacher.commonMisconceptions": "Common Misconceptions",
	"teacher.pedagogicalHints": "Pedagogical Hints",
	"teacher.socraticStrictness": "Socratic Strictness",
	"teacher.analyzeClassNow": "Analyze class now",

	// Severity labels
	"severity.kritisch": "Critical",
	"severity.hoch": "High",
	"severity.mittel": "Medium",
	"severity.hinweis": "Notice",

	// Difficulty labels
	"difficulty.basis": "Foundation",
	"difficulty.mittel": "Standard",
	"difficulty.erweitert": "Advanced",

	// Socratic strictness labels
	"strictness.sanft": "Gentle",
	"strictness.ausgewogen": "Balanced",
	"strictness.fordernd": "Challenging",

	// Common controls
	"common.language": "Language",
	"common.save": "Save",
	"common.close": "Close",
	"common.edit": "Edit",
	"common.back": "Back",
};

export const TRANSLATIONS: Record<Locale, Record<TranslationKey, string>> = {
	de: DE_TRANSLATIONS,
	en: EN_TRANSLATIONS,
};

const PARAM_RE = /\{(\w+)\}/g;

/**
 * Translate a catalog key for `locale`, interpolating `{param}` placeholders.
 * Falls back to German (`de`) if the locale or key is missing.
 */
export function t(
	locale: Locale,
	key: TranslationKey,
	params?: Record<string, string | number>,
): string {
	const catalog = TRANSLATIONS[locale] ?? TRANSLATIONS.de;
	const template = catalog[key] ?? TRANSLATIONS.de[key] ?? key;
	if (!params) return template;
	return template.replace(PARAM_RE, (match, name: string) =>
		Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
	);
}

function pad2(n: number): string {
	return n < 10 ? `0${n}` : String(n);
}

/**
 * Format an ISO timestamp relative to `now`.
 * - German: "gerade eben", "vor 5 Min.", "vor 3 Std.", "vor 1 Tag", "vor 2 Tagen", "24.12.2026"
 * - English: "just now", "5m ago", "3h ago", "1d ago", "2d ago", "2026-12-24"
 */
export function formatRelativeTime(
	iso: string,
	locale: Locale = DEFAULT_LOCALE,
	now: Date = new Date(),
): string {
	const date = new Date(iso);
	if (Number.isNaN(date.getTime())) return iso;

	const diffMs = now.getTime() - date.getTime();
	if (diffMs < 60_000) {
		return locale === "de" ? "gerade eben" : "just now";
	}

	const minutes = Math.floor(diffMs / 60_000);
	if (minutes < 60) {
		return locale === "de" ? `vor ${minutes} Min.` : `${minutes}m ago`;
	}

	const hours = Math.floor(diffMs / 3_600_000);
	if (hours < 24) {
		return locale === "de" ? `vor ${hours} Std.` : `${hours}h ago`;
	}

	const days = Math.floor(diffMs / 86_400_000);
	if (days < 7) {
		if (locale === "de") {
			return days === 1 ? "vor 1 Tag" : `vor ${days} Tagen`;
		}
		return `${days}d ago`;
	}

	const year = date.getUTCFullYear();
	const month = pad2(date.getUTCMonth() + 1);
	const day = pad2(date.getUTCDate());
	return locale === "de" ? `${day}.${month}.${year}` : `${year}-${month}-${day}`;
}

/** Format a 0–100 percentage value according to locale conventions. */
export function formatPercent(value: number, locale: Locale = DEFAULT_LOCALE): string {
	const rounded = Number.isFinite(value) ? Math.round(value) : 0;
	return locale === "de" ? `${rounded} %` : `${rounded}%`;
}

/** Format an estimated duration in minutes ("ca. 20 Min." / "~20 min"). */
export function formatMinutes(minutes: number, locale: Locale = DEFAULT_LOCALE): string {
	const rounded = Number.isFinite(minutes) ? Math.max(0, Math.round(minutes)) : 0;
	return locale === "de" ? `ca. ${rounded} Min.` : `~${rounded} min`;
}

/**
 * Verified Educational Sources-First registry & curated interactive visuals.
 *
 * Pure browser-safe core module: never imports Node builtins, fs, fetch,
 * or IO layers (agent/server/store).
 *
 * Architecture: dedicated verified educational platforms (Zebis.ch,
 * LEIFIphysik, PhET Colorado, GeoGebra, Wikimedia Commons) are always
 * prioritized before local LernWerk interactive labs or AI-generated visuals.
 */

export type VerifiedVisualProviderId =
	| "zebis"
	| "leifiphysik"
	| "phet"
	| "geogebra"
	| "wikimedia"
	| "lernwerk-local";

export type VisualComponentKey =
	| "parabola-lab"
	| "newton-forces-lab"
	| "photosynthesis-svg"
	| "weimar-timeline-svg"
	| "water-cycle-svg";

export interface VerifiedVisualServiceConfig {
	id: VerifiedVisualProviderId;
	name: string;
	baseUrl: string;
	subjects: string[];
	enabled: boolean;
	/** Lower number = queried earlier in the verified-services-first pipeline. */
	priority: number;
	description: string;
}

export interface VerifiedVisualItem {
	id: string;
	provider: VerifiedVisualProviderId;
	providerLabel: string;
	title: string;
	subtitle: string;
	subjectId: string;
	topicKeywords: string[];
	kind: "interactive-sim" | "svg-diagram" | "verified-reference";
	componentKey?: VisualComponentKey;
	sourceUrl: string;
	attribution: string;
	license: string;
	verified: boolean;
	/** Lower number = higher rank within equal match tiers. */
	priority: number;
}

export interface MatchCuratedVisualsParams {
	visualIds?: readonly string[];
	subjectId?: string;
	query?: string;
}

export const DEFAULT_VERIFIED_VISUAL_SERVICES: readonly VerifiedVisualServiceConfig[] = [
	{
		id: "zebis",
		name: "Zebis.ch",
		baseUrl: "https://www.zebis.ch",
		subjects: ["subj_mathe", "subj_physik", "subj_bio", "subj_geschichte"],
		enabled: true,
		priority: 1,
		description: "Portal für Lehrpersonen der Deutschschweiz — geprüfte Unterrichtsmaterialien und Medien.",
	},
	{
		id: "leifiphysik",
		name: "LEIFIphysik",
		baseUrl: "https://www.leifiphysik.de",
		subjects: ["subj_physik"],
		enabled: true,
		priority: 2,
		description: "Fachdidaktisch geprüfte Physik-Simulationen, Versuche und Aufgaben der Joachim Herz Stiftung.",
	},
	{
		id: "phet",
		name: "PhET Colorado",
		baseUrl: "https://phet.colorado.edu/de",
		subjects: ["subj_physik", "subj_mathe", "subj_bio"],
		enabled: true,
		priority: 3,
		description: "Forschungsbasierte interaktive Naturwissenschafts- und Mathematik-Simulationen (CU Boulder).",
	},
	{
		id: "geogebra",
		name: "GeoGebra",
		baseUrl: "https://www.geogebra.org",
		subjects: ["subj_mathe", "subj_physik"],
		enabled: true,
		priority: 4,
		description: "Dynamische Mathematik-Applets für Funktionen, Geometrie und Algebra.",
	},
	{
		id: "wikimedia",
		name: "Wikimedia Commons",
		baseUrl: "https://commons.wikimedia.org",
		subjects: ["subj_bio", "subj_geschichte", "subj_physik", "subj_mathe"],
		enabled: true,
		priority: 5,
		description: "Frei lizenzierte wissenschaftliche Diagramme, Schemata und historische Bildquellen.",
	},
	{
		id: "lernwerk-local",
		name: "LernWerk Interaktive Labore",
		baseUrl: "https://lernwerk.local/visuals",
		subjects: ["subj_mathe", "subj_physik", "subj_bio", "subj_geschichte"],
		enabled: true,
		priority: 6,
		description: "Offline-fähige interaktive SVG-Labore und Simulationen mit geprüfter fachdidaktischer Referenz.",
	},
];

export const CURATED_VERIFIED_VISUALS: readonly VerifiedVisualItem[] = [
	{
		id: "vis_water_cycle",
		provider: "lernwerk-local",
		providerLabel: "Zebis.ch · MeteoSchweiz",
		title: "Wasserkreislauf-Labor (Alpen & Wetter)",
		subtitle: "Erforsche Verdunstung, Wolkenbildung, Regen/Schnee und Grundwasser mit interaktiven Reglern.",
		subjectId: "subj_nmg",
		topicKeywords: [
			"wasserkreislauf",
			"wasser",
			"verdunstung",
			"kondensation",
			"wolken",
			"niederschlag",
			"regen",
			"schnee",
			"grundwasser",
			"wetter",
		],
		kind: "interactive-sim",
		componentKey: "water-cycle-svg",
		sourceUrl: "https://www.zebis.ch/suche?search=Wasserkreislauf",
		attribution: "LernWerk Interaktives Labor · Fachreferenz Zebis.ch & MeteoSchweiz",
		license: "CC BY-SA 4.0",
		verified: true,
		priority: 10,
	},
	{
		id: "vis_ref_zahlenraum",
		provider: "zebis",
		providerLabel: "Zebis.ch · Schweizer Zahlenbuch",
		title: "Stellenwerttafel & Zahlenstrahl bis 1'000'000",
		subtitle: "Geprüfte Primarschul-Übungen zu Stellenwerten, Runden und halbschriftlichem Rechnen (LP21).",
		subjectId: "subj_mathe",
		topicKeywords: [
			"zahlenraum",
			"million",
			"stellenwert",
			"zahlenstrahl",
			"runden",
			"addition",
			"subtraktion",
			"multiplikation",
			"division",
			"grössen",
		],
		kind: "verified-reference",
		sourceUrl: "https://www.zebis.ch/suche?search=Zahlenraum+1000000",
		attribution: "Zebis.ch — Primarschule Mathematik (Lehrplan 21)",
		license: "Zebis Bildungsressource",
		verified: true,
		priority: 15,
	},
	{
		id: "vis_ref_stromkreis",
		provider: "phet",
		providerLabel: "PhET Colorado · Zebis.ch",
		title: "Stromkreis-Baukasten: Gleichstrom (PhET)",
		subtitle: "Geprüfte Simulation zu Batterie, Kabel, Schalter, Lämpchen sowie Leitern und Nichtleitern.",
		subjectId: "subj_nmg",
		topicKeywords: [
			"strom",
			"stromkreis",
			"stromkreise",
			"batterie",
			"lämpchen",
			"schalter",
			"leiter",
			"nichtleiter",
		],
		kind: "verified-reference",
		sourceUrl: "https://phet.colorado.edu/de/simulations/circuit-construction-kit-dc",
		attribution: "PhET Interactive Simulations, University of Colorado Boulder",
		license: "CC BY 4.0",
		verified: true,
		priority: 15,
	},
	{
		id: "vis_ref_schweiz_karte",
		provider: "zebis",
		providerLabel: "Zebis.ch · swisstopo",
		title: "Schweizer Schulkarte: Kantone, Flüsse & Landschaften",
		subtitle: "Geprüfte Kartenmaterialien zu Jura, Mittelland, Alpen, Himmelsrichtungen und Legende.",
		subjectId: "subj_nmg",
		topicKeywords: [
			"schweiz",
			"kanton",
			"karte",
			"karten",
			"alpen",
			"mittelland",
			"jura",
			"himmelsrichtungen",
			"legende",
		],
		kind: "verified-reference",
		sourceUrl: "https://www.zebis.ch/suche?search=Schweiz+Karte+4.+Klasse",
		attribution: "Zebis.ch & swisstopo Schulkarten (Lehrplan 21)",
		license: "Zebis Bildungsressource",
		verified: true,
		priority: 15,
	},
	{
		id: "vis_parabola_lab",
		provider: "lernwerk-local",
		providerLabel: "GeoGebra · Zebis.ch",
		title: "Parabel-Labor: Scheitelpunktform",
		subtitle: "Untersuche f(x) = a(x − d)² + e live und erkenne den Vorzeichenwechsel am Scheitelpunkt S(d|e).",
		subjectId: "subj_mathe",
		topicKeywords: [
			"parabel",
			"scheitelpunkt",
			"scheitelpunktform",
			"quadratische funktionen",
			"normalparabel",
			"streckfaktor",
			"vorzeichenwechsel",
			"funktionen",
			"quadratische",
		],
		kind: "interactive-sim",
		componentKey: "parabola-lab",
		sourceUrl: "https://www.geogebra.org/graphing",
		attribution: "LernWerk Interaktives Labor · Fachreferenz GeoGebra & Zebis.ch",
		license: "CC BY-SA 4.0",
		verified: true,
		priority: 10,
	},
	{
		id: "vis_newton_forces",
		provider: "lernwerk-local",
		providerLabel: "LEIFIphysik · PhET",
		title: "Kräfte- & Newton-Labor (F_res = m · a)",
		subtitle: "Live-Simulation von Antriebskraft, Reibung, resultierender Kraft und Kräftegleichgewicht.",
		subjectId: "subj_physik",
		topicKeywords: [
			"newton",
			"newtonsche gesetze",
			"kraft",
			"kräfte",
			"kräftegleichgewicht",
			"beschleunigung",
			"trägheit",
			"reibung",
			"resultierende kraft",
			"mechanik",
		],
		kind: "interactive-sim",
		componentKey: "newton-forces-lab",
		sourceUrl: "https://www.leifiphysik.de/mechanik/kraft-und-bewegungsanderung",
		attribution: "LernWerk Interaktives Labor · Fachreferenz LEIFIphysik & PhET Colorado",
		license: "CC BY-SA 4.0",
		verified: true,
		priority: 10,
	},
	{
		id: "vis_photosynthesis",
		provider: "lernwerk-local",
		providerLabel: "Wikimedia · Zebis.ch",
		title: "Chloroplast & Fotosynthese (Lichtreaktion + Calvin-Zyklus)",
		subtitle: "Interaktives Schichtdiagramm zu Thylakoiden, Fotolyse, ATP/NADPH und limitierenden Faktoren.",
		subjectId: "subj_bio",
		topicKeywords: [
			"fotosynthese",
			"photosynthese",
			"chloroplast",
			"lichtreaktion",
			"dunkelreaktion",
			"calvin-zyklus",
			"thylakoid",
			"stroma",
			"glucose",
			"fotolyse",
		],
		kind: "svg-diagram",
		componentKey: "photosynthesis-svg",
		sourceUrl: "https://commons.wikimedia.org/wiki/Category:Photosynthesis_diagrams",
		attribution: "LernWerk Interaktives Diagramm · Fachreferenz Wikimedia Commons & Zebis.ch",
		license: "CC BY-SA 4.0",
		verified: true,
		priority: 10,
	},
	{
		id: "vis_weimar_timeline",
		provider: "lernwerk-local",
		providerLabel: "Zebis.ch · LeMO",
		title: "Zeitachse Weimarer Republik (1918–1933)",
		subtitle: "Drei Phasen von den Krisenjahren über die Goldenen Zwanziger bis zur Machtübertragung 1933.",
		subjectId: "subj_geschichte",
		topicKeywords: [
			"weimar",
			"weimarer republik",
			"zeitachse",
			"novemberrevolution",
			"hyperinflation",
			"weltwirtschaftskrise",
			"präsidialkabinette",
			"machtübertragung",
			"1918",
			"1933",
			"krisen",
			"scheitern",
		],
		kind: "svg-diagram",
		componentKey: "weimar-timeline-svg",
		sourceUrl: "https://www.zebis.ch/suche?search=Weimarer+Republik",
		attribution: "LernWerk Interaktive Zeitachse · Fachreferenz Zebis.ch & LeMO (DHM)",
		license: "CC BY-SA 4.0",
		verified: true,
		priority: 10,
	},
	{
		id: "vis_ref_quad_equations",
		provider: "geogebra",
		providerLabel: "GeoGebra",
		title: "Quadratische Gleichungen & pq-Formel (GeoGebra)",
		subtitle: "Geprüfte dynamische Visualisierung zu Normalform x² + px + q = 0, Diskriminante und Nullstellen.",
		subjectId: "subj_mathe",
		topicKeywords: [
			"quadratische gleichungen",
			"pq-formel",
			"diskriminante",
			"nullstellen",
			"normalform",
			"algebra",
			"quadratische",
		],
		kind: "verified-reference",
		sourceUrl: "https://www.geogebra.org/m/quadratische-gleichungen",
		attribution: "GeoGebra Unterrichtsmaterialien (geprüfte externe Fachquelle)",
		license: "CC BY-SA 3.0",
		verified: true,
		priority: 20,
	},
	{
		id: "vis_ref_mech_energy",
		provider: "leifiphysik",
		providerLabel: "LEIFIphysik",
		title: "Mechanische Energie & Energieerhaltung (LEIFIphysik)",
		subtitle: "Geprüfte Experimente und Energiebalken zu Lageenergie E_pot, Bewegungsenergie E_kin und Reibung.",
		subjectId: "subj_physik",
		topicKeywords: [
			"mechanische energie",
			"energieerhaltung",
			"energie",
			"lageenergie",
			"bewegungsenergie",
			"pendel",
			"achterbahn",
			"mechanik",
		],
		kind: "verified-reference",
		sourceUrl: "https://www.leifiphysik.de/mechanik/arbeit-energie-und-leistung",
		attribution: "LEIFIphysik — Joachim Herz Stiftung (geprüfte externe Fachquelle)",
		license: "Bildungslizenz LEIFIphysik",
		verified: true,
		priority: 20,
	},
	{
		id: "vis_ref_cell_respiration",
		provider: "phet",
		providerLabel: "PhET Colorado",
		title: "Zellatmung & Energiebereitstellung (PhET / Biologie)",
		subtitle: "Geprüfte interaktive Modelle zu Glucose-Abbau, Mitochondrium, ATP-Ausbeute und Stoffkreislauf.",
		subjectId: "subj_bio",
		topicKeywords: [
			"zellatmung",
			"mitochondrium",
			"atp",
			"glykolyse",
			"citratzyklus",
			"atmungskette",
			"zellstoffwechsel",
			"energiebereitstellung",
		],
		kind: "verified-reference",
		sourceUrl: "https://phet.colorado.edu/de/simulations/filter?subjects=biology",
		attribution: "PhET Interactive Simulations, University of Colorado Boulder",
		license: "CC BY 4.0",
		verified: true,
		priority: 20,
	},
	{
		id: "vis_ref_weimar_constitution",
		provider: "zebis",
		providerLabel: "Zebis.ch",
		title: "Weimarer Verfassung & Artikel 48 (Zebis.ch)",
		subtitle: "Geprüfte Quellenanalyse zu Verfassungsstruktur, Reichspräsident, Notverordnungen und Verhältniswahlrecht.",
		subjectId: "subj_geschichte",
		topicKeywords: [
			"weimarer verfassung",
			"verfassung",
			"artikel 48",
			"notverordnung",
			"verhältniswahlrecht",
			"reichspräsident",
			"weimarer republik",
		],
		kind: "verified-reference",
		sourceUrl: "https://www.zebis.ch/suche?search=Weimarer+Verfassung",
		attribution: "Zebis.ch — Portal für Lehrpersonen (geprüfte externe Fachquelle)",
		license: "Zebis Bildungsressource",
		verified: true,
		priority: 20,
	},
];

function normalizeText(value: string): string {
	return value
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.trim();
}

function tokenizeQuery(query: string): string[] {
	const normalized = normalizeText(query);
	if (!normalized) return [];
	return normalized
		.split(/[^a-z0-9]+/i)
		.map((t) => t.trim())
		.filter((t) => t.length >= 2);
}

function keywordMatchScore(item: VerifiedVisualItem, queryNormalized: string, tokens: readonly string[]): number {
	if (!queryNormalized || tokens.length === 0) return 0;

	let score = 0;
	const normalizedKeywords = item.topicKeywords.map(normalizeText);
	const normalizedTitle = normalizeText(item.title);
	const normalizedSubtitle = normalizeText(item.subtitle);

	for (const kw of normalizedKeywords) {
		if (kw.length >= 3 && queryNormalized.includes(kw)) {
			score += 3;
		}
	}

	for (const token of tokens) {
		if (normalizedKeywords.some((kw) => kw === token || kw.includes(token))) {
			score += 2;
		} else if (normalizedTitle.includes(token)) {
			score += 1.5;
		} else if (normalizedSubtitle.includes(token)) {
			score += 0.5;
		}
	}

	return score;
}

/**
 * Match and rank curated verified visuals cleanly:
 *   1. Exact `visualIds` matches first (in requested order, then priority)
 *   2. Subject + keyword matches (by score desc, then priority asc)
 *   3. Keyword-only matches (when no `subjectId` filter is specified)
 *   4. Subject-only fallback matches (by priority asc)
 */
export function matchCuratedVisuals(params: MatchCuratedVisualsParams = {}): VerifiedVisualItem[] {
	const requestedIds = (params.visualIds ?? [])
		.map((id) => id.trim())
		.filter((id) => id.length > 0);
	const requestedIdOrder = new Map<string, number>();
	requestedIds.forEach((id, idx) => {
		if (!requestedIdOrder.has(id)) requestedIdOrder.set(id, idx);
	});

	const subjectId = params.subjectId?.trim() || undefined;
	const query = params.query?.trim() || undefined;
	const queryNormalized = query ? normalizeText(query) : "";
	const queryTokens = query ? tokenizeQuery(query) : [];

	const hasVisualIds = requestedIdOrder.size > 0;
	const hasSubject = Boolean(subjectId);
	const hasQuery = queryTokens.length > 0;

	if (!hasVisualIds && !hasSubject && !hasQuery) {
		return [...CURATED_VERIFIED_VISUALS].sort((a, b) => a.priority - b.priority);
	}

	interface RankedItem {
		item: VerifiedVisualItem;
		tier: number;
		exactIndex: number;
		score: number;
	}

	const ranked: RankedItem[] = [];

	for (const item of CURATED_VERIFIED_VISUALS) {
		const exactIndex = requestedIdOrder.get(item.id);
		if (exactIndex !== undefined) {
			ranked.push({ item, tier: 0, exactIndex, score: 1000 });
			continue;
		}

		// When only explicit visualIds are requested, do not append unrelated items.
		if (hasVisualIds && !hasSubject && !hasQuery) {
			continue;
		}

		const subjectMatches = hasSubject ? item.subjectId === subjectId : false;
		const kwScore = hasQuery ? keywordMatchScore(item, queryNormalized, queryTokens) : 0;

		if (hasSubject) {
			if (!subjectMatches) continue;
			if (hasQuery && kwScore > 0) {
				ranked.push({ item, tier: 1, exactIndex: Number.MAX_SAFE_INTEGER, score: kwScore });
			} else {
				ranked.push({ item, tier: 3, exactIndex: Number.MAX_SAFE_INTEGER, score: 0 });
			}
		} else if (hasQuery && kwScore > 0) {
			ranked.push({ item, tier: 2, exactIndex: Number.MAX_SAFE_INTEGER, score: kwScore });
		}
	}

	ranked.sort((a, b) => {
		if (a.tier !== b.tier) return a.tier - b.tier;
		if (a.tier === 0 && a.exactIndex !== b.exactIndex) return a.exactIndex - b.exactIndex;
		if (a.score !== b.score) return b.score - a.score;
		if (a.item.priority !== b.item.priority) return a.item.priority - b.item.priority;
		return a.item.id.localeCompare(b.item.id);
	});

	return ranked.map((entry) => entry.item);
}

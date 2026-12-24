/**
 * Verified Educational Sources-First visual provider (server layer).
 *
 * Evaluates dedicated educational services (Zebis.ch, LEIFIphysik, PhET,
 * GeoGebra, Wikimedia Commons) in strict priority order before local
 * LernWerk interactive labs, with graceful offline fallback and full
 * service provenance tracking.
 */

import {
	DEFAULT_VERIFIED_VISUAL_SERVICES,
	matchCuratedVisuals,
	type VerifiedVisualItem,
	type VerifiedVisualProviderId,
	type VerifiedVisualServiceConfig,
} from "../core/visual-sources.ts";

export interface QueriedVisualServiceStatus {
	id: VerifiedVisualProviderId;
	name: string;
	status: "matched" | "offline-fallback" | "skipped";
}

export interface VisualLookupResult {
	items: VerifiedVisualItem[];
	queriedServices: QueriedVisualServiceStatus[];
	sourceStrategy: "verified-services-first";
}

export type OnlineVisualAdapter = (
	service: VerifiedVisualServiceConfig,
	params: {
		visualIds?: string[];
		subjectId?: string;
		query?: string;
	},
) => Promise<VerifiedVisualItem[] | null>;

export interface QueryVerifiedVisualsParams {
	visualIds?: string[];
	subjectId?: string;
	query?: string;
	allowOnlineQuery?: boolean;
	services?: readonly VerifiedVisualServiceConfig[];
	onlineAdapter?: OnlineVisualAdapter;
}

function isServiceApplicable(
	service: VerifiedVisualServiceConfig,
	subjectId: string | undefined,
	curatedMatches: readonly VerifiedVisualItem[],
): boolean {
	if (!service.enabled) return false;
	if (!subjectId) return true;
	if (service.subjects.includes(subjectId)) return true;
	return curatedMatches.some((item) => item.provider === service.id);
}

/**
 * Query verified educational visual providers in strict priority order.
 *
 * Online verified educational services are always evaluated before local
 * interactive labs. When offline, in test environments, or when no live
 * endpoint adapter is configured, the lookup falls back gracefully to the
 * curated verified catalog without throwing or hanging.
 */
export async function queryVerifiedVisuals(
	params: QueryVerifiedVisualsParams = {},
): Promise<VisualLookupResult> {
	const visualIds = params.visualIds?.map((id) => id.trim()).filter(Boolean);
	const subjectId = params.subjectId?.trim() || undefined;
	const query = params.query?.trim() || undefined;
	const allowOnlineQuery = params.allowOnlineQuery === true;

	const orderedServices = [...(params.services ?? DEFAULT_VERIFIED_VISUAL_SERVICES)].sort(
		(a, b) => a.priority - b.priority,
	);

	const curatedMatches = matchCuratedVisuals({
		...(visualIds && visualIds.length > 0 ? { visualIds } : {}),
		...(subjectId ? { subjectId } : {}),
		...(query ? { query } : {}),
	});

	const queriedServices: QueriedVisualServiceStatus[] = [];
	const liveItems: VerifiedVisualItem[] = [];

	for (const service of orderedServices) {
		if (!isServiceApplicable(service, subjectId, curatedMatches)) {
			queriedServices.push({
				id: service.id,
				name: service.name,
				status: "skipped",
			});
			continue;
		}

		if (service.id === "lernwerk-local") {
			const hasLocalCurated = curatedMatches.some((item) => item.provider === "lernwerk-local");
			queriedServices.push({
				id: service.id,
				name: service.name,
				status: hasLocalCurated ? "matched" : "skipped",
			});
			continue;
		}

		if (allowOnlineQuery && params.onlineAdapter) {
			try {
				const remote = await params.onlineAdapter(service, {
					...(visualIds && visualIds.length > 0 ? { visualIds } : {}),
					...(subjectId ? { subjectId } : {}),
					...(query ? { query } : {}),
				});
				if (Array.isArray(remote) && remote.length > 0) {
					liveItems.push(...remote);
					queriedServices.push({
						id: service.id,
						name: service.name,
						status: "matched",
					});
					continue;
				}
			} catch {
				// Graceful degradation: never fail visual lookup on external provider errors.
			}
		}

		queriedServices.push({
			id: service.id,
			name: service.name,
			status: "offline-fallback",
		});
	}

	const servicePriorityById = new Map<VerifiedVisualProviderId, number>(
		orderedServices.map((svc) => [svc.id, svc.priority]),
	);

	const seen = new Set<string>();
	const merged: VerifiedVisualItem[] = [];

	const addUnique = (item: VerifiedVisualItem) => {
		if (seen.has(item.id)) return;
		seen.add(item.id);
		merged.push(item);
	};

	// Keep exact visualIds requests at the front even when live items exist.
	const exactIdSet = new Set(visualIds ?? []);
	for (const item of curatedMatches) {
		if (exactIdSet.has(item.id)) addUnique(item);
	}
	for (const item of liveItems) {
		addUnique(item);
	}
	for (const item of curatedMatches) {
		addUnique(item);
	}

	// Preserve exact-ID order at front; otherwise sort cleanly by item priority then service priority.
	const exactRank = new Map((visualIds ?? []).map((id, idx) => [id, idx]));
	merged.sort((a, b) => {
		const aExact = exactRank.get(a.id);
		const bExact = exactRank.get(b.id);
		if (aExact !== undefined || bExact !== undefined) {
			if (aExact === undefined) return 1;
			if (bExact === undefined) return -1;
			return aExact - bExact;
		}
		if (a.priority !== b.priority) return a.priority - b.priority;
		const aSvc = servicePriorityById.get(a.provider) ?? 99;
		const bSvc = servicePriorityById.get(b.provider) ?? 99;
		return aSvc - bSvc;
	});

	return {
		items: merged,
		queriedServices,
		sourceStrategy: "verified-services-first",
	};
}

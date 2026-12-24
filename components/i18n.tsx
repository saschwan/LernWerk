"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
	DEFAULT_LOCALE,
	formatRelativeTime,
	isLocale,
	t as translate,
	type Locale,
	type TranslationKey,
} from "@/src/core";

const LOCALE_STORAGE_KEY = "lh.locale.v1";

export interface I18nContextValue {
	locale: Locale;
	provided: boolean;
	setLocale: (next: Locale) => void;
	t: (key: TranslationKey, params?: Record<string, string | number>) => string;
	formatTimeAgo: (iso: string, now?: Date) => string;
}

const FALLBACK_CONTEXT: I18nContextValue = {
	locale: DEFAULT_LOCALE,
	provided: false,
	setLocale: () => {},
	t: (key, params) => translate(DEFAULT_LOCALE, key, params),
	formatTimeAgo: (iso, now) => formatRelativeTime(iso, DEFAULT_LOCALE, now),
};

const I18nContext = createContext<I18nContextValue>(FALLBACK_CONTEXT);

function readStoredLocale(): Locale | null {
	try {
		const raw = window.localStorage.getItem(LOCALE_STORAGE_KEY);
		return isLocale(raw) ? raw : null;
	} catch {
		return null;
	}
}

function writeStoredLocale(locale: Locale): void {
	try {
		window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
	} catch {
		// Ignore storage errors (private mode / restricted sandbox).
	}
}

export function I18nProvider({
	initialLocale = DEFAULT_LOCALE,
	children,
}: {
	initialLocale?: Locale;
	children: React.ReactNode;
}) {
	const [locale, setLocaleState] = useState<Locale>(() =>
		isLocale(initialLocale) ? initialLocale : DEFAULT_LOCALE,
	);

	// Sync persisted preference after mount to avoid hydration mismatches.
	useEffect(() => {
		const stored = readStoredLocale();
		if (stored) {
			setLocaleState((prev) => (prev === stored ? prev : stored));
		}
		const handleStorage = (event: StorageEvent) => {
			if (event.key === LOCALE_STORAGE_KEY && isLocale(event.newValue)) {
				setLocaleState(event.newValue);
			}
		};
		window.addEventListener("storage", handleStorage);
		return () => window.removeEventListener("storage", handleStorage);
	}, []);

	useEffect(() => {
		if (typeof document !== "undefined") {
			document.documentElement.lang = locale;
		}
	}, [locale]);

	const setLocale = useCallback((next: Locale) => {
		if (!isLocale(next)) return;
		setLocaleState(next);
		writeStoredLocale(next);
		if (typeof document !== "undefined") {
			document.documentElement.lang = next;
		}
	}, []);

	const t = useCallback(
		(key: TranslationKey, params?: Record<string, string | number>) =>
			translate(locale, key, params),
		[locale],
	);

	const formatTimeAgo = useCallback(
		(iso: string, now?: Date) => formatRelativeTime(iso, locale, now),
		[locale],
	);

	const value = useMemo<I18nContextValue>(
		() => ({ locale, provided: true, setLocale, t, formatTimeAgo }),
		[locale, setLocale, t, formatTimeAgo],
	);

	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
	return useContext(I18nContext);
}

const LOCALE_OPTIONS: readonly { code: Locale; label: string }[] = [
	{ code: "de", label: "DE" },
	{ code: "en", label: "EN" },
];

export function LanguageSwitcher({ className }: { className?: string }) {
	const { locale, setLocale, t } = useI18n();

	return (
		<div
			role="group"
			aria-label={t("common.language")}
			className={[
				"inline-flex items-center rounded-full border border-border bg-card p-0.5 text-xs font-ui",
				className ?? "",
			]
				.filter(Boolean)
				.join(" ")}
		>
			{LOCALE_OPTIONS.map((option, index) => {
				const active = locale === option.code;
				return (
					<span key={option.code} className="inline-flex items-center">
						{index > 0 ? (
							<span aria-hidden="true" className="px-0.5 text-muted-foreground/50 select-none">
								|
							</span>
						) : null}
						<button
							type="button"
							aria-pressed={active}
							onClick={() => setLocale(option.code)}
							className={[
								"rounded-full px-2 py-0.5 transition-colors",
								active
									? "bg-accent text-foreground font-medium"
									: "text-muted-foreground hover:text-foreground",
							].join(" ")}
						>
							{option.label}
						</button>
					</span>
				);
			})}
		</div>
	);
}

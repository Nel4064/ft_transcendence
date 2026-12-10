export type TranslationsMap = Partial<Record<'en' | 'fr' | 'zh' | string, string | null>>;

export function getLocalizedValue(
  map: TranslationsMap | null | undefined,
  lang: string,
  fallback = '',
): string {
  const normalizedLang = lang.split('-')[0].toLowerCase();

  // The feed (datacinesindes.fr) is French: in French, show the source text,
  // and use TMDB only when the source is empty (e.g. missing synopsis).
  if (normalizedLang === 'fr' && fallback.trim()) return fallback;

  return (
    map?.[normalizedLang]?.trim() ||
    map?.en?.trim() ||
    map?.fr?.trim() ||
    map?.zh?.trim() ||
    fallback
  );
}
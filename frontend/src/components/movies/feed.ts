export const FEED_URL = 'https://datacinesindes.fr/data-fair/api/v1/datasets/programmation-cinemas/lines'
export const DAYS_AHEAD = 7
export const FEED_SIZE = 10000        // API max (size + skip <= 10000); Paris has ~500 rows/week
export const FEED_POSTCODE = '75'     // Paris: cinemas whose postcode starts with this
export const MAX_RUNTIME_MINUTES = 600     // longer = feed error (seen up to 12 days); mirrors backend pick()

// filmduration has no fixed unit: most cinemas send seconds (6720), some send minutes (115).
// No film lasts 600 minutes, so a value above that is read as seconds. Mirrors backend pick().
export function feedRuntimeMinutes(filmduration?: number | null): number {
	const n = Number(filmduration) || 0
	return n > MAX_RUNTIME_MINUTES ? Math.round(n / 60) : n
}

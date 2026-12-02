export const FEED_URL = 'https://datacinesindes.fr/data-fair/api/v1/datasets/programmation-cinemas/lines'
export const DAYS_AHEAD = 7
export const FEED_SIZE = 10000        // API max (size + skip <= 10000); Paris has ~500 rows/week
export const FEED_POSTCODE = '75'     // Paris: cinemas whose postcode starts with this
export const MAX_RUNTIME_MINUTES = 600     // longer = feed error (seen up to 12 days); mirrors backend pick()

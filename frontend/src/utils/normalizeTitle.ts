// Mirrors backend/src/utils/normalizeTitle.ts — keep both in sync.

// HTML entities found (or likely) in the datacinesindes.fr feed.
// Names not listed here are left untouched.
const NAMED_ENTITIES = new Map<string, string>([
	['amp', '&'], ['quot', '"'], ['apos', "'"], ['lt', '<'], ['gt', '>'],
	['nbsp', ' '],
	['rsquo', '’'], ['lsquo', '‘'], ['rdquo', '”'], ['ldquo', '“'],
	['laquo', '«'], ['raquo', '»'],
	['ndash', '–'], ['mdash', '—'], ['hellip', '…'],
])

//   &rsquo;   → captured part: "rsquo"
// g = replace every match, i = case-insensitive ("&#X2013;" also matches)
const ENTITY_PATTERN = /&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi

// Highest valid Unicode code point. Above this, String.fromCodePoint throws.
const MAX_CODE_POINT = 0x10FFFF

// "#x2013" → "–", "#8211" → "–". Returns null if the number is not a valid character.
function decodeNumericEntity(body: string): string | null {
	let digits: string
	let base: number

	const isHex = body[1] === 'x' || body[1] === 'X'
	if (isHex) {
		digits = body.slice(2)   // skip "#x"
		base = 16
	} else {
		digits = body.slice(1)   // skip "#"
		base = 10
	}

	const code = parseInt(digits, base)

	if (code <= 0 || code > MAX_CODE_POINT) {
		return null
	}
	return String.fromCodePoint(code)
}

// "rsquo" → "’". Returns null if the name is not in our table.
function decodeNamedEntity(name: string): string | null {
	const decoded = NAMED_ENTITIES.get(name)
	if (decoded === undefined) {
		return null
	}
	return decoded
}

// Called once per entity found in the string.
//   fullMatch: the whole entity, e.g. "&rsquo;"
//   body:      what's between "&" and ";", e.g. "rsquo"
// Returns the replacement text. If we can't decode the entity, we return
// fullMatch so the original text stays unchanged.
function decodeOneEntity(fullMatch: string, body: string): string {
	let decoded: string | null

	const isNumeric = body[0] === '#'
	if (isNumeric) {
		decoded = decodeNumericEntity(body)
	} else {
		decoded = decodeNamedEntity(body)
	}

	if (decoded === null) {
		return fullMatch
	}
	return decoded
}

// "l&rsquo;Affreunard" → "l’Affreunard", "&#8211;" → "–".
// A bare "&" (e.g. "You & Me") is not an entity and stays as is.
export function decodeEntities(s: string): string {
	return s.replace(ENTITY_PATTERN, decodeOneEntity)
}

// function toTitleCase(s: string): string {
// 	return s
// 		.toLowerCase()
// 		.replace(/(^|[\s\-'’(«"])(\p{L})/gu, (_, separator: string, letter: string) => separator + letter.toUpperCase())
// }

// // Feed title → what we display, group cards by, and store on pick.
// // Decode first, then uppercase: uppercasing first would turn "&rsquo;" into
// // "&RSQUO;", which no longer matches any entity.
// export function normalizeTitle(title: string): string {
// 	return toTitleCase(decodeEntities(title).trim())
// }

export function normalizeTitle(title: string): string {
	return decodeEntities(title).trim().toUpperCase()
}
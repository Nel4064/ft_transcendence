// Same values as the backend DTOs (backend/src/auth/dto/auth.dto.ts): change both together
export const MAX_DISPLAY_NAME_LENGTH = 42
export const MAX_BIO_LENGTH = 300        // "About me"
export const MIN_PASSWORD_LENGTH = 6
export const MAX_PASSWORD_LENGTH = 64    // NIST guidance, below bcrypt's 72-byte limit
export const USERNAME_PATTERN = /^[a-zA-Z0-9_-]{2,42}$/   // letters, digits, _ and -

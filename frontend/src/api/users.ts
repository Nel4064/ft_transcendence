// What useAuth().apiFetch looks like: like a C function-pointer typedef
type ApiFetch = (path: string, options?: RequestInit) => Promise<any>

// GDPR: everything CineClub holds about the logged-in user (GET /users/me/export)
// The backend also sends a confirmation email.
export const exportMyData = (apiFetch: ApiFetch) =>
    apiFetch('/users/me/export')

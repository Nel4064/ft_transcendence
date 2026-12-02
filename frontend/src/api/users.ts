// What useAuth().apiFetch looks like: like a C function-pointer typedef
type ApiFetch = (path: string, options?: RequestInit) => Promise<any>

// GDPR: everything CineClub holds about the logged-in user (GET /users/me/export)
// The backend also sends a confirmation email.
export const exportMyData = (apiFetch: ApiFetch) =>
    apiFetch('/users/me/export')

// GDPR deletion, step 1 (logged in): the backend emails a 30-minute confirmation link.
// Nothing is deleted yet.
export const requestAccountDeletion = (apiFetch: ApiFetch) =>
    apiFetch('/users/me/delete-request', { method: 'POST' })

// GDPR deletion, step 2 (public): the token comes from the email link.
export const confirmAccountDeletion = (apiFetch: ApiFetch, token: string) =>
    apiFetch('/users/delete-confirm', {
        method: 'POST',
        body: JSON.stringify({ token }),
    })

// Public profile of another user (GET /users/:id)
export const getUserProfile = (apiFetch: ApiFetch, id: string) =>
    apiFetch(`/users/${id}`)

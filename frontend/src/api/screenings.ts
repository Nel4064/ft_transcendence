import { getToken } from '../context/AuthContext';
import i18n from '../i18n';

export type Friend = {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
};

export type ScreeningAttachment = {
    url: string;
    name: string;
};

export type Screening = {
    id: string;
    filmTitle: string;
    posterUrl: string | null;
    attachments?: ScreeningAttachment[];
    startsAt: string;
    cinemaName?: string;
    isGoing?: boolean;
    totalGoingCount?: number;
    cinemaAddress?: string;
    cinemaCity?: string;
    version?: string | null;
    externalCinemaId?: number;
    externalShowId?: string;
    synopsis?: string | null;
    trailerUrl?: string | null;
    director?: string | null;
    cast?: string | null;
    runtimeMinutes?: number | null;
    friendsGoingCount?: number;
    friendsGoing?: Friend[];
    titleTranslations?: Record<string, string> | null;
    synopsisTranslations?: Record<string, string> | null;
};

type ApiFetch = (endpoint: string, options?: RequestInit) => Promise<any>;

export const getMyRsvpScreenings = async (apiFetch: ApiFetch): Promise<Screening[]> => {
    return apiFetch('/screenings/my-rsvps');
};

export const getScreening = async (apiFetch: ApiFetch, id: string): Promise<Screening> => {
    return apiFetch(`/screenings/${id}`);
};

export const getScreenings = async (apiFetch: ApiFetch): Promise<Screening[]> => {
    return apiFetch('/screenings');
};

// Admin "pick": create a screening from a feed showtime
export const pickScreening = async (apiFetch: ApiFetch, cinemaId: number, showId: string) => {
    return apiFetch('/screenings', {
        method: 'POST',
        body: JSON.stringify({ cineid: cinemaId, showid: showId }),
    });
};

// TMDB translations of a film's title (and optionally its synopsis)
export const translateMovie = async (apiFetch: ApiFetch, title: string, synopsis = '') => {
    const params = new URLSearchParams({ title, synopsis });
    return apiFetch(`/screenings/translate?${params.toString()}`);
};

export const rsvp = async (apiFetch: ApiFetch, id: string) => {
    return apiFetch(`/screenings/${id}/rsvp`, { method: 'PUT' });
};

export const cancelRsvp = async (apiFetch: ApiFetch, id: string) => {
    return apiFetch(`/screenings/${id}/rsvp`, { method: 'DELETE' });
};

export const removeScreening = async (apiFetch: ApiFetch, cinemaId: number, showId: string) => {
    return apiFetch(`/screenings/${cinemaId}/${encodeURIComponent(showId)}`, { method: 'DELETE' });
};

// Upload avec XMLHttpRequest (et pas fetch) pour pouvoir suivre la progression

export const uploadScreeningFiles = (
    id: string,
    formData: FormData,
    onProgress: (percent: number) => void,
): Promise<Screening> =>
    new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `/api/screenings/${id}/files`);
        const token = getToken()
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable && e.total > 0) {
                onProgress(Math.round((e.loaded / e.total) * 100));
            }
        };

        xhr.onload = () => {
            let data: any = null;
            try {
                data = xhr.responseText ? JSON.parse(xhr.responseText) : null;
            } catch {
                /* 非 JSON 响应，例如 413 nginx */
            }

            if (xhr.status >= 200 && xhr.status < 300) {
                resolve(data);
            } else {
                reject(
                    new Error(
                        data?.message ||
                        i18n.t('screeningDetails.files.errors.uploadFailedWithStatus', {
                            status: xhr.status,
                        }),
                    ),
                );
            }
        };

        xhr.onerror = () =>
            reject(new Error(i18n.t('screeningDetails.files.errors.networkError')));

        xhr.ontimeout = () =>
            reject(new Error(i18n.t('screeningDetails.files.errors.networkError')));

        xhr.send(formData);
    });

export async function deleteScreeningFile(
    apiFetch: ApiFetch,
    id: string,
    kind: 'poster' | 'attachment',
    url?: string,
): Promise<Screening> {
    const query = url ? `?url=${encodeURIComponent(url)}` : '';
    try {
        return await apiFetch(`/screenings/${id}/files/${kind}${query}`, {
            method: 'DELETE',
        });
    } catch (err: any) {
        throw new Error(err?.message || i18n.t('screeningDetails.files.errors.deleteFailed'));
    }
}
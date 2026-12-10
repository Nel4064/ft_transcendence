import { useTranslation } from 'react-i18next';

type OnlineStatusDotProps = {
    isOnline: boolean;
    size?: 'sm' | 'md';
};

export default function OnlineStatusDot({ isOnline, size = 'md' }: OnlineStatusDotProps) {
    const { t } = useTranslation();
    const sizeClass = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3.5 w-3.5';

    return (
        <span
            role="img"
            aria-label={t(isOnline ? 'chat.sidebar.online' : 'chat.sidebar.offline')}
            className={`pointer-events-none absolute bottom-0 right-0 rounded-full border-2 border-surface ${sizeClass} ${
                isOnline ? 'bg-success' : 'bg-text-muted'
            }`}
        />
    );
}

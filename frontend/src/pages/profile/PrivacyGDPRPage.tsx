import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { useDialog } from '../../context/DialogContext'
import { exportMyData } from '../../api/users'
import ActionRow from '../../components/ActionRow/ActionRow'
import BackButton from '../../components/BackButton/BackButton'
import Button from '../../components/button/Button'
import Card from '../../components/Card/Card'
import Heading from '../../components/Heading/Heading'
import Message from '../../components/Message/Message'

function PrivacyGDPRPage() {
    const { t } = useTranslation()
    const { apiFetch } = useAuth()
    const { confirm } = useDialog()
    const [success, setSuccess] = useState('')
    const [error, setError] = useState('')

    // GDPR: fetch the export as JSON, then save it as a file
    async function handleExport() {
        setError('')
        setSuccess('')
        try {
            const data = await exportMyData(apiFetch)

            // Build a file in memory and "click" a hidden download link to save it
            const json = JSON.stringify(data, null, 2)
            const blob = new Blob([json], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const link = document.createElement('a')
            link.href = url
            link.download = `cineclub-data-${data.exportedAt.slice(0, 10)}.json`
            link.click()
            URL.revokeObjectURL(url)

            setSuccess(t('profile.privacy.exportSuccess', 'Your data was downloaded. You will receive a confirmation email.'))
        } catch (err: any) {
            setError(err.message || t('profile.privacy.exportFailed', 'Data export failed.'))
        }
    }

    // TODO: call DELETE /api/users/me once the backend endpoint exists, then logout
    async function handleDelete() {
        const confirmed = await confirm(
            t('profile.privacy.deleteConfirm', 'Delete your account permanently?\n This cannot be undone.'),
            { danger: true, confirmLabel: t('profile.privacy.deleteButton', 'Delete') },
        )
        if (!confirmed) return
        setError(t('profile.privacy.deleteUnavailable', 'Account deletion is not available yet.'))
    }

    return (
        <main>
            <div className="flex flex-col gap-6 max-w-[600px] mx-auto my-[60px]">
                <BackButton />
                <Heading level="title">{t('profile.privacy.heading', 'Download or delete my data')}</Heading>

                <p className="text-body text-text-muted">
                    {t('profile.privacy.intro', 'You can download everything CineClub holds about your account, or permanently delete it, at any time.')}
                </p>

                {error && <Message tone="danger">{error}</Message>}
                {success && <Message tone="success">{success}</Message>}

                <Card>
                    <ActionRow
                        title={t('profile.privacy.exportTitle', 'Export my data')}
                        description={t('profile.privacy.exportDescription', 'Profile, RSVPs, friends and messages, as a file.')}
                    >
                        <Button variant="primary" onClick={handleExport}>
                            {t('profile.privacy.exportButton', 'Export')}
                        </Button>
                    </ActionRow>
                </Card>

                <Card tone="danger">
                    <ActionRow
                        danger
                        title={t('profile.privacy.deleteTitle', 'Delete my account')}
                        description={t('profile.privacy.deleteDescription', 'Permanent. This cannot be undone.')}
                    >
                        <Button variant="danger" onClick={handleDelete}>
                            {t('profile.privacy.deleteButton', 'Delete')}
                        </Button>
                    </ActionRow>
                </Card>
            </div>
        </main>
    )
}

export default PrivacyGDPRPage

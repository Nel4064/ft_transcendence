import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { useDialog } from '../../context/DialogContext'
import { exportMyData, requestAccountDeletion } from '../../api/users'
import ActionRow from '../../components/ActionRow/ActionRow'
import BackButton from '../../components/BackButton/BackButton'
import Button from '../../components/button/Button'
import Card from '../../components/Card/Card'
import Heading from '../../components/Heading/Heading'
import Message from '../../components/Message/Message'

// One message per card: shown inside the card it belongs to
type Feedback = { tone: 'success' | 'danger'; text: string } | null

function PrivacyGDPRPage() {
    const { t } = useTranslation()
    const { apiFetch } = useAuth()
    const { confirm } = useDialog()
    const [exportFeedback, setExportFeedback] = useState<Feedback>(null)
    const [deleteFeedback, setDeleteFeedback] = useState<Feedback>(null)
    const [sending, setSending] = useState(false)

    // GDPR: fetch the export as JSON, then save it as a file
    async function handleExport() {
        setExportFeedback(null)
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

            setExportFeedback({ tone: 'success', text: t('profile.privacy.exportSuccess') })
        } catch (err: any) {
            setExportFeedback({ tone: 'danger', text: err.message || t('profile.privacy.exportFailed') })
        }
    }

    // GDPR deletion, step 1: nothing is deleted here. The backend emails a link;
    // the account is deleted only when the user confirms from that link (/confirm-deletion).
    async function handleDelete() {
        const confirmed = await confirm(
            t('profile.privacy.deleteConfirm'),
            { danger: true, confirmLabel: t('profile.privacy.deleteConfirmButton') },
        )
        if (!confirmed) return

        setDeleteFeedback(null)
        setSending(true)   // disables the button: a double click would send two emails
        try {
            await requestAccountDeletion(apiFetch)
            setDeleteFeedback({ tone: 'success', text: t('profile.privacy.deleteEmailSent') })
        } catch {
            // The only realistic failure is "email could not be sent" (503): one translated message
            setDeleteFeedback({ tone: 'danger', text: t('profile.privacy.deleteRequestFailed') })
        } finally {
            setSending(false)
        }
    }

    return (
        <main className="px-4">
            <div className="flex flex-col gap-6 max-w-[600px] mx-auto my-[60px]">
                <BackButton />
                <Heading level="title">{t('profile.privacy.heading')}</Heading>

                <p className="text-body text-text-muted">
                    {t('profile.privacy.intro')}
                </p>

                <Card className="flex flex-col gap-4">
                    {exportFeedback && <Message tone={exportFeedback.tone}>{exportFeedback.text}</Message>}
                    <ActionRow
                        title={t('profile.privacy.exportTitle')}
                        description={t('profile.privacy.exportDescription')}
                    >
                        <Button variant="primary" onClick={handleExport}>
                            {t('profile.privacy.exportButton')}
                        </Button>
                    </ActionRow>
                </Card>

                <Card tone="danger" className="flex flex-col gap-4">
                    {deleteFeedback && <Message tone={deleteFeedback.tone}>{deleteFeedback.text}</Message>}
                    <ActionRow
                        danger
                        title={t('profile.privacy.deleteTitle')}
                        description={t('profile.privacy.deleteDescription')}
                    >
                        <Button variant="danger" onClick={handleDelete} disabled={sending}>
                            {t('profile.privacy.deleteButton')}
                        </Button>
                    </ActionRow>
                </Card>
            </div>
        </main>
    )
}

export default PrivacyGDPRPage

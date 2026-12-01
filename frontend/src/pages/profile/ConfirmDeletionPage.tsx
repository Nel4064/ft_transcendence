import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { confirmAccountDeletion } from '../../api/users'
import Button, { buttonClass } from '../../components/button/Button'
import Card from '../../components/Card/Card'
import Heading from '../../components/Heading/Heading'
import Message from '../../components/Message/Message'

// idle: waiting for the click / deleting: request sent / done: account gone
// invalid (400 or no token), gone (410), failed (anything else: the user may retry)
type Status = 'idle' | 'deleting' | 'done' | 'invalid' | 'gone' | 'failed'

// GDPR deletion, step 2: public page opened from the email link (maybe on a phone, logged out).
// Never deletes on page load: mail scanners "visit" links. The user must click.
function ConfirmDeletionPage() {
    const { t } = useTranslation()
    const { apiFetch, logout } = useAuth()
    const [searchParams] = useSearchParams()
    const token = searchParams.get('token')
    const [status, setStatus] = useState<Status>(token ? 'idle' : 'invalid')

    async function handleConfirm() {
        if (!token) return
        setStatus('deleting')
        try {
            await confirmAccountDeletion(apiFetch, token)
            logout()   // the stored login token belongs to a user who no longer exists
            setStatus('done')
        } catch (err: any) {
            if (err.status === 400) setStatus('invalid')
            else if (err.status === 410) setStatus('gone')
            else setStatus('failed')
        }
    }

    // Final states: a message and a way out, no button
    const final: Partial<Record<Status, { tone: 'success' | 'danger'; key: string }>> = {
        done: { tone: 'success', key: 'confirmDeletion.done' },
        invalid: { tone: 'danger', key: 'confirmDeletion.invalid' },
        gone: { tone: 'danger', key: 'confirmDeletion.gone' },
    }
    const result = final[status]

    return (
        <main>
            <div className="flex flex-col gap-6 max-w-[480px] mx-auto my-[120px] px-4">
                <Heading level="title">{t('confirmDeletion.heading')}</Heading>

                <Card tone="danger" className="flex flex-col gap-4">
                    {result ? (
                        <>
                            <Message tone={result.tone}>{t(result.key)}</Message>
                            {/* a link styled as a button: it navigates, it doesn't act */}
                            <Link to="/" className={buttonClass('primary', 'lg', 'text-center')}>
                                {t('confirmDeletion.backHome')}
                            </Link>
                        </>
                    ) : (
                        <>
                            {status === 'failed' && <Message tone="danger">{t('confirmDeletion.failed')}</Message>}
                            <p className="text-body text-text">{t('confirmDeletion.intro')}</p>
                            <Button variant="danger" size="lg" onClick={handleConfirm} disabled={status === 'deleting'}>
                                {status === 'deleting' ? t('confirmDeletion.deleting') : t('confirmDeletion.button')}
                            </Button>
                        </>
                    )}
                </Card>
            </div>
        </main>
    )
}

export default ConfirmDeletionPage

import { useState, useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import ActionRow from '../ActionRow/ActionRow'
import Badge from '../Badge/Badge'
import Button from '../button/Button'
import Card from '../Card/Card'
import Input from '../Input/Input'
import Message from '../Message/Message'

// Enable (scan QR + verify code) or disable (verify code) two-factor authentication
function TwoFactorCard() {
    const { t } = useTranslation()
    const { user, apiFetch, disable2fa } = useAuth()

    const [is2faEnabled, setIs2faEnabled] = useState(user?.twoFactorEnabled || false)
    const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null)
    const [totpCode, setTotpCode] = useState('')
    const [setupStep, setSetupStep] = useState<'idle' | 'qr' | 'disable'>('idle')
    const [disableCode, setDisableCode] = useState('')
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    // Synchronize local state when the global user object updates
    useEffect(() => {
        if (user) {
            setIs2faEnabled(user.twoFactorEnabled || false)
        }
    }, [user])

    // 1. Request backend to generate 2FA QR code
    async function handleStartSetup() {
        setError('')
        setSuccess('')
        try {
            const data = await apiFetch('/api/auth/2fa/generate', { method: 'POST' })
            setQrCodeUrl(data.qrCodeUrl || data)
            setSetupStep('qr')
        } catch (err: any) {
            setError(err.message || t('profile.messages.init2faFailed', 'Failed to initialize 2FA'))
        }
    }

    // 2. Verify 6-digit code and officially enable 2FA
    async function handleVerify(e: React.FormEvent) {
        e.preventDefault()
        setError('')
        setSuccess('')
        try {
            await apiFetch('/api/auth/2fa/turn-on', {
                method: 'POST',
                body: JSON.stringify({ code: totpCode }),
            })
            setIs2faEnabled(true)
            setSetupStep('idle')
            setTotpCode('')
            setSuccess(t('profile.messages.enable2faSuccess', '2FA successfully enabled!'))
        } catch (err: any) {
            setError(err.message || t('profile.messages.invalidCode', 'Invalid verification code'))
        }
    }

    // 3. Verify code and officially disable 2FA
    async function handleDisable(e: React.FormEvent) {
        e.preventDefault()
        setError('')
        setSuccess('')
        try {
            await disable2fa('', disableCode)
            setIs2faEnabled(false)
            setSetupStep('idle')
            setDisableCode('')
            setSuccess(t('profile.messages.disable2faSuccess', '2FA has been disabled.'))
        } catch (err: any) {
            setError(err.message || t('profile.messages.disable2faFailed', 'Failed to disable 2FA'))
        }
    }

    return (
        <Card className="flex flex-col gap-4">
            {error && <Message tone="danger">{error}</Message>}
            {success && <Message tone="success">{success}</Message>}

            <ActionRow
                title={t('profile.twoFactor.heading', 'Two-Factor Authentication (2FA)')}
                badge={is2faEnabled
                    ? <Badge tone="success">{t('profile.twoFactor.enabled', 'Enabled')}</Badge>
                    : <Badge>{t('profile.twoFactor.disabled', 'Disabled')}</Badge>}
                description={t('profile.twoFactor.description', 'Secure your account using an authenticator app.')}
            >
                {!is2faEnabled && setupStep === 'idle' && (
                    <Button onClick={handleStartSetup}>
                        {t('profile.twoFactor.enableButton', 'Enable 2FA')}
                    </Button>
                )}
                {is2faEnabled && setupStep === 'idle' && (
                    <Button variant="danger" onClick={() => setSetupStep('disable')}>
                        {t('profile.twoFactor.disableButton', 'Disable 2FA')}
                    </Button>
                )}
            </ActionRow>

            {/* Enable: scan the QR code, then confirm with a code */}
            {setupStep === 'qr' && (
                <form onSubmit={handleVerify} className="flex flex-col gap-3 mt-2 pt-4 border-t border-border">
                    <p className="text-small text-text-muted">
                        {t('profile.twoFactor.step1Qr', '1. Scan this QR code with Google Authenticator or Authy:')}
                    </p>
                    {qrCodeUrl && (
                        <div className="flex justify-center bg-white p-3 rounded-md w-fit mx-auto border border-border">
                            <img src={qrCodeUrl} alt={t('profile.twoFactor.qrAlt', '2FA QR Code')} className="w-[160px] h-[160px]" />
                        </div>
                    )}
                    <p className="text-small text-text-muted">
                        {t('profile.twoFactor.step2Code', '2. Enter the 6-digit code from your app to verify and activate:')}
                    </p>
                    <div className="flex gap-2">
                        <Input
                            size="md"
                            type="text"
                            maxLength={6}
                            placeholder="123456"
                            value={totpCode}
                            onChange={(e) => setTotpCode(e.target.value)}
                            className="tracking-widest font-mono"
                            required
                        />
                        <Button type="submit">
                            {t('profile.twoFactor.verifyButton', 'Verify & Turn On')}
                        </Button>
                        <Button variant="secondary" onClick={() => setSetupStep('idle')}>
                            {t('profile.twoFactor.cancelButton', 'Cancel')}
                        </Button>
                    </div>
                </form>
            )}

            {/* Disable: confirm with a code */}
            {setupStep === 'disable' && (
                <form onSubmit={handleDisable} className="flex flex-col gap-3 mt-2 pt-4 border-t border-border">
                    <p className="text-small text-text-muted">
                        {t('profile.twoFactor.disablePrompt', 'Enter the 6-digit code from your authenticator app to disable 2FA:')}
                    </p>
                    <div className="flex gap-2">
                        <Input
                            size="md"
                            type="text"
                            maxLength={6}
                            placeholder="123456"
                            value={disableCode}
                            onChange={(e) => setDisableCode(e.target.value)}
                            className="tracking-widest font-mono"
                            required
                        />
                        <Button type="submit" variant="danger">
                            {t('profile.twoFactor.confirmDisableButton', 'Confirm & Disable')}
                        </Button>
                        <Button variant="secondary" onClick={() => setSetupStep('idle')}>
                            {t('profile.twoFactor.cancelButton', 'Cancel')}
                        </Button>
                    </div>
                </form>
            )}
        </Card>
    )
}

export default TwoFactorCard

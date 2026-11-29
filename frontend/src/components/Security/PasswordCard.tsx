import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import ActionRow from '../ActionRow/ActionRow'
import Button from '../button/Button'
import Card from '../Card/Card'
import Input from '../Input/Input'
import Message from '../Message/Message'
import { MIN_PASSWORD_LENGTH, MAX_PASSWORD_LENGTH } from '../../utils/limits'

// Change the local password: a row with a button that opens a 3-field form
function PasswordCard() {
    const { t } = useTranslation()
    const { apiFetch } = useAuth()

    const [isOpen, setIsOpen] = useState(false)
    const [oldPassword, setOldPassword] = useState('')
    const [newPassword, setNewPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [error, setError] = useState('')
    const [success, setSuccess] = useState('')

    // Close the form and forget what was typed
    function closeForm() {
        setIsOpen(false)
        setOldPassword('')
        setNewPassword('')
        setConfirmPassword('')
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault()
        setError('')
        setSuccess('')
        // Typo check only: the backend never receives the confirmation field
        if (newPassword !== confirmPassword) {
            setError(t('profile.password.mismatch', 'The new passwords do not match.'))
            return
        }
        if (newPassword.length > MAX_PASSWORD_LENGTH) {
            setError(t('profile.password.tooLong', { max: MAX_PASSWORD_LENGTH }))
            return
        }
        try {
            await apiFetch('/api/users/me/password', {
                method: 'PATCH',
                body: JSON.stringify({ oldPassword, newPassword }),
            })
            closeForm()
            setSuccess(t('profile.password.success', 'Password changed successfully.'))
        } catch (err: any) {
            setError(err.message || t('profile.password.failed', 'Failed to change password.'))
        }
    }

    return (
        <Card className="flex flex-col gap-4">
            {error && <Message tone="danger">{error}</Message>}
            {success && <Message tone="success">{success}</Message>}

            <ActionRow
                title={t('profile.password.title', 'Password')}
                description={t('profile.password.description', { min: MIN_PASSWORD_LENGTH, max: MAX_PASSWORD_LENGTH })}
            >
                {!isOpen && (
                    <Button onClick={() => setIsOpen(true)}>
                        {t('profile.password.changeButton', 'Change password')}
                    </Button>
                )}
            </ActionRow>

            {isOpen && (
                <form onSubmit={handleSubmit} className="flex flex-col gap-3 mt-2 pt-4 border-t border-border">
                    <Input
                        id="old-password"
                        size="md"
                        type="password"
                        autoComplete="current-password"
                        label={t('profile.password.currentLabel', 'Current password')}
                        value={oldPassword}
                        onChange={(e) => setOldPassword(e.target.value)}
                        required
                    />
                    <Input
                        id="new-password"
                        size="md"
                        type="password"
                        autoComplete="new-password"
                        minLength={MIN_PASSWORD_LENGTH}
                        label={t('profile.password.newLabel', 'New password')}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                    />
                    <Input
                        id="confirm-password"
                        size="md"
                        type="password"
                        autoComplete="new-password"
                        minLength={MIN_PASSWORD_LENGTH}
                        label={t('profile.password.confirmLabel', 'Confirm new password')}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                    />
                    <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={closeForm}>
                            {t('common.cancel', 'Cancel')}
                        </Button>
                        <Button type="submit">
                            {t('profile.password.saveButton', 'Save password')}
                        </Button>
                    </div>
                </form>
            )}
        </Card>
    )
}

export default PasswordCard

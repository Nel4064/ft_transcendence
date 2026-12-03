import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import BackButton from '../../components/BackButton/BackButton'
import Heading from '../../components/Heading/Heading'
import PasswordCard from '../../components/Security/PasswordCard'
import TwoFactorCard from '../../components/Security/TwoFactorCard'

function SecurityPage() {
    const { t } = useTranslation()
    const { user } = useAuth()

    return (
        <main className="px-4">
            <div className="flex flex-col gap-6 max-w-[600px] mx-auto my-[60px]">
                <BackButton />
                <Heading level="title">{t('profile.security.heading', 'Security')}</Heading>

                {/* Hidden for 42 OAuth accounts, which have no local password */}
                {user?.hasPassword !== false && <PasswordCard />}
                <TwoFactorCard />
            </div>
        </main>
    )
}

export default SecurityPage

import { NavLink } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

const navClass = "sticky bottom-0 z-10 flex flex-wrap justify-center gap-x-6 gap-y-2 px-4 py-3 text-center border-t border-border bg-surface sm:justify-around"
const linkClass = "text-small sm:text-control text-text-muted ..."

function BottomNav() {
	const { t } = useTranslation()

	return (
		<nav className={navClass}>
			<NavLink to="/privacypolicy" end className={linkClass}>
				{t('privacyPolicy.heading')}
			</NavLink>
			<NavLink to="/termsofservice" end className={linkClass}>
				{t('termsOfService.heading')}
			</NavLink>
		</nav>
	)
}

export default BottomNav

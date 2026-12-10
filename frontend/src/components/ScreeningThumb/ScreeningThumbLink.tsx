import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import ScreeningThumb from './ScreeningThumb'

type ScreeningThumbLinkProps = {
	screeningId: string
	title: string
	src?: string | null
	height?: number
	className?: string
}

const linkClass = "inline-flex shrink-0 rounded-md transition-opacity hover:opacity-80"

// Opens the screening details page: click the poster thumbnail
function ScreeningThumbLink({ screeningId, title, src, height, className = '' }: ScreeningThumbLinkProps) {
	const { t } = useTranslation()

	return (
		<Link
			to={`/screenings/${screeningId}`}
			title={t('common.viewScreening')}
			className={`${linkClass} ${className}`.trim()}
		>
			<ScreeningThumb src={src} title={title} height={height} />
		</Link>
	)
}

export default ScreeningThumbLink

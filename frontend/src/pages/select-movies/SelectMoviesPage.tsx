import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import MoviesList from '../../components/movies/MoviesList'
import { DAYS_AHEAD } from '../../components/movies/feed'
import Button from '../../components/button/Button'
import Input from '../../components/Input/Input'
import Heading from '../../components/Heading/Heading'
import Select from '../../components/Select/Select'
import { useSearchParams } from 'react-router-dom'
import { nextDays, toDayKey, useDateLocale } from '../../utils/dateLocale'

const boxClass = "flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-4 w-full max-w-[1000px] mx-auto mb-10 sm:mb-16 lg:mb-24 p-4 sm:p-6 lg:p-8 bg-surface border border-border rounded-lg shadow-card"

const GENRE_OPTIONS = [
	'Action',
	'Adventure',
	'Animation',
	'Comedy',
	'Crime',
	'Documentary',
	'Drama',
	'Family',
	'Fantasy',
	'History',
	'Horror',
	'Music',
	'Mystery',
	'Romance',
	'Science Fiction',
	'Thriller',
	'War',
	'Western',
] as const

function capitalize(text: string, locale: string) {
	return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)
}

// index 0 -> "Today · Tue 1 Dec", 1 -> "Tomorrow · Wed 2 Dec", then "Thu 3 Dec"
function dayLabel(day: Date, index: number, locale: string) {
	const date = day.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })
	if (index > 1) return capitalize(date, locale)
	const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(index, 'day')
	return `${capitalize(relative, locale)} · ${date}`
}

function SelectMoviesPage() {
	const { t } = useTranslation()
	const dateLocale = useDateLocale()
	const [searchParams, setSearchParams] = useSearchParams()

	// Read the applied search term and filter from the URL (restored when coming back to the page)
	const appliedTerm = searchParams.get('q') ?? ''
	const appliedFilter = searchParams.get('filter') ?? 'title'

	const [searchTerm, setSearchTerm] = useState(appliedTerm)
	const [filter, setFilter] = useState(appliedFilter)
	const [sort, setSort] = useState('')

	// Only the days the feed actually covers (MoviesList loads DAYS_AHEAD days)
	const dayOptions = nextDays(DAYS_AHEAD)

	function handleFilterChange(nextFilter: string) {
		setFilter(nextFilter)
		setSearchTerm('')
		setSort('')
	}

	function handleSearch() {
		setSearchParams((prev) => {
			const next = new URLSearchParams(prev)
			if (searchTerm.trim()) {
				next.set('q', searchTerm.trim())
			} else {
				next.delete('q')
			}
			if (filter !== 'title') {
				next.set('filter', filter)
			} else {
				next.delete('filter')
			}
			next.delete('page') // a new search goes back to page 1
			return next
		})
	}

	return (
		<main className="w-full max-w-[1600px] mx-auto py-8 px-4 sm:py-10 sm:px-6 lg:py-12 lg:px-10">
			<Heading className="tracking-tight mb-6">
				{t('selectMovies.heading')}
			</Heading>

			<section className={boxClass}>
				{filter === 'genre' && (
					<Select
						id="search"
						size="xl"
						value={searchTerm}
						onChange={(e) => setSearchTerm(e.target.value)}
						className="w-full sm:flex-1 cursor-pointer"
					>
						<option value="">{t('selectMovies.selectGenrePlaceholder')}</option>
						{GENRE_OPTIONS.map((genre) => (
							<option key={genre} value={genre}>
								{t(`selectMovies.genres.${genre}`, genre)}
							</option>
						))}
					</Select>
				)}

				{filter === 'date' && (
					<Select
						id="search"
						size="xl"
						value={searchTerm}
						onChange={(e) => setSearchTerm(e.target.value)}
						className="w-full sm:flex-1 cursor-pointer"
					>
						<option value="">{t('selectMovies.selectDatePlaceholder')}</option>
						{dayOptions.map((day, index) => (
							<option key={toDayKey(day)} value={toDayKey(day)}>
								{dayLabel(day, index, dateLocale)}
							</option>
						))}
					</Select>
				)}

				{filter !== 'genre' && filter !== 'date' && (
					<Input
						id="search"
						size="xl"
						type="text"
						value={searchTerm}
						placeholder={t('selectMovies.searchPlaceholder')}
						onChange={(e) => setSearchTerm(e.target.value)}
						onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
						className="w-full sm:flex-1"
					/>
				)}

				<Select
					size="xl"
					value={filter}
					onChange={(e) => handleFilterChange(e.target.value)}
					className="w-full sm:w-auto cursor-pointer"
				>
					<option value="title">{t('selectMovies.filters.title')}</option>
					<option value="cinema">{t('selectMovies.filters.cinema')}</option>
					<option value="date">{t('selectMovies.filters.date')}</option>
					<option value="genre">{t('selectMovies.filters.genre')}</option>
				</Select>

				{filter === 'title' && (
					<Select
						size="xl"
						value={sort}
						onChange={(e) => setSort(e.target.value)}
						className="w-full sm:w-auto cursor-pointer"
					>
						<option value="default">{t('Default')}</option>
						<option value="az">A to Z</option>
						<option value="za">Z to A</option>
					</Select>
				)}

				<Button variant="admin" size="lg" onClick={handleSearch}>
					{t('selectMovies.searchButton')}
				</Button>
			</section>

			<section className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
				<MoviesList searchTerm={appliedTerm} filter={appliedFilter} sort={sort} perPage={12} />
			</section>
		</main>
	)
}

export default SelectMoviesPage
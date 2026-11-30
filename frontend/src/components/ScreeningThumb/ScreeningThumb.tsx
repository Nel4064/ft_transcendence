import { useState } from 'react'

type ScreeningThumbProps = {
	src?: string | null
	title: string
	height?: number
}

// Movie posters are 2:3 (width:height)
const POSTER_RATIO = 2 / 3

// Poster thumbnail for a screening, with rounded corners.
// Falls back to the first letter of the title when there is no poster or it fails to load.
export default function ScreeningThumb({ src, title, height = 84 }: ScreeningThumbProps) {
	const [failedSrc, setFailedSrc] = useState<string | null>(null)
	const width = Math.round(height * POSTER_RATIO)
	const box = 'shrink-0 rounded-md border border-border'

	if (!src || src === failedSrc) {
		return (
			<div
				role="img"
				aria-label={title}
				className={`${box} flex items-center justify-center bg-bg font-serif font-bold text-text-muted select-none`}
				style={{ width, height, fontSize: width * 0.5 }}
			>
				{title.trim()[0]?.toUpperCase() || '?'}
			</div>
		)
	}

	return (
		<img
			src={src}
			alt={title}
			width={width}
			height={height}
			style={{ width, height }}
			className={`${box} object-cover`}
			onError={() => setFailedSrc(src)}
		/>
	)
}

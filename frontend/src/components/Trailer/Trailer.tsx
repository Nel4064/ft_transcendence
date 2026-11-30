import { useState } from 'react'
import Heading from '../Heading/Heading'

type TrailerProps = {
	url: string
	title: string
	boxClass: string
}

// Stays hidden until the browser confirms the file is a playable video,
// so blocked/broken/non-video links (e.g. YouTube pages) never show an empty box.
export default function Trailer({ url, title, boxClass }: TrailerProps) {
	const [playable, setPlayable] = useState(false)

	return (
		<section className={playable ? 'mt-6' : 'hidden'}>
			<Heading level="section" className="mb-4">{title}</Heading>
			<div className={boxClass}>
				<video
					src={url}
					controls
					preload="metadata"
					className="w-full rounded-md"
					onLoadedMetadata={() => setPlayable(true)}
					onError={() => setPlayable(false)}
				/>
			</div>
		</section>
	)
}

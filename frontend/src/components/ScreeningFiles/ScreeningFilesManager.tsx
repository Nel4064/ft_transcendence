import { useEffect, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import Button, { buttonClass } from '../button/Button'
import { useAuth } from '../../context/AuthContext'
import { useDialog } from '../../context/DialogContext'
import type { Screening } from '../../api/screenings'
import { uploadScreeningFiles, deleteScreeningFile } from '../../api/screenings'

const MAX_SIZE = 5 * 1024 * 1024 // 5 MB
const MAX_ATTACHMENTS = 10
const POSTER_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const ATTACHMENT_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp']

type Props = {
	screening: Screening
	isPast?: boolean
	onUpdated: (updated: Screening) => void
}

function ScreeningFilesManager({ screening, isPast: isPastProp, onUpdated }: Props) {
	const { t } = useTranslation()
	const { apiFetch, user } = useAuth()
	const { confirm } = useDialog()
	if (user?.role !== 'ADMIN') return null

	const isPast = typeof isPastProp === 'boolean'
		? isPastProp
		: new Date(screening.startsAt) < new Date()

	const [posterFile, setPosterFile] = useState<File | null>(null)
	const [posterPreview, setPosterPreview] = useState<string | null>(null)
	const [attachmentFiles, setAttachmentFiles] = useState<File[]>([])
	const [progress, setProgress] = useState<number | null>(null)
	const [error, setError] = useState('')

	useEffect(() => {
		if (!isPast) return
		if (posterPreview) URL.revokeObjectURL(posterPreview)
		setPosterFile(null)
		setPosterPreview(null)
		setAttachmentFiles([])
		setError('')
	}, [isPast])

	useEffect(() => {
		return () => {
			if (posterPreview) URL.revokeObjectURL(posterPreview)
		}
	}, [posterPreview])

	function handleSelectPoster(e: ChangeEvent<HTMLInputElement>) {
		setError('')
		if (isPast) {
			e.target.value = ''
			return
		}
		const file = e.target.files?.[0]
		e.target.value = ''
		if (!file) return
		if (!POSTER_TYPES.includes(file.type)) {
			return setError(t('screeningDetails.files.errors.wrongType', { name: file.name }))
		}
		if (file.size > MAX_SIZE) {
			return setError(t('screeningDetails.files.errors.tooLarge', { name: file.name }))
		}

		if (posterPreview) URL.revokeObjectURL(posterPreview)
		setPosterFile(file)
		setPosterPreview(URL.createObjectURL(file))
	}

	function handleSelectAttachments(e: ChangeEvent<HTMLInputElement>) {
		setError('')
		if (isPast) {
			e.target.value = ''
			return
		}
		const selected = Array.from(e.target.files ?? [])
		e.target.value = ''
		if (selected.length === 0) return

		if (attachmentFiles.length + selected.length > MAX_ATTACHMENTS) {
			return setError(t('screeningDetails.files.errors.tooManyFiles', { max: MAX_ATTACHMENTS }))
		}

		for (const file of selected) {
			if (!ATTACHMENT_TYPES.includes(file.type)) {
				return setError(t('screeningDetails.files.errors.wrongType', { name: file.name }))
			}
			if (file.size > MAX_SIZE) {
				return setError(t('screeningDetails.files.errors.tooLarge', { name: file.name }))
			}
		}
		setAttachmentFiles((prev) => [...prev, ...selected])
	}

	function removePendingAttachment(index: number) {
		if (isPast) return
		setAttachmentFiles((prev) => prev.filter((_, i) => i !== index))
	}

	async function handleUpload() {
		if (isPast) return
		if (!posterFile && attachmentFiles.length === 0) return
		const formData = new FormData()
		if (posterFile) formData.append('poster', posterFile)
		for (const file of attachmentFiles) {
			formData.append('attachment', file)
		}

		setError('')
		setProgress(0)
		try {
			const updated = await uploadScreeningFiles(screening.id, formData, setProgress)
			setProgress(100)
			onUpdated(updated)
			if (posterPreview) URL.revokeObjectURL(posterPreview)
			setPosterFile(null)
			setPosterPreview(null)
			setAttachmentFiles([])
			await new Promise((resolve) => setTimeout(resolve, 300))
		} catch (err: any) {
			setError(err.message)
		} finally {
			setProgress(null)
		}
	}

	async function handleDelete(kind: 'poster' | 'attachment', url?: string) {
		if (isPast) return
		const confirmMessage = kind === 'poster'
			? t('screeningDetails.files.confirmRestorePoster')
			: t('screeningDetails.files.confirmDeleteFile')
		const confirmed = await confirm(confirmMessage, {
			danger: true,
			confirmLabel: kind === 'poster' ? undefined : t('screeningDetails.files.delete'),
		})
		if (!confirmed) return
		try {
			onUpdated(await deleteScreeningFile(apiFetch, screening.id, kind, url))
		} catch (err: any) {
			setError(err.message)
		}
	}

	if (isPast) return null

	const isUploadedPoster = !!screening.posterUrl?.startsWith('/uploads/screenings/')
	const uploadedAttachments = screening.attachments ?? []
	const clampedProgress = progress === null ? 0 : Math.min(100, Math.max(0, progress))

	return (
		<section className="mt-8 p-4 bg-surface border border-border rounded-lg shadow-card flex flex-col gap-6">
			<h2 className="font-bold text-text">{t('screeningDetails.files.heading')}</h2>

			{/* 1. Poster（单文件） */}
			<div className="flex flex-col gap-2">
				<label className="text-small font-medium text-text">
					{t('screeningDetails.files.posterLabel')}
				</label>
				<div className="flex items-center gap-3">
					<label className={buttonClass('admin', 'md', 'w-fit')}>
						{t('screeningDetails.files.changePoster')}
						<input
							type="file"
							className="hidden"
							accept={POSTER_TYPES.join(',')}
							onChange={handleSelectPoster}
						/>
					</label>
					<span className="text-small text-text-muted">
						{posterFile?.name ?? t('screeningDetails.files.noFileSelected')}
					</span>
				</div>

				{posterPreview && (
					<img
						src={posterPreview}
						alt={t('screeningDetails.files.posterPreviewAlt')}
						className="w-40 rounded-md"
					/>
				)}

				{isUploadedPoster && (
					<div className="flex items-center gap-3 text-small">
						<Button variant="danger" type="button" onClick={() => handleDelete('poster')}>
							{t('screeningDetails.files.restorePoster')}
						</Button>
					</div>
				)}
			</div>

			{/* 2. Flyers / Attachments（多文件：PDF + 图片） */}
			<div className="flex flex-col gap-2">
				<label className="text-small font-medium text-text">
					{t('screeningDetails.files.attachmentsLabel')}
				</label>
				<div className="flex items-center gap-3">
					<label className={buttonClass('admin', 'md', 'w-fit')}>
						{t('screeningDetails.files.addAttachments')}
						<input
							type="file"
							multiple
							className="hidden"
							accept={ATTACHMENT_TYPES.join(',')}
							onChange={handleSelectAttachments}
						/>
					</label>
					<span className="text-small text-text-muted">
						{attachmentFiles.length > 0
							? t('screeningDetails.files.filesSelected', { count: attachmentFiles.length })
							: t('screeningDetails.files.noFileSelected')}
					</span>
				</div>

				{attachmentFiles.length > 0 && (
					<ul className="flex flex-col gap-1 text-small text-text-muted">
						{attachmentFiles.map((file, idx) => (
							<li key={`${file.name}-${idx}`} className="flex items-center justify-between gap-2">
								<span className="truncate">{file.name}</span>
								<button
									type="button"
									onClick={() => removePendingAttachment(idx)}
									className="text-danger underline shrink-0"
								>
									{t('screeningDetails.files.remove')}
								</button>
							</li>
						))}
					</ul>
				)}

				{uploadedAttachments.length > 0 && (
					<ul className="flex flex-col gap-2 mt-2">
						{uploadedAttachments.map((item) => (
							<li key={item.url} className="flex items-center justify-between gap-3 text-small p-2 border border-border rounded-md">
								<a
									href={item.url}
									target="_blank"
									rel="noreferrer"
									className="underline text-brand truncate"
								>
									{item.name}
								</a>
								<Button
									variant="danger"
									type="button"
									onClick={() => handleDelete('attachment', item.url)}
								>
									{t('screeningDetails.files.delete')}
								</Button>
							</li>
						))}
					</ul>
				)}
			</div>

			{progress !== null && (
				<div className="flex flex-col gap-1.5">
					<div className="flex items-center justify-between text-small text-text-muted">
						<span>{t('screeningDetails.files.uploading', { progress: clampedProgress })}</span>
						<span className="font-medium text-text tabular-nums">{clampedProgress}%</span>
					</div>
					<div
						role="progressbar"
						aria-valuenow={clampedProgress}
						aria-valuemin={0}
						aria-valuemax={100}
						className="w-full h-2.5 bg-border/60 rounded-full overflow-hidden"
					>
						<div
							className="h-full bg-brand transition-[width] duration-150 ease-out rounded-full"
							style={{ width: `${clampedProgress}%` }}
						/>
					</div>
				</div>
			)}

			{error && (
				<p className="py-2 px-3 rounded-md bg-danger/10 text-danger text-small font-bold text-center">
					{error}
				</p>
			)}

			<Button
				variant="admin"
				size="lg"
				type="button"
				onClick={handleUpload}
				disabled={(!posterFile && attachmentFiles.length === 0) || progress !== null}
			>
				{progress !== null
					? t('screeningDetails.files.uploading', { progress: clampedProgress })
					: t('screeningDetails.files.upload')}
			</Button>
		</section>
	)
}

export default ScreeningFilesManager
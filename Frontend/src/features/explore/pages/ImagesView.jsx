import React, { useEffect, useState } from 'react'
import { Download, ImageIcon, Loader2, Sparkles, Trash2 } from 'lucide-react'
import { generateImage, listImages, deleteImage } from '../service/explore.api'
import { PageShell, EmptyState, ImageTile, Lightbox } from '../components/ExploreUI'

const ASPECTS = [
  { id: 'square', label: 'Square', ratio: '1 / 1' },
  { id: 'portrait', label: 'Portrait', ratio: '832 / 1216' },
  { id: 'landscape', label: 'Landscape', ratio: '1216 / 832' },
]
const ratioOf = (img) => (img.width && img.height ? `${img.width} / ${img.height}` : '1 / 1')

export default function ImagesView() {
  const [prompt, setPrompt] = useState('')
  const [aspect, setAspect] = useState('square')
  const [images, setImages] = useState([])
  const [status, setStatus] = useState('loading')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null)

  useEffect(() => {
    listImages()
      .then((d) => { setImages(d.images || []); setStatus('ok') })
      .catch(() => setStatus('error'))
  }, [])

  const submit = async (e) => {
    e?.preventDefault()
    const p = prompt.trim()
    if (!p || busy) return
    setBusy(true)
    setError('')
    try {
      const { image } = await generateImage({ prompt: p, aspect })
      setImages((cur) => [image, ...cur])
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to generate image')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id) => {
    const before = images
    setImages((cur) => cur.filter((i) => i._id !== id))
    try { await deleteImage(id) } catch { setImages(before) }
  }

  return (
    <PageShell title="Images" subtitle="Describe a picture and generate it. Images are made by Pollinations (free).">
      <form
        onSubmit={submit}
        className="mb-8 rounded-2xl border border-[#E4DED2] dark:border-white/[0.06] bg-white dark:bg-[#1C1C1D] p-3"
      >
        <textarea
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) submit(e) }}
          rows={2}
          maxLength={1000}
          placeholder="A misty pine forest at sunrise, cinematic lighting…"
          className="hide-scrollbar block w-full resize-none bg-transparent px-2 py-1.5 text-[15.5px] leading-6 outline-none placeholder:text-[#9B958C] dark:placeholder:text-[#5F6064]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {ASPECTS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setAspect(a.id)}
              aria-pressed={aspect === a.id}
              className={`rounded-full px-3 py-1.5 text-[12.5px] transition-colors ${
                aspect === a.id
                  ? 'bg-[#EFEAF6] text-[#423368] dark:bg-[#2A2438] dark:text-[#B7A9E0]'
                  : 'text-[#6B6560] dark:text-[#9AA0A6] hover:bg-[#F1EDE6] dark:hover:bg-[#2B2B2D]'
              }`}
            >
              {a.label}
            </button>
          ))}
          <button
            type="submit"
            disabled={!prompt.trim() || busy}
            className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#1B1B1B] px-4 py-2 text-[13.5px] font-medium text-white hover:bg-[#423368] disabled:opacity-40 dark:bg-[#E8E6E3] dark:text-[#131314] dark:hover:bg-[#C9BCEB]"
          >
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            Generate
          </button>
        </div>
        {error && <p className="mt-2 px-2 text-[13px] text-[#E5484D]">{error}</p>}
      </form>

      {status === 'error' && <EmptyState icon={ImageIcon} title="Couldn’t load your images">Check that the backend is running.</EmptyState>}
      {status === 'ok' && !images.length && (
        <EmptyState icon={ImageIcon} title="No images yet">Your generations will show up here and in your Library.</EmptyState>
      )}

      <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 [&>*]:mb-4">
        {images.map((img) => (
          <div key={img._id} className="break-inside-avoid">
            <ImageTile src={img.url} alt={img.prompt} ratio={ratioOf(img)} onClick={() => setOpen({ url: img.url, caption: img.prompt })}>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-3 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                <p className="line-clamp-2 text-[12.5px] text-white">{img.prompt}</p>
                <div className="pointer-events-auto flex shrink-0 gap-1">
                  <a href={img.url} target="_blank" rel="noopener noreferrer" aria-label="Open full size" className="rounded-md p-1.5 text-white/90 hover:bg-white/15">
                    <Download size={15} />
                  </a>
                  <button type="button" onClick={() => remove(img._id)} aria-label="Delete image" className="rounded-md p-1.5 text-white/90 hover:bg-white/15">
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            </ImageTile>
          </div>
        ))}
      </div>

      <Lightbox item={open} onClose={() => setOpen(null)} />
    </PageShell>
  )
}

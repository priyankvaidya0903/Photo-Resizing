import { useMemo, useRef, useState } from 'react'
import JSZip from 'jszip'
import { saveAs } from 'file-saver'

const createImageBitmapFromFile = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      resolve({ image, url })
    }
    image.onerror = reject
    image.src = url
  })

const cropToSquare = async (file) => {
  const { image, url } = await createImageBitmapFromFile(file)
  const sourceWidth = image.naturalWidth
  const sourceHeight = image.naturalHeight
  const size = Math.min(sourceWidth, sourceHeight)
  const sourceX = Math.floor((sourceWidth - size) / 2)
  const sourceY = Math.floor((sourceHeight - size) / 2)

  const outputCanvas = document.createElement('canvas')
  outputCanvas.width = size
  outputCanvas.height = size
  const outputCtx = outputCanvas.getContext('2d')
  outputCtx.imageSmoothingEnabled = true
  outputCtx.imageSmoothingQuality = 'high'
  outputCtx.drawImage(image, sourceX, sourceY, size, size, 0, 0, size, size)

  const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
  const blob = await new Promise((resolve) =>
    outputCanvas.toBlob(resolve, mimeType, mimeType === 'image/jpeg' ? 1 : undefined),
  )

  return {
    id: `${file.name}-${file.lastModified}`,
    name: file.name.replace(/\.[^.]+$/, ''),
    originalName: file.name,
    originalWidth: sourceWidth,
    originalHeight: sourceHeight,
    width: outputCanvas.width,
    height: outputCanvas.height,
    originalPreviewUrl: url,
    previewUrl: URL.createObjectURL(blob),
    blob,
    mimeType,
  }
}

function App() {
  const inputRef = useRef(null)
  const [items, setItems] = useState([])
  const [isDragging, setIsDragging] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [isZipping, setIsZipping] = useState(false)

  const hasItems = items.length > 0

  const summary = useMemo(() => {
    if (!hasItems) return 'Upload product shots to batch-crop them into perfect 1:1 squares.'
    return `${items.length} image${items.length > 1 ? 's' : ''} processed`
  }, [hasItems, items.length])

  const processFiles = async (fileList) => {
    const imageFiles = Array.from(fileList).filter((file) => file.type.startsWith('image/'))
    if (!imageFiles.length) return

    setIsProcessing(true)
    try {
      const processed = await Promise.all(imageFiles.map(cropToSquare))
      setItems((current) => {
        current.forEach((item) => {
          URL.revokeObjectURL(item.originalPreviewUrl)
          URL.revokeObjectURL(item.previewUrl)
        })
        return processed
      })
    } finally {
      setIsProcessing(false)
    }
  }

  const onDrop = async (event) => {
    event.preventDefault()
    setIsDragging(false)
    await processFiles(event.dataTransfer.files)
  }

  const downloadAll = async () => {
    setIsZipping(true)
    try {
      const zip = new JSZip()
      items.forEach((item) => {
        const extension = item.mimeType === 'image/png' ? 'png' : 'jpg'
        zip.file(`${item.name}-square.${extension}`, item.blob)
      })
      const blob = await zip.generateAsync({ type: 'blob' })
      saveAs(blob, 'square-product-images.zip')
    } finally {
      setIsZipping(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50">
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-6 py-10 lg:px-10">
        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="mb-3 inline-flex rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.24em] text-cyan-300">
              Product image cropper
            </p>
            <h1 className="text-4xl font-semibold tracking-tight text-white">Batch crop to perfect squares</h1>
            <p className="mt-3 max-w-2xl text-sm text-slate-400">{summary}</p>
          </div>
          <button
            type="button"
            onClick={downloadAll}
            disabled={!hasItems || isZipping || isProcessing}
            className="inline-flex items-center justify-center rounded-2xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            {isZipping ? 'Creating ZIP...' : 'Download All (.ZIP)'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault()
            setIsDragging(true)
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          className={`group flex min-h-72 flex-col items-center justify-center rounded-3xl border border-dashed px-6 text-center transition ${
            isDragging
              ? 'border-cyan-300 bg-cyan-400/10 shadow-2xl shadow-cyan-500/10'
              : 'border-slate-700 bg-slate-900/80 hover:border-slate-500 hover:bg-slate-900'
          }`}
        >
          <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-xs uppercase tracking-[0.3em] text-slate-400">
            Drag & drop
          </div>
          <h2 className="mt-6 text-2xl font-semibold text-white">Drop multiple images here</h2>
          <p className="mt-3 max-w-xl text-sm text-slate-400">
            Every image is center-cropped to a true 1:1 square without stretching or distortion.
          </p>
          <span className="mt-8 rounded-2xl bg-cyan-400 px-5 py-3 text-sm font-semibold text-slate-950 transition group-hover:bg-cyan-300">
            {isProcessing ? 'Processing images...' : 'Choose files'}
          </span>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => processFiles(event.target.files)}
          />
        </button>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => (
            <article key={item.id} className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/80">
              <div className="grid gap-3 bg-[radial-gradient(circle_at_top,_rgba(34,211,238,0.12),_transparent_45%)] p-4 md:grid-cols-2">
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Before</div>
                  <div className="overflow-hidden rounded-2xl bg-slate-950/80 p-3">
                    <img src={item.originalPreviewUrl} alt={`Before ${item.originalName}`} className="h-56 w-full object-contain" />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">{item.originalWidth} × {item.originalHeight}</p>
                </div>
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300">After</div>
                  <div className="overflow-hidden rounded-2xl bg-slate-950/80 p-3 ring-1 ring-cyan-400/20">
                    <img src={item.previewUrl} alt={`After ${item.originalName}`} className="h-56 w-full object-contain" />
                  </div>
                  <p className="mt-2 text-xs text-slate-500">{item.width} × {item.height}</p>
                </div>
              </div>
              <div className="flex items-center justify-between gap-4 px-5 py-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{item.originalName}</p>
                  <p className="mt-1 text-xs text-slate-400">{item.width} × {item.height}</p>
                </div>
                <div className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
                  1:1 Square
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  )
}

export default App

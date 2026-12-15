import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  extract,
  FIXTURES_ENABLED_BY_ENV,
  getSyntheticPrescriptionFixture,
} from '../api'

const MAX_EDGE_PX = 1600
const JPEG_QUALITY = 0.85

async function downscaleToJpeg(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPEG, PNG, or WebP).')
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('Could not read this image. Please try a clear photo.')
  }

  try {
    const { width, height } = bitmap
    const scale = Math.min(1, MAX_EDGE_PX / Math.max(width, height))
    const targetWidth = Math.max(1, Math.round(width * scale))
    const targetHeight = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Could not prepare image preview.')
    }

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight)

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result)
          else reject(new Error('Could not prepare photo for reading.'))
        },
        'image/jpeg',
        JPEG_QUALITY,
      )
    })
  } finally {
    bitmap.close()
  }
}

export function Capture() {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement | null>(null)

  const [imageBlob, setImageBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!imageBlob) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(imageBlob)
    setPreviewUrl(url)
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [imageBlob])

  const processSelectedFile = async (file: File) => {
    setError(null)
    try {
      const blob = await downscaleToJpeg(file)
      setImageBlob(blob)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read image file.')
    }
  }

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    await processSelectedFile(file)
  }

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (!file) return
    await processSelectedFile(file)
  }

  const handleRetake = () => {
    setImageBlob(null)
    setError(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  const handleReadPrescription = async () => {
    if (!imageBlob || loading) return
    setLoading(true)
    setError(null)
    try {
      const extraction = await extract(imageBlob)
      navigate('/verify', {
        state: {
          extraction,
          imageBlob,
          manual: false,
        },
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read prescription.')
    } finally {
      setLoading(false)
    }
  }

  const handleManualEntryWithPhoto = () => {
    navigate('/verify', {
      state: {
        extraction: { drugs: [], needs_review: [], demoMode: false },
        imageBlob,
        manual: true,
      },
    })
  }

  const handleUseDemoFixture = () => {
    const extraction = getSyntheticPrescriptionFixture()
    navigate('/verify', {
      state: {
        extraction,
        imageBlob: null,
        manual: false,
      },
    })
  }

  return (
    <main className="page-container">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 className="page-title">Prescription intake</h1>
          {FIXTURES_ENABLED_BY_ENV && (
            <span className="pill-badge">Sample mode active</span>
          )}
        </div>
        <p className="page-subtitle">
          Capture a clear photo of the written prescription to prepare a wordless visual and spoken plan.
        </p>
      </div>

      <div className="capture-workspace">
        <section className="panel capture-primary-panel">
          <input
            ref={inputRef}
            id="prescription-file-input"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />

          {!previewUrl ? (
            <div
              className={`capture-dropzone ${dragging ? 'capture-dropzone--active' : ''}`}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <div className="capture-icon-ring" aria-hidden="true">
                <svg
                  width="36"
                  height="36"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#136F69"
                  strokeWidth="1.9"
                >
                  <path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
              </div>
              <div style={{ maxWidth: 380 }}>
                <h2 style={{ margin: '0 0 6px', fontSize: '1.1rem', fontWeight: 700 }}>
                  Photograph or upload prescription
                </h2>
                <p className="page-subtitle" style={{ fontSize: '0.9rem' }}>
                  Place the prescription flat in even light, then take a photo or drop an image file here.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => inputRef.current?.click()}
              >
                Take or upload photo
              </button>
            </div>
          ) : (
            <div>
              <div className="capture-preview-frame">
                <img
                  src={previewUrl}
                  alt="Captured prescription preview"
                  className="capture-preview-img"
                />
              </div>
              <div className="capture-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleRetake}
                  disabled={loading}
                >
                  Retake photo
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleReadPrescription}
                  disabled={loading}
                >
                  {loading ? 'Reading prescription...' : 'Read prescription'}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="error-box" role="alert">
              <div style={{ flex: '1 1 240px' }}>
                <strong>Could not read prescription:</strong> {error}
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {imageBlob && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleReadPrescription}
                    disabled={loading}
                  >
                    Retry
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleManualEntryWithPhoto}
                  disabled={loading}
                >
                  {imageBlob ? 'Enter manually with this photo' : 'Enter manually'}
                </button>
              </div>
            </div>
          )}
        </section>

        <aside className="capture-aside">
          <div className="panel">
            <h2 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 800 }}>
              Pharmacist checklist
            </h2>
            <ol className="capture-checklist">
              <li>
                <strong>Check every medicine</strong> against the original prescription before generating a plan.
              </li>
              <li>
                <strong>Confirm flagged doses</strong> and select the patient&apos;s spoken language.
              </li>
              <li>
                <strong>Apply matching stickers</strong> to each medicine packet before handing over the screen.
              </li>
            </ol>
            <div className="safety-banner" role="note" style={{ marginTop: 14, marginBottom: 0 }}>
              <span>An aid, not medical advice. Photos stay in memory only.</span>
            </div>
          </div>

          <div className="panel">
            <h2 style={{ margin: '0 0 10px', fontSize: '0.95rem', fontWeight: 700 }}>
              Other ways to start
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleManualEntryWithPhoto}
                disabled={loading}
              >
                {imageBlob ? 'Enter manually with this photo' : 'Enter prescription manually'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleUseDemoFixture}
                disabled={loading}
              >
                Load sample prescription
              </button>
            </div>
          </div>
        </aside>
      </div>
    </main>
  )
}

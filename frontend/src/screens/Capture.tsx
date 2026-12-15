import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError, extract, getReadback } from '../api'
import { toJpeg } from '../image.ts'
import type { LanguageCode, ReadbackResponse } from '../types'

interface CaptureProps {
  mode?: 'pharmacist' | 'patient'
  language?: LanguageCode
  onPatientReadback?: (readback: ReadbackResponse, extractionId: string) => void
}

export function Capture({
  mode = 'pharmacist',
  language,
  onPatientReadback,
}: CaptureProps) {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement | null>(null)

  const [imageBlob, setImageBlob] = useState<Blob | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [errorExtractionId, setErrorExtractionId] = useState<string | null>(null)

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
    setErrorExtractionId(null)
    try {
      // Demo mode finds its saved answer by the SHA-256 of the exact file, so send the original untouched.
      const blob = import.meta.env.VITE_DEMO_MODE === '1' ? file : await toJpeg(file)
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
    setErrorExtractionId(null)
    if (inputRef.current) inputRef.current.value = ''
  }

  const handleReadPrescription = async () => {
    if (!imageBlob || loading) return
    const selectedLanguage = language
    if (mode === 'patient' && !selectedLanguage) {
      setError('Choose a language before reading the prescription.')
      return
    }
    setLoading(true)
    setError(null)
    setErrorExtractionId(null)
    try {
      const extraction = await extract(imageBlob, mode)
      if (mode === 'pharmacist') {
        navigate('/verify', {
          state: {
            extraction,
            extractionId: extraction.extraction_id,
            imageBlob,
            manual: false,
          },
        })
      } else {
        if (!selectedLanguage) throw new Error('Choose a language before reading the prescription.')
        const readback = await getReadback(extraction.extraction_id, selectedLanguage)
        onPatientReadback?.(readback, extraction.extraction_id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read prescription.')
      if (mode === 'pharmacist' && err instanceof ApiError) {
        setErrorExtractionId(err.extractionId ?? null)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleManualEntryWithPhoto = () => {
    if (!errorExtractionId) return
    navigate('/verify', {
      state: {
        extractionId: errorExtractionId,
        imageBlob,
        manual: true,
      },
    })
  }

  return (
    <main className="page-container">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 className="page-title">
            {mode === 'pharmacist' ? 'Prescription intake' : 'Patient prescription readback'}
          </h1>
        </div>
        <p className="page-subtitle">
          {mode === 'pharmacist'
            ? 'Capture a clear photo for pharmacist review.'
            : 'Capture a clear photo to hear what was read. This does not create a medication plan.'}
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
                {mode === 'pharmacist' && errorExtractionId && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleManualEntryWithPhoto}
                    disabled={loading}
                  >
                    {imageBlob ? 'Enter manually with this photo' : 'Enter manually'}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>

        {mode === 'pharmacist' && (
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
                  disabled={loading || !errorExtractionId}
                >
                  {imageBlob ? 'Enter manually with this photo' : 'Enter prescription manually'}
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </main>
  )
}

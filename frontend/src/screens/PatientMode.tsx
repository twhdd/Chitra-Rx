import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getReadback } from '../api'
import { playSpokenAudio, stopSpokenAudio } from '../spokenAudio'
import { LANGUAGE_LABELS, type LanguageCode, type ReadbackResponse } from '../types'
import { Capture } from './Capture'

type PlaybackState = 'ready' | 'playing' | 'finished' | 'error'

/** "Tamil (தமிழ்)" -> the native name gets its own lang so a screen reader uses the right voice. */
function LanguageName({ code }: { code: LanguageCode }) {
  const match = /^(.*?) \((.+)\)$/.exec(LANGUAGE_LABELS[code])
  if (!match) return <>{LANGUAGE_LABELS[code]}</>
  return (
    <>
      {match[1]} <span lang={code}>({match[2]})</span>
    </>
  )
}

export default function PatientMode() {
  const [language, setLanguage] = useState<LanguageCode | null>(null)
  const [readback, setReadback] = useState<ReadbackResponse | null>(null)
  const [extractionId, setExtractionId] = useState<string | null>(null)
  const [playback, setPlayback] = useState<PlaybackState>('ready')
  const [error, setError] = useState<string | null>(null)
  const [captureKey, setCaptureKey] = useState(0)

  useEffect(() => () => stopSpokenAudio(), [])

  function receiveReadback(response: ReadbackResponse, id: string) {
    stopSpokenAudio()
    setReadback(response)
    setExtractionId(id)
    setPlayback(response.audio ? 'ready' : 'error')
    setError(response.audio ? null : 'Audio is not available. Please ask a pharmacist for help.')
  }

  function playReadback() {
    if (!readback?.audio) {
      setPlayback('error')
      setError('Audio is not available. Please ask a pharmacist for help.')
      return
    }
    setError(null)
    setPlayback('playing')
    playSpokenAudio(
      readback.audio,
      () => setPlayback('finished'),
      () => {
        setPlayback('error')
        setError('Readback audio could not be played. Please try again or ask a pharmacist for help.')
      },
    )
  }

  async function retryReadback() {
    if (!extractionId || !language) return
    stopSpokenAudio()
    setError(null)
    setPlayback('ready')
    try {
      receiveReadback(await getReadback(extractionId, language), extractionId)
    } catch (cause) {
      setPlayback('error')
      setError(cause instanceof Error ? cause.message : 'Readback could not be loaded.')
    }
  }

  function retakePhoto() {
    stopSpokenAudio()
    setReadback(null)
    setExtractionId(null)
    setPlayback('ready')
    setError(null)
    setCaptureKey((value) => value + 1)
  }

  if (!language) {
    return (
      <main className="page-container">
        <div className="page-header">
          <h1 className="page-title">Choose a language</h1>
          <p className="page-subtitle">The prescription will be read back, not turned into a plan.</p>
        </div>
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
            <button
              className="btn btn-primary btn-lg"
              key={code}
              onClick={() => setLanguage(code)}
              type="button"
            >
              <LanguageName code={code} />
            </button>
          ))}
          <Link className="btn btn-secondary" to="/">
            Back
          </Link>
        </div>
      </main>
    )
  }

  if (!readback) {
    return (
      <Capture
        key={captureKey}
        language={language}
        mode="patient"
        onPatientReadback={receiveReadback}
      />
    )
  }

  return (
    <main className="page-container">
      <div className="page-header">
        <h1 className="page-title">Prescription readback</h1>
        <p className="page-subtitle">
          The audio explains that a pharmacist has not checked this reading. It does not create a medication plan.
        </p>
      </div>
      <section className="panel" aria-live="polite">
        <div className="patient-readback-pictogram" aria-hidden="true">
          <svg width="72" height="72" viewBox="0 0 72 72" fill="none">
            <path d="M8 28h13l17-14v44L21 44H8V28Z" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
            <path d="M48 27c5 5 5 13 0 18M55 20c10 9 10 23 0 32" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </svg>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            className="btn btn-primary btn-lg"
            disabled={playback === 'playing' || !readback.audio}
            onClick={playReadback}
            type="button"
          >
            {playback === 'playing' ? 'Playing readback…' : 'Play readback and warning'}
          </button>
          {playback === 'error' && extractionId && (
            <button className="btn btn-secondary" onClick={retryReadback} type="button">
              Retry audio
            </button>
          )}
          <button className="btn btn-secondary" onClick={retakePhoto} type="button">
            Retake photo
          </button>
        </div>
        {error && <p className="error-box" role="alert">{error}</p>}
        {playback === 'finished' && (
          <p className="safety-banner" role="status">
            Ask a pharmacist before taking any medicine.
          </p>
        )}
      </section>
      <Link className="btn btn-secondary" to="/">
        Exit Patient Mode
      </Link>
    </main>
  )
}

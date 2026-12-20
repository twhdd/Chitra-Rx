import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { getPlan } from '../api.ts'
import { AsNeededIcon } from '../components/icons/AsNeededIcon.tsx'
import { DaysRow } from '../components/icons/DaysRow.tsx'
import { DoseDots } from '../components/icons/DoseDots.tsx'
import { FoodIcon } from '../components/icons/FoodIcon.tsx'
import { FormIcon } from '../components/icons/FormIcon.tsx'
import { Marker } from '../components/icons/Marker.tsx'
import { SlotIcon } from '../components/icons/SlotIcon.tsx'
import { playAsNeeded, playMorning, playNight, playNoon, stopChime } from '../sounds.ts'
import { PLAN_LABELS, PLAN_STATE_LABELS } from '../planLabels.ts'
import { PLAN_SLOTS, type Plan, type PlanSlot } from '../types.ts'
import { parseVerifiedPlan } from '../validation'

type LoadState =
  | { id: string; kind: 'loading' }
  | { id: string; kind: 'error' }
  | { id: string; kind: 'ready'; plan: Plan }

type PlaybackSlot = PlanSlot | 'as_needed'

const SLOT_CHIMES = {
  morning: playMorning,
  noon: playNoon,
  night: playNight,
  as_needed: playAsNeeded,
} satisfies Record<PlaybackSlot, () => Promise<boolean>>

export default function PlanScreen() {
  const { id } = useParams()
  const [state, setState] = useState<LoadState>({ id: '', kind: 'loading' })
  const visibleState: LoadState = !id
    ? { id: '', kind: 'error' }
    : state.id === id
      ? state
      : { id, kind: 'loading' }
  const [activeSlot, setActiveSlot] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const chimeTimerRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false
    const cleanup = () => {
      cancelled = true
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      if (chimeTimerRef.current !== null) {
        window.clearTimeout(chimeTimerRef.current)
        chimeTimerRef.current = null
      }
      stopChime()
    }

    if (!id) {
      console.error('Cannot load patient plan without a plan identifier')
      return cleanup
    }

    getPlan(id)
      .then((response) => {
        const plan = parseVerifiedPlan(response, id)
        if (!cancelled) setState({ id, kind: 'ready', plan })
      })
      .catch((error: unknown) => {
        console.error('Could not load a supported verified patient plan', error)
        if (!cancelled) setState({ id, kind: 'error' })
      })

    return cleanup
  }, [id])

  function clearPlayback() {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
    }
    if (chimeTimerRef.current !== null) {
      window.clearTimeout(chimeTimerRef.current)
      chimeTimerRef.current = null
    }
    stopChime()
    setActiveSlot(null)
  }

  function playSlot(medicineIndex: number, slot: PlaybackSlot, path: string | null) {
    clearPlayback()
    const activeId = `${id}-${medicineIndex}-${slot}`

    function playChime() {
      setActiveSlot(activeId)
      const timer = window.setTimeout(() => {
        chimeTimerRef.current = null
        setActiveSlot((current) => (current === activeId ? null : current))
      }, 1250)
      chimeTimerRef.current = timer
      void SLOT_CHIMES[slot]().then((scheduled) => {
        if (!scheduled && chimeTimerRef.current === timer) {
          window.clearTimeout(timer)
          chimeTimerRef.current = null
          setActiveSlot((current) => (current === activeId ? null : current))
        }
      })
    }

    if (!path) {
      playChime()
      return
    }

    const audio = new Audio(`/api${path}`)
    audioRef.current = audio
    setActiveSlot(activeId)

    const finish = () => {
      if (audioRef.current !== audio) return
      audioRef.current = null
      setActiveSlot((current) => (current === activeId ? null : current))
    }
    const fallback = () => {
      if (audioRef.current !== audio) return
      audio.pause()
      audioRef.current = null
      playChime()
    }

    audio.addEventListener('ended', finish, { once: true })
    audio.addEventListener('error', fallback, { once: true })
    void audio.play().catch(fallback)
  }

  if (visibleState.kind === 'loading') {
    return (
      <main data-testid="patient-plan" style={page}>
        <div role="status" aria-label={PLAN_STATE_LABELS.loading} lang="en" style={stateBox}>
          <LoadingPictogram />
        </div>
      </main>
    )
  }
  if (visibleState.kind === 'error') {
    return (
      <main data-testid="patient-plan" style={page}>
        <div role="alert" aria-label={PLAN_STATE_LABELS.error} lang="en" style={stateBox}>
          <ErrorPictogram />
        </div>
      </main>
    )
  }
  return <PlanView plan={visibleState.plan} activeSlot={activeSlot} onPlaySlot={playSlot} />
}

export function PlanView({
  plan,
  activeSlot,
  onPlaySlot,
}: {
  plan: Plan
  activeSlot: string | null
  onPlaySlot: (medicineIndex: number, slot: PlaybackSlot, path: string | null) => void
}) {
  const labels = PLAN_LABELS[plan.language]
  return (
    <main data-testid="patient-plan" lang={plan.language} aria-label={labels.plan} style={page}>
      {plan.drugs.map((drug, index) => (
          <article key={`${drug.marker_colour}-${drug.marker_shape}`} style={card}>
            <header style={medicineHeader}>
              <Marker shape={drug.marker_shape} colour={drug.marker_colour} size={40} />
              <FormIcon form={drug.form} size={38} />
              <FoodIcon food={drug.food} size={34} />
            </header>

            {drug.as_needed ? (
              <button
                type="button"
                aria-label={labels.as_needed}
                onClick={() => onPlaySlot(index, 'as_needed', drug.audio.as_needed ?? null)}
                style={{ ...slotButton, ...(activeSlot === `${plan.plan_id}-${index}-as_needed` ? activeRing : {}) }}
              >
                <AsNeededIcon size={48} />
              </button>
            ) : (
              <div style={slotGrid}>
                {PLAN_SLOTS.map((slot) => {
                  const dose = drug.slots?.[slot] ?? 0
                  const isActive = activeSlot === `${plan.plan_id}-${index}-${slot}`
                  const content = (
                    <>
                      <SlotIcon slot={slot} size={30} />
                      <span style={doseDisplay}>
                        {dose > 0 ? <DoseDots dose={dose} size={26} /> : <EmptyDosePictogram />}
                      </span>
                    </>
                  )

                  return dose > 0 ? (
                    <button
                      key={slot}
                      type="button"
                      aria-label={labels[slot]}
                      onClick={() => onPlaySlot(index, slot, drug.audio[slot])}
                      style={{ ...slotButton, ...(isActive ? activeRing : {}) }}
                    >
                      {content}
                    </button>
                  ) : (
                    <div key={slot} aria-hidden="true" style={emptySlot}>
                      {content}
                    </div>
                  )
                })}
              </div>
            )}

            {drug.days !== null && (
              <div style={daysDisplay}>
                <DaysRow days={drug.days} size={216} />
              </div>
            )}
          </article>
      ))}
    </main>
  )
}

function LoadingPictogram() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="18" stroke="#aeb6b2" strokeWidth="5" />
      <path d="M24 6A18 18 0 0 1 42 24" stroke="#141917" strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}

function ErrorPictogram() {
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true">
      <path d="M28 4L53 49H3L28 4Z" fill="#fff" stroke="#141917" strokeWidth="4" strokeLinejoin="round" />
      <path d="M28 18V32" stroke="#141917" strokeWidth="5" strokeLinecap="round" />
      <circle cx="28" cy="40" r="2.8" fill="#141917" />
    </svg>
  )
}

function EmptyDosePictogram() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
      <circle cx="13" cy="13" r="5" fill="#141917" fillOpacity="0.16" />
    </svg>
  )
}

const page = {
  boxSizing: 'border-box' as const,
  width: '100%',
  maxWidth: 420,
  minHeight: '100dvh',
  margin: '0 auto',
  padding: 12,
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 12,
  background: 'var(--patient-page-bg)',
}

const card = {
  boxSizing: 'border-box' as const,
  width: '100%',
  padding: 12,
  display: 'flex',
  flexDirection: 'column' as const,
  gap: 10,
  border: '2px solid var(--patient-card-border)',
  borderRadius: 12,
  background: '#fff',
  boxShadow: 'var(--patient-card-shadow)',
}

const stateBox = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '60dvh',
}

const medicineHeader = {
  minHeight: 44,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  borderBottom: '1px solid var(--patient-divider)',
  paddingBottom: 8,
}

const slotGrid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
  gap: 8,
}

const slotButton = {
  boxSizing: 'border-box' as const,
  minWidth: 48,
  minHeight: 76,
  padding: 4,
  display: 'flex',
  flexDirection: 'column' as const,
  alignItems: 'center',
  justifyContent: 'center',
  gap: 2,
  border: '1px solid var(--patient-control-border)',
  borderRadius: 10,
  background: '#fff',
  color: 'var(--patient-ink)',
  cursor: 'pointer',
}

const emptySlot = {
  ...slotButton,
  opacity: 0.3,
  borderColor: 'var(--patient-control-border-faint)',
}

const activeRing = {
  outline: '4px solid var(--patient-active)',
  outlineOffset: 1,
  boxShadow: '0 0 0 2px #fff, 0 0 0 6px var(--patient-active-halo)',
}

const doseDisplay = {
  height: 28,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
}

const daysDisplay = {
  minHeight: 30,
  display: 'flex',
  justifyContent: 'center',
  overflow: 'hidden' as const,
}

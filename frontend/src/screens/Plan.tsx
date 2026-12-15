import { useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { getPlan, type PlanResult } from '../api'
import { AsNeededIcon } from '../components/icons/AsNeededIcon'
import { DaysRow } from '../components/icons/DaysRow'
import { DoseDots } from '../components/icons/DoseDots'
import { FoodIcon } from '../components/icons/FoodIcon'
import { FormIcon } from '../components/icons/FormIcon'
import { Marker } from '../components/icons/Marker'
import {
  PatientAudioUnavailableIcon,
  PatientErrorIcon,
  PatientSoundWaveIcon,
  PatientSpinnerIcon,
} from '../components/icons/PatientStatusIcons'
import { SlotIcon } from '../components/icons/SlotIcon'
import { playSpokenClip, stopActiveAudio } from '../sounds'
import type { SlotKey } from '../types'

const SLOT_ORDER: readonly SlotKey[] = ['morning', 'noon', 'night']

export function Plan() {
  const { id = 'demo' } = useParams<{ id: string }>()
  const location = useLocation()
  const statePlan = (location.state as { plan?: PlanResult } | null)?.plan ?? null

  const [plan, setPlan] = useState<PlanResult | null>(statePlan)
  const [loading, setLoading] = useState(!statePlan)
  const [hasError, setHasError] = useState(false)
  const [playingKey, setPlayingKey] = useState<string | null>(null)
  const [unavailableKeys, setUnavailableKeys] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (statePlan && statePlan.plan_id === id) return
    let active = true
    setLoading(true)
    setHasError(false)
    getPlan(id)
      .then((res) => {
        if (active) setPlan(res)
      })
      .catch(() => {
        if (active) setHasError(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
      stopActiveAudio()
    }
  }, [id, statePlan])

  useEffect(() => {
    return () => {
      stopActiveAudio()
    }
  }, [])

  const handlePlaySlot = (key: string, audioPath: string | null | undefined) => {
    if (!audioPath) {
      stopActiveAudio()
      setPlayingKey(null)
      setUnavailableKeys((prev) => ({ ...prev, [key]: true }))
      return
    }

    setPlayingKey(key)
    playSpokenClip(audioPath, {
      onEnd: () => {
        setPlayingKey((current) => (current === key ? null : current))
      },
      onUnavailable: () => {
        setPlayingKey((current) => (current === key ? null : current))
        setUnavailableKeys((prev) => ({ ...prev, [key]: true }))
      },
    })
  }

  return (
    <main className="patient-plan-root" data-testid="patient-plan">
      {loading && (
        <div className="patient-center-state">
          <PatientSpinnerIcon size={68} />
        </div>
      )}

      {!loading && (hasError || !plan) && (
        <div className="patient-center-state">
          <PatientErrorIcon size={84} />
        </div>
      )}

      {!loading && !hasError && plan && (
        <div className="patient-cards">
          {plan.drugs.map((drug, drugIdx) => (
            <section key={drugIdx} className="patient-card">
              <div className="patient-card-top">
                <div className="patient-card-top-left">
                  <Marker
                    shape={drug.marker_shape}
                    colour={drug.marker_colour}
                    size={56}
                  />
                  <FormIcon form={drug.form} size={48} />
                </div>
                <FoodIcon food={drug.food} size={64} />
              </div>

              {drug.as_needed ? (
                (() => {
                  const key = `${drugIdx}-sos`
                  const sosAudio =
                    drug.audio.morning || drug.audio.noon || drug.audio.night
                  const isPlaying = playingKey === key
                  const isUnavailable = !sosAudio || Boolean(unavailableKeys[key])
                  return (
                    <button
                      type="button"
                      aria-label="Play as needed medicine audio"
                      className={`patient-as-needed-btn ${
                        isPlaying ? 'patient-as-needed-btn--playing' : ''
                      }`}
                      onClick={() => handlePlaySlot(key, sosAudio)}
                    >
                      <AsNeededIcon size={68} />
                      <span className="patient-audio-pill">
                        {isUnavailable ? (
                          <PatientAudioUnavailableIcon size={24} />
                        ) : (
                          <PatientSoundWaveIcon size={24} />
                        )}
                      </span>
                    </button>
                  )
                })()
              ) : (
                <div className="patient-slots-grid">
                  {SLOT_ORDER.map((slot) => {
                    const dose = drug.slots[slot]
                    const key = `${drugIdx}-${slot}`
                    if (dose <= 0) {
                      return (
                        <div key={slot} className="patient-slot-empty">
                          <SlotIcon slot={slot} size={38} />
                          <DoseDots count={0} size={22} />
                        </div>
                      )
                    }

                    const audioPath = drug.audio[slot]
                    const isPlaying = playingKey === key
                    const isUnavailable = !audioPath || Boolean(unavailableKeys[key])

                    return (
                      <button
                        key={slot}
                        type="button"
                        aria-label={`Play ${slot} dose audio`}
                        className={`patient-slot-btn ${
                          isPlaying ? 'patient-slot-btn--playing' : ''
                        } ${isUnavailable ? 'patient-slot-btn--audio-unavailable' : ''}`}
                        onClick={() => handlePlaySlot(key, audioPath)}
                      >
                        <SlotIcon slot={slot} size={42} />
                        <DoseDots count={dose} size={24} />
                        <span className="patient-audio-pill">
                          {isUnavailable ? (
                            <PatientAudioUnavailableIcon size={22} />
                          ) : (
                            <PatientSoundWaveIcon size={22} />
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              {drug.days !== null && drug.days > 0 && (
                <div className="patient-days-row">
                  <DaysRow days={drug.days} />
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  )
}

import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { getPlan, type PlanResult } from '../api'
import { FormIcon } from '../components/icons/FormIcon'
import { Marker } from '../components/icons/Marker'

interface MarkerKeyLocationState {
  plan?: PlanResult
  removedNotes?: string[]
}

export function MarkerKey() {
  const { id = 'demo' } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const locState = (location.state as MarkerKeyLocationState | null) ?? null
  const statePlan = locState?.plan ?? null

  const [plan, setPlan] = useState<PlanResult | null>(statePlan)
  const [loading, setLoading] = useState(!statePlan)
  const [error, setError] = useState<string | null>(null)
  const [appliedMarkers, setAppliedMarkers] = useState<Record<number, boolean>>({})

  useEffect(() => {
    if (statePlan && statePlan.plan_id === id) return
    let active = true
    setLoading(true)
    setError(null)
    getPlan(id)
      .then((res) => {
        if (active) setPlan(res)
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load packet matching key.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, statePlan])

  const appliedCount = plan
    ? plan.drugs.filter((_, idx) => Boolean(appliedMarkers[idx])).length
    : 0
  const allStickersApplied = Boolean(plan) && appliedCount === plan!.drugs.length

  const hasMissingAudio =
    Boolean(plan) &&
    plan!.drugs.some((d) => {
      if (d.as_needed) {
        return !d.audio.morning && !d.audio.noon && !d.audio.night
      }
      if (!d.slots) return true
      return (
        (d.slots.morning > 0 && !d.audio.morning) ||
        (d.slots.noon > 0 && !d.audio.noon) ||
        (d.slots.night > 0 && !d.audio.night)
      )
    })

  return (
    <main className="page-container">
      <div className="page-header no-print">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 className="page-title">Match medicine packets</h1>
        </div>
        <p className="page-subtitle">
          Place the matching colour and shape sticker on each physical medicine packet, then confirm each card before handing the screen to the patient.
        </p>
      </div>

      {loading && (
        <div className="panel">
          <p style={{ margin: 0 }}>Loading packet matching key...</p>
        </div>
      )}

      {error && (
        <div className="error-box" role="alert">
          <span>{error}</span>
          <Link to="/" className="btn btn-secondary btn-sm">
            Back to capture
          </Link>
        </div>
      )}

      {plan && (
        <>
          {hasMissingAudio && (
            <div className="safety-banner no-print" role="status">
              <span>
                Spoken audio clips are unavailable for one or more doses. The patient screen will show a non-text audio-unavailable symbol.
              </span>
            </div>
          )}

          {locState?.removedNotes && locState.removedNotes.length > 0 && (
            <div className="error-box no-print" style={{ marginBottom: 16 }} role="status">
              <div>
                <strong>Excluded from picture plan:</strong> {locState.removedNotes.join(' ')}
              </div>
            </div>
          )}

          {/* Interactive physical packet-matching cards (screen) */}
          <div className="match-cards-grid no-print">
            {plan.drugs.map((drug, idx) => {
              const checked = Boolean(appliedMarkers[idx])
              return (
                <article
                  key={idx}
                  className={`match-card ${checked ? 'match-card--applied' : ''}`}
                >
                  <div className="match-card-sticker">
                    <Marker
                      shape={drug.marker_shape}
                      colour={drug.marker_colour}
                      size={56}
                    />
                    <div>
                      <div className="match-card-shape">
                        {drug.marker_colour} {drug.marker_shape}
                      </div>
                      <div className="match-card-sub">Packet sticker #{idx + 1}</div>
                    </div>
                  </div>

                  <div className="match-card-med">
                    <FormIcon form={drug.form} size={34} />
                    <div>
                      <div className="match-card-name">{drug.name}</div>
                      <div className="match-card-meta tabular">
                        {drug.strength || '—'} · {drug.form}
                      </div>
                    </div>
                  </div>

                  <div className="match-card-schedule tabular mono">
                    {drug.as_needed
                      ? 'As needed (caregiver guided)'
                      : drug.slots
                        ? `${drug.slots.morning} – ${drug.slots.noon} – ${drug.slots.night} · ${drug.days ?? '—'} days`
                        : 'Schedule unavailable'}
                  </div>

                  <label className="match-card-check">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setAppliedMarkers((prev) => ({
                          ...prev,
                          [idx]: e.target.checked,
                        }))
                      }
                    />
                    <span>Sticker applied to packet</span>
                  </label>
                </article>
              )
            })}
          </div>

          {/* Action bar */}
          <div className="panel no-print" style={{ marginTop: 20 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div className="tabular" style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                  {appliedCount} of {plan.drugs.length} packets matched
                </div>
                {!allStickersApplied && (
                  <p className="block-reason" style={{ marginTop: 4 }} role="status">
                    Confirm every packet sticker above before opening the wordless patient plan.
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => window.print()}
                >
                  Print sticker sheet
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!allStickersApplied}
                  onClick={() =>
                    navigate(`/plan/${plan.plan_id}`, { state: { plan } })
                  }
                >
                  Open wordless patient plan
                </button>
                <Link to="/" className="btn btn-secondary">
                  New prescription
                </Link>
              </div>
            </div>
          </div>

          {/* Dedicated print-optimized sticker table (visible when printing) */}
          <section className="panel print-only-sheet">
            <h2 style={{ margin: '0 0 4px', fontSize: '1.15rem', fontWeight: 800 }}>
              Chitra Rx — Packet Marker Key
            </h2>
            <p className="mono" style={{ margin: '0 0 12px', fontSize: '0.85rem' }}>
              Plan {plan.plan_id} · Language {plan.language.toUpperCase()}
            </p>
            <table className="key-table">
              <thead>
                <tr>
                  <th>Marker</th>
                  <th>Shape / Colour</th>
                  <th>Medicine</th>
                  <th>Strength</th>
                  <th>Schedule</th>
                </tr>
              </thead>
              <tbody>
                {plan.drugs.map((drug, idx) => (
                  <tr key={idx}>
                    <td>
                      <Marker
                        shape={drug.marker_shape}
                        colour={drug.marker_colour}
                        size={40}
                      />
                    </td>
                    <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                      {drug.marker_colour} {drug.marker_shape}
                    </td>
                    <td style={{ fontWeight: 700 }}>{drug.name}</td>
                    <td className="tabular">{drug.strength || '—'}</td>
                    <td className="tabular mono">
                      {drug.as_needed
                        ? 'As needed (caregiver)'
                        : drug.slots
                          ? `${drug.slots.morning}-${drug.slots.noon}-${drug.slots.night} (${drug.days ?? '—'}d)`
                          : 'Schedule unavailable'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </main>
  )
}

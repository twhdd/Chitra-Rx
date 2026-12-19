import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { createPlan, type ExtractionResult } from '../api'
import {
  DOSE_STEPS,
  FOOD_OPTIONS,
  FORM_OPTIONS,
  LANGUAGE_LABELS,
  type Drug,
  type ExtractedDrug,
  type FlagType,
  type FoodType,
  type FormType,
  type LanguageCode,
  type SlotKey,
} from '../types'

type ReviewFieldKey = 'name' | 'strength' | 'form' | 'slots' | 'food' | 'days' | 'row'

interface VerifyLocationState {
  extraction?: ExtractionResult
  extractionId?: string
  imageBlob?: Blob | null
  manual?: boolean
}

interface EditableDrugState {
  id: string
  name: string
  strength: string
  strengthRequired: boolean
  form: FormType | ''
  sig_text: string | null
  sourceSigText: string | null
  slots: {
    morning: number | null
    noon: number | null
    night: number | null
  }
  food: FoodType | ''
  days: number | null
  as_needed: boolean
  flags: FlagType[]
  sourceFlags: FlagType[]
  notes: string
  confidence?: ExtractedDrug['confidence']
  flaggedFields: Set<ReviewFieldKey>
  confirmedFields: Set<ReviewFieldKey>
  rowConfirmed: boolean
  qidAcknowledged: boolean
  hasEdits: boolean
}

let nextRowSeq = 1
function makeRowId(): string {
  nextRowSeq += 1
  return `rx-row-${Date.now().toString(36)}-${nextRowSeq}`
}

function createEmptyManualRow(): EditableDrugState {
  return {
    id: makeRowId(),
    name: '',
    strength: '',
    strengthRequired: false,
    form: '',
    sig_text: null,
    sourceSigText: null,
    slots: { morning: null, noon: null, night: null },
    food: '',
    days: null,
    as_needed: false,
    flags: [],
    sourceFlags: [],
    notes: '',
    flaggedFields: new Set(),
    confirmedFields: new Set(),
    rowConfirmed: false,
    qidAcknowledged: false,
    hasEdits: false,
  }
}

function requireDose(value: number | null, medicine: string, slot: SlotKey): number {
  if (value === null) {
    throw new Error(`Resolve the ${slot} dose for "${medicine}" before submitting.`)
  }
  return value
}

function hasOriginalFlag(row: EditableDrugState, flag: FlagType): boolean {
  if (row.sourceFlags.includes(flag)) return true
  const sig = row.sourceSigText ?? ''
  const token =
    flag === 'qid' ? /\bQID\b/i : flag === 'stat' ? /\bSTAT\b/i : /\b(?:SOS|PRN)\b/i
  return token.test(sig)
}

function buildInitialRows(extraction: ExtractionResult): {
  rows: EditableDrugState[]
  unrecognizedPaths: string[]
} {
  const recognizedPerRow = new Map<number, Set<ReviewFieldKey>>()
  const unrecognizedPaths: string[] = []

  for (const path of extraction.needs_review) {
    const m = /^drugs\[(\d+)\](?:\.(name|form|slots|food|days))?$/.exec(path)
    if (!m) {
      unrecognizedPaths.push(path)
      continue
    }
    const idx = Number(m[1])
    if (idx < 0 || idx >= extraction.drugs.length) {
      unrecognizedPaths.push(path)
      continue
    }
    const field = (m[2] as ReviewFieldKey | undefined) ?? 'row'
    const set = recognizedPerRow.get(idx) ?? new Set<ReviewFieldKey>()
    set.add(field)
    recognizedPerRow.set(idx, set)
  }

  const rows: EditableDrugState[] = extraction.drugs.map((drug, idx) => {
    const flaggedFields = new Set<ReviewFieldKey>(recognizedPerRow.get(idx) ?? [])
    if (drug.strength !== null) flaggedFields.add('strength')
    // Flag confidence < 0.8 even if omitted from needs_review
    if (drug.confidence) {
      if (typeof drug.confidence.name === 'number' && drug.confidence.name < 0.8) {
        flaggedFields.add('name')
      }
      if (typeof drug.confidence.slots === 'number' && drug.confidence.slots < 0.8) {
        flaggedFields.add('slots')
      }
      if (typeof drug.confidence.food === 'number' && drug.confidence.food < 0.8) {
        flaggedFields.add('food')
      }
      if (typeof drug.confidence.days === 'number' && drug.confidence.days < 0.8) {
        flaggedFields.add('days')
      }
    }

    return {
      id: makeRowId(),
      name: drug.name ?? '',
      strength: drug.strength ?? '',
      strengthRequired: drug.strength !== null,
      form: drug.form ?? '',
      sig_text: drug.sig_text,
      sourceSigText: drug.sig_text,
      slots: drug.slots
        ? { ...drug.slots }
        : { morning: null, noon: null, night: null },
      food: drug.food ?? '',
      days: drug.days,
      as_needed: drug.as_needed,
      flags: [...drug.flags],
      sourceFlags: [...drug.flags],
      notes: drug.notes,
      confidence: drug.confidence,
      flaggedFields,
      confirmedFields: new Set<ReviewFieldKey>(),
      rowConfirmed: false,
      qidAcknowledged: false,
      hasEdits: false,
    }
  })

  return { rows, unrecognizedPaths }
}

export function Verify() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = (location.state as VerifyLocationState | null) ?? null

  const initialData = useMemo(() => {
    if (!state?.extraction) return null
    return buildInitialRows(state.extraction)
  }, [state])

  const [rows, setRows] = useState<EditableDrugState[]>(
    () => initialData?.rows ?? [],
  )
  const unrecognizedPaths = useMemo(
    () => initialData?.unrecognizedPaths ?? [],
    [initialData],
  )
  const [unrecognizedAck, setUnrecognizedAck] = useState(false)
  const [language, setLanguage] = useState<LanguageCode | ''>('ta')
  const [zoom, setZoom] = useState(1)
  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [removedNotes, setRemovedNotes] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [addLimitNotice, setAddLimitNotice] = useState<string | null>(null)

  const submitLockRef = useRef(false)
  const rowRefs = useRef<Record<string, HTMLElement | null>>({})

  useEffect(() => {
    const blob = state?.imageBlob
    if (!blob) {
      setPhotoUrl(null)
      return
    }
    const url = URL.createObjectURL(blob)
    setPhotoUrl(url)
    return () => {
      URL.revokeObjectURL(url)
    }
  }, [state?.imageBlob])

  const blockReason = useMemo(() => {
    if (!state?.extractionId) {
      return 'This extraction has no server ID, so a confirmed plan cannot be created.'
    }
    if (!language) {
      return 'Select a spoken voice language for the patient plan.'
    }
    if (unrecognizedPaths.length > 0 && !unrecognizedAck) {
      return 'Acknowledge the unrecognized review flags before generating the plan.'
    }
    if (rows.length === 0) {
      return 'Add at least one medicine before generating a plan.'
    }
    if (rows.length > 5) {
      return 'A maximum of 5 medicines is supported per plan.'
    }
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i]
      const label = r.name.trim() || `Medicine #${i + 1}`

      if (hasOriginalFlag(r, 'qid') || hasOriginalFlag(r, 'stat')) {
        return `Remove "${label}" (QID and STAT medicines cannot enter a confirmed plan).`
      }
      if (hasOriginalFlag(r, 'sos') && !r.as_needed) {
        return `Keep "${label}" as an as-needed medicine or remove it from the plan.`
      }
      if (!r.name.trim()) {
        return `Enter a medicine name for #${i + 1}.`
      }
      if (r.strengthRequired && !r.strength.trim()) {
        return `Resolve the prescribed strength for "${label}".`
      }
      if (!r.form) {
        return `Select a dosage form for "${label}".`
      }
      if (!r.food) {
        return `Select a food relation for "${label}".`
      }
      if (!r.as_needed) {
        if (
          r.slots.morning === null ||
          r.slots.noon === null ||
          r.slots.night === null
        ) {
          return `Set morning, noon, and night counts (use 0 for none) for "${label}".`
        }
        const total = r.slots.morning + r.slots.noon + r.slots.night
        if (total <= 0) {
          return `Set at least one non-zero dose slot for "${label}" or mark it as needed.`
        }
        if (r.days === null || r.days <= 0) {
          return `Enter number of days for "${label}".`
        }
      }
      for (const f of r.flaggedFields) {
        if (!r.confirmedFields.has(f)) {
          return `Confirm all flagged yellow fields for "${label}".`
        }
      }
      if (!r.rowConfirmed) {
        return `Confirm medicine row "${label}" after checking against the prescription.`
      }
    }
    return null
  }, [language, unrecognizedPaths, unrecognizedAck, rows, state?.extractionId])

  // Redirect back to Capture if refreshed without an in-memory draft
  if (!state?.extractionId) {
    return <Navigate to="/" replace />
  }

  const updateRow = (
    rowId: string,
    updater: (row: EditableDrugState) => EditableDrugState,
  ) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? updater(r) : r)))
  }

  const invalidateFieldAndRow = (
    row: EditableDrugState,
    field?: ReviewFieldKey | ReviewFieldKey[],
  ): Pick<EditableDrugState, 'confirmedFields' | 'rowConfirmed' | 'hasEdits'> => {
    const nextConfirmed = new Set(row.confirmedFields)
    if (Array.isArray(field)) field.forEach((value) => nextConfirmed.delete(value))
    else if (field) nextConfirmed.delete(field)
    nextConfirmed.delete('row')
    return { confirmedFields: nextConfirmed, rowConfirmed: false, hasEdits: true }
  }

  const toggleFieldConfirm = (
    rowId: string,
    field: ReviewFieldKey,
    checked: boolean,
  ) => {
    updateRow(rowId, (row) => {
      const next = new Set(row.confirmedFields)
      if (checked) next.add(field)
      else next.delete(field)
      return { ...row, confirmedFields: next }
    })
  }

  const removeRow = (rowId: string) => {
    const target = rows.find((r) => r.id === rowId)
    if (target && (hasOriginalFlag(target, 'qid') || hasOriginalFlag(target, 'stat'))) {
      setRemovedNotes((prev) => [
        ...prev,
        `Removed ${hasOriginalFlag(target, 'qid') ? 'QID' : 'STAT'} medicine "${target.name || 'Unnamed'}" — pharmacist acknowledged in-person counseling.`,
      ])
    } else if (target?.name.trim()) {
      setRemovedNotes((prev) => [...prev, `Removed "${target.name.trim()}" from plan.`])
    }
    setRows((prev) => prev.filter((r) => r.id !== rowId))
    setAddLimitNotice(null)
  }

  const handleAddDrug = () => {
    if (rows.length >= 5) {
      setAddLimitNotice('Maximum 5 medicines allowed per plan.')
      return
    }
    setAddLimitNotice(null)
    setRows((prev) => [...prev, createEmptyManualRow()])
  }

  const confirmedCount = rows.filter((r) => {
    if (hasOriginalFlag(r, 'qid') || hasOriginalFlag(r, 'stat')) return false
    for (const f of r.flaggedFields) {
      if (!r.confirmedFields.has(f)) return false
    }
    return r.rowConfirmed
  }).length

  const jumpToNextUnconfirmed = () => {
    const target = rows.find((r) => {
      if (hasOriginalFlag(r, 'qid') || hasOriginalFlag(r, 'stat')) return true
      for (const f of r.flaggedFields) {
        if (!r.confirmedFields.has(f)) return true
      }
      return !r.rowConfirmed
    })
    if (target && rowRefs.current[target.id]) {
      rowRefs.current[target.id]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  const handleGenerateKey = async () => {
    if (blockReason || submitting || submitLockRef.current || !language || !state.extractionId) return
    submitLockRef.current = true
    setSubmitting(true)
    setSubmitError(null)

    try {
      const confirmedDrugs: Drug[] = rows.map((r) => {
        const slots = r.as_needed
          ? null
          : {
              morning: requireDose(r.slots.morning, r.name, 'morning'),
              noon: requireDose(r.slots.noon, r.name, 'noon'),
              night: requireDose(r.slots.night, r.name, 'night'),
            }
        return {
          name: r.name.trim(),
          strength: r.strength.trim() || null,
          form: r.form as FormType,
          sig_text: r.sig_text,
          slots,
          food: r.food as FoodType,
          days: r.days,
          as_needed: r.as_needed,
          flags: r.as_needed && (r.flags.includes('sos') || hasOriginalFlag(r, 'sos'))
            ? ['sos']
            : [],
          notes: r.notes,
          ...(!r.hasEdits && r.confidence ? { confidence: r.confidence } : {}),
        }
      })
      const plan = await createPlan(state.extractionId, language, confirmedDrugs)
      navigate(`/key/${plan.plan_id}`, {
        state: { plan, removedNotes },
      })
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not create plan.')
    } finally {
      setSubmitting(false)
      submitLockRef.current = false
    }
  }

  return (
    <main className="page-container">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 className="page-title">Verify prescription</h1>
        </div>
        <p className="page-subtitle">
          Check every medicine, dose, food timing, and course length against the prescription. Editing a field resets its confirmation.
        </p>
      </div>

      <div className="safety-banner" role="note">
        <span>An aid, not medical advice. Check against the prescription.</span>
      </div>

      {unrecognizedPaths.length > 0 && (
        <div className="error-box" style={{ marginBottom: 16 }} role="alert">
          <div>
            <strong>Unrecognized review flags from backend:</strong>{' '}
            <span className="mono">{unrecognizedPaths.join(', ')}</span>
          </div>
          <label className="confirm-check" style={{ color: 'var(--danger-ink)' }}>
            <input
              type="checkbox"
              checked={unrecognizedAck}
              onChange={(e) => setUnrecognizedAck(e.target.checked)}
            />
            Acknowledge and verify manually
          </label>
        </div>
      )}

      <div className={`verify-layout ${photoUrl ? 'verify-layout--with-photo' : ''}`}>
        {photoUrl && (
          <aside className="panel verify-photo-pane">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700 }}>
                Prescription photo
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                  disabled={zoom <= 1}
                  aria-label="Zoom out prescription photo"
                >
                  −
                </button>
                <span className="tabular mono" style={{ fontSize: '0.8rem', minWidth: 38, textAlign: 'center' }}>
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))))}
                  disabled={zoom >= 2.5}
                  aria-label="Zoom in prescription photo"
                >
                  +
                </button>
              </div>
            </div>
            <div className="verify-photo-scroll">
              <img
                src={photoUrl}
                alt="Captured prescription"
                className="verify-photo"
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                }}
              />
            </div>
          </aside>
        )}

        <section>
          <div className="verify-toolbar panel" style={{ padding: '12px 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label htmlFor="plan-language" className="field-label" style={{ margin: 0 }}>
                Voice language
              </label>
              <select
                id="plan-language"
                className="select"
                style={{ width: 'auto', minWidth: 168 }}
                value={language}
                onChange={(e) => setLanguage(e.target.value as LanguageCode | '')}
              >
                <option value="">Select language...</option>
                {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="tabular" style={{ fontSize: '0.85rem', color: 'var(--ink-muted)', fontWeight: 600 }}>
                {confirmedCount}/{rows.length} confirmed
              </span>
              {rows.length > 0 && confirmedCount < rows.length && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={jumpToNextUnconfirmed}
                >
                  Jump to next unconfirmed
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddDrug}
              >
                + Add medicine
              </button>
            </div>
          </div>

          {addLimitNotice && (
            <div className="error-box" style={{ marginBottom: 14, marginTop: 0 }} role="status">
              <span>{addLimitNotice}</span>
            </div>
          )}

          {removedNotes.length > 0 && (
            <div className="safety-banner" style={{ marginBottom: 14 }} role="status">
              <span>{removedNotes[removedNotes.length - 1]}</span>
            </div>
          )}

          {rows.length === 0 ? (
            <div className="panel" style={{ textAlign: 'center', padding: '32px 20px' }}>
              <p style={{ margin: '0 0 12px', color: 'var(--ink-muted)' }}>
                No medicines added yet. Transcribe each medicine directly from the prescription.
              </p>
              <button type="button" className="btn btn-primary" onClick={handleAddDrug}>
                + Add first medicine
              </button>
            </div>
          ) : (
            <div className="drug-list">
              {rows.map((row, index) => {
                const isQid = hasOriginalFlag(row, 'qid')
                const isStat = hasOriginalFlag(row, 'stat')
                const nameFlagged = row.flaggedFields.has('name')
                const strengthFlagged = row.flaggedFields.has('strength')
                const formFlagged = row.flaggedFields.has('form')
                const slotsFlagged = row.flaggedFields.has('slots')
                const foodFlagged = row.flaggedFields.has('food')
                const daysFlagged = row.flaggedFields.has('days')
                const unsupported = isQid || isStat

                return (
                  <article
                    key={row.id}
                    ref={(el) => {
                      rowRefs.current[row.id] = el
                    }}
                    className={`drug-card ${isQid ? 'drug-card--qid' : ''} ${
                      row.rowConfirmed ? 'drug-card--confirmed' : ''
                    }`}
                  >
                    <div className="drug-card-header">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <strong className="tabular">#{index + 1}</strong>
                        <span className="sig-chip" title="Extracted written instruction">
                          {row.sig_text || 'Instruction unreadable or entered manually'}
                        </span>
                        {isStat && (
                          <span className="pill-badge">STAT — not supported in a confirmed plan</span>
                        )}
                        {row.flaggedFields.size > 0 && (
                          <span className="pill-badge">Needs review</span>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {unsupported ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            disabled={!row.qidAcknowledged}
                            onClick={() => removeRow(row.id)}
                          >
                            Remove from plan
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => removeRow(row.id)}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    {unsupported ? (
                      <div className="error-box" style={{ marginTop: 0 }} role="alert">
                        <div>
                          <strong>
                            {isQid
                              ? 'Four times a day (QID) is not supported. Explain this medicine in person.'
                              : 'STAT dosing is not supported in a confirmed plan. Explain this medicine in person.'}
                          </strong>
                          <label className="confirm-check" style={{ color: 'var(--danger-ink)', marginTop: 8 }}>
                            <input
                              type="checkbox"
                              checked={row.qidAcknowledged}
                              onChange={(e) =>
                                updateRow(row.id, (r) => ({
                                  ...r,
                                  qidAcknowledged: e.target.checked,
                                }))
                              }
                            />
                            I acknowledge this medicine will be explained in person
                          </label>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="field-grid field-grid--identity">
                          <div className={`field ${nameFlagged ? 'field--review' : ''}`}>
                            <label className="field-label" htmlFor={`drug-name-${row.id}`}>
                              Medicine name {nameFlagged ? '(Flagged)' : ''}
                            </label>
                            <input
                              id={`drug-name-${row.id}`}
                              className="input"
                              value={row.name}
                              onChange={(e) =>
                                updateRow(row.id, (r) => ({
                                  ...r,
                                  name: e.target.value,
                                  ...invalidateFieldAndRow(r, 'name'),
                                }))
                              }
                              placeholder="Required"
                            />
                            {nameFlagged && (
                              <label className="confirm-check">
                                <input
                                  type="checkbox"
                                  checked={row.confirmedFields.has('name')}
                                  onChange={(e) =>
                                    toggleFieldConfirm(row.id, 'name', e.target.checked)
                                  }
                                />
                                Confirm name
                              </label>
                            )}
                          </div>

                          <div className={`field ${strengthFlagged ? 'field--review' : ''}`}>
                            <label className="field-label" htmlFor={`drug-strength-${row.id}`}>
                              Strength {strengthFlagged ? '(Flagged)' : ''}
                            </label>
                            <input
                              id={`drug-strength-${row.id}`}
                              className="input"
                              value={row.strength}
                              onChange={(e) =>
                                updateRow(row.id, (r) => ({
                                  ...r,
                                  strength: e.target.value,
                                  ...invalidateFieldAndRow(r, 'strength'),
                                }))
                              }
                              placeholder="e.g. 500 mg"
                            />
                            {strengthFlagged && (
                              <label className="confirm-check">
                                <input
                                  type="checkbox"
                                  checked={row.confirmedFields.has('strength')}
                                  onChange={(e) =>
                                    toggleFieldConfirm(row.id, 'strength', e.target.checked)
                                  }
                                />
                                Confirm strength
                              </label>
                            )}
                          </div>

                          <div className={`field ${formFlagged ? 'field--review' : ''}`}>
                            <label className="field-label" htmlFor={`drug-form-${row.id}`}>
                              Form {formFlagged ? '(Flagged)' : ''}
                            </label>
                            <select
                              id={`drug-form-${row.id}`}
                              className="select"
                              value={row.form}
                              onChange={(e) =>
                                updateRow(row.id, (r) => ({
                                  ...r,
                                  form: e.target.value as FormType | '',
                                  ...invalidateFieldAndRow(r, 'form'),
                                }))
                              }
                            >
                              <option value="">Select form...</option>
                              {FORM_OPTIONS.map((f) => (
                                <option key={f} value={f}>
                                  {f}
                                </option>
                              ))}
                            </select>
                            {formFlagged && (
                              <label className="confirm-check">
                                <input
                                  type="checkbox"
                                  checked={row.confirmedFields.has('form')}
                                  onChange={(e) =>
                                    toggleFieldConfirm(row.id, 'form', e.target.checked)
                                  }
                                />
                                Confirm form
                              </label>
                            )}
                          </div>

                          <div
                            className={`field ${slotsFlagged ? 'field--review' : ''}`}
                            style={{ gridColumn: '1 / -1' }}
                          >
                            <span className="field-label">
                              Schedule (Morning / Noon / Night) {slotsFlagged ? '(Flagged)' : ''}
                            </span>
                            {row.as_needed ? (
                              <p className="page-subtitle" style={{ fontSize: '0.85rem' }}>
                                As needed (SOS) — no fixed morning/noon/night schedule will be shown.
                              </p>
                            ) : (
                              <div className="slots-row">
                                {(['morning', 'noon', 'night'] as SlotKey[]).map((slot) => (
                                  <div key={slot}>
                                    <label
                                      htmlFor={`drug-${row.id}-${slot}`}
                                      style={{
                                        display: 'block',
                                        fontSize: '0.75rem',
                                        color: 'var(--ink-muted)',
                                        marginBottom: 3,
                                        textTransform: 'capitalize',
                                      }}
                                    >
                                      {slot}
                                    </label>
                                    <select
                                      id={`drug-${row.id}-${slot}`}
                                      className="select tabular"
                                      value={row.slots[slot] === null ? '' : String(row.slots[slot])}
                                      onChange={(e) => {
                                        const val =
                                          e.target.value === '' ? null : Number(e.target.value)
                                        updateRow(row.id, (r) => ({
                                          ...r,
                                          slots: { ...r.slots, [slot]: val },
                                          ...invalidateFieldAndRow(r, 'slots'),
                                        }))
                                      }}
                                    >
                                      <option value="">Unknown</option>
                                      {DOSE_STEPS.map((step) => (
                                        <option key={step} value={step}>
                                          {step}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                ))}
                              </div>
                            )}
                            {slotsFlagged && (
                              <label className="confirm-check">
                                <input
                                  type="checkbox"
                                  checked={row.confirmedFields.has('slots')}
                                  onChange={(e) =>
                                    toggleFieldConfirm(row.id, 'slots', e.target.checked)
                                  }
                                />
                                Confirm schedule
                              </label>
                            )}
                          </div>

                          <div className={`field ${foodFlagged ? 'field--review' : ''}`}>
                            <label className="field-label" htmlFor={`drug-food-${row.id}`}>
                              Food relation {foodFlagged ? '(Flagged)' : ''}
                            </label>
                            <select
                              id={`drug-food-${row.id}`}
                              className="select"
                              value={row.food}
                              onChange={(e) =>
                                updateRow(row.id, (r) => ({
                                  ...r,
                                  food: e.target.value as FoodType | '',
                                  ...invalidateFieldAndRow(r, 'food'),
                                }))
                              }
                            >
                              <option value="">Select food...</option>
                              {FOOD_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            {foodFlagged && (
                              <label className="confirm-check">
                                <input
                                  type="checkbox"
                                  checked={row.confirmedFields.has('food')}
                                  onChange={(e) =>
                                    toggleFieldConfirm(row.id, 'food', e.target.checked)
                                  }
                                />
                                Confirm food
                              </label>
                            )}
                          </div>

                          <div className={`field ${daysFlagged ? 'field--review' : ''}`}>
                            <label className="field-label" htmlFor={`drug-days-${row.id}`}>
                              Days {daysFlagged ? '(Flagged)' : ''}
                            </label>
                            <input
                              id={`drug-days-${row.id}`}
                              type="number"
                              min={1}
                              step={1}
                              className="input tabular"
                              disabled={row.as_needed}
                              value={row.days ?? ''}
                              onChange={(e) => {
                                const raw = e.target.value
                                const parsed =
                                  raw === '' ? null : Math.max(1, Math.floor(Number(raw)))
                                updateRow(row.id, (r) => ({
                                  ...r,
                                  days: parsed,
                                  ...invalidateFieldAndRow(r, 'days'),
                                }))
                              }}
                              placeholder={row.as_needed ? 'As needed' : 'Required'}
                            />
                            {daysFlagged && (
                              <label className="confirm-check">
                                <input
                                  type="checkbox"
                                  checked={row.confirmedFields.has('days')}
                                  onChange={(e) =>
                                    toggleFieldConfirm(row.id, 'days', e.target.checked)
                                  }
                                />
                                Confirm days
                              </label>
                            )}
                          </div>

                          <div className="field" style={{ justifyContent: 'flex-end' }}>
                            <label
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 8,
                                minHeight: 38,
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={row.as_needed}
                                onChange={(e) =>
                                  updateRow(row.id, (r) => {
                                    const asNeeded = e.target.checked
                                    return {
                                      ...r,
                                      as_needed: asNeeded,
                                      slots: { morning: null, noon: null, night: null },
                                      days: null,
                                      flags: asNeeded
                                        ? Array.from(new Set([...r.flags, 'sos' as const]))
                                        : hasOriginalFlag(r, 'sos')
                                          ? r.flags
                                          : r.flags.filter((flag) => flag !== 'sos'),
                                      ...invalidateFieldAndRow(r, ['slots', 'days']),
                                    }
                                  })
                                }
                              />
                              As needed (SOS)
                            </label>
                          </div>
                        </div>

                        <div className="row-confirm-bar">
                          <label className="row-confirm-label">
                            <input
                              type="checkbox"
                              checked={row.rowConfirmed}
                              onChange={(e) =>
                                updateRow(row.id, (r) => ({
                                  ...r,
                                  rowConfirmed: e.target.checked,
                                }))
                              }
                            />
                            <span>
                              Confirm medicine #{index + 1} against prescription
                            </span>
                          </label>
                        </div>
                      </>
                    )}
                  </article>
                )
              })}
            </div>
          )}

          <div className="verify-footer verify-footer--sticky">
            <div className="verify-footer-status">
              <span className="tabular" style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                {confirmedCount} of {rows.length} medicines confirmed
              </span>
              {/* The reason changes with every keystroke, so it is not a live region. Only the
                  moment the plan becomes ready is announced. */}
              {blockReason ? (
                <p className="block-reason">{blockReason}</p>
              ) : (
                <p className="ready-reason">
                  All medicines verified — ready to match packet stickers.
                </p>
              )}
              <span className="visually-hidden" role="status">
                {blockReason ? '' : 'All medicines verified. You can now generate the marker key.'}
              </span>
            </div>
            {submitError && (
              <div className="error-box" style={{ marginTop: 0 }} role="alert">
                <span>{submitError}</span>
              </div>
            )}
            <div className="verify-footer-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={Boolean(blockReason) || submitting}
                onClick={handleGenerateKey}
              >
                {submitting ? 'Preparing marker key...' : 'Generate & review marker key'}
              </button>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}

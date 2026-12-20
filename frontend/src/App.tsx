import { lazy, Suspense } from 'react'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { Capture } from './screens/Capture'
import { MarkerKey } from './screens/MarkerKey'
import PatientMode from './screens/PatientMode'
import Plan from './screens/Plan.tsx'
import { Verify } from './screens/Verify'

// Dev-only icon sheet: the dynamic import is dropped from production builds.
const IconGallery = import.meta.env.DEV
  ? lazy(() => import('./screens/IconGallery').then((m) => ({ default: m.IconGallery })))
  : null

type WorkflowStep = 'capture' | 'verify' | 'match' | 'handoff'

const WORKFLOW_STEPS: readonly { key: WorkflowStep; label: string }[] = [
  { key: 'capture', label: 'Capture' },
  { key: 'verify', label: 'Verify' },
  { key: 'match', label: 'Marker key' },
  { key: 'handoff', label: 'Patient plan' },
]

function getActiveStep(pathname: string): WorkflowStep {
  if (pathname.startsWith('/verify')) return 'verify'
  if (pathname.startsWith('/key/')) return 'match'
  if (pathname.startsWith('/plan/')) return 'handoff'
  return 'capture'
}

function CheckGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M2.5 6.5l2.5 2.5 4.5-5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function AppChrome() {
  const location = useLocation()
  const hideHeader = location.pathname.startsWith('/plan/') || location.pathname.startsWith('/patient')
  const activeStep = getActiveStep(location.pathname)
  const activeIndex = WORKFLOW_STEPS.findIndex((step) => step.key === activeStep)

  return (
    <div className="app-shell">
      {!hideHeader && (
        <header className="top-bar no-print">
          <div className="top-bar-inner">
            <Link to="/" className="brand">
              <span className="brand-mark" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
                  <rect x="8.2" y="3" width="3.6" height="14" rx="1.2" fill="#FFFFFF" />
                  <rect x="3" y="8.2" width="14" height="3.6" rx="1.2" fill="#FFFFFF" />
                </svg>
              </span>
              <span className="brand-text">
                <span>Chitra Rx</span>
                <span className="brand-sub">Pharmacist Workstation</span>
              </span>
            </Link>
            <nav className="workflow-stepper" aria-label="Pharmacist workflow steps">
              <ol className="workflow-steps">
                {WORKFLOW_STEPS.map((step, index) => {
                  const current = index === activeIndex
                  const done = index < activeIndex
                  return (
                    <li
                      key={step.key}
                      className={`workflow-step ${current ? 'workflow-step--active' : ''} ${done ? 'workflow-step--done' : ''}`}
                      aria-current={current ? 'step' : undefined}
                    >
                      <span className="workflow-step-num tabular" aria-hidden="true">
                        {done ? <CheckGlyph /> : index + 1}
                      </span>
                      <span className="workflow-step-label">{step.label}</span>
                      {done && <span className="visually-hidden">, completed</span>}
                    </li>
                  )
                })}
              </ol>
            </nav>
          </div>
        </header>
      )}
      <Routes>
        <Route path="/" element={<ModeSelection />} />
        <Route path="/pharmacist" element={<Capture />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/key/:id" element={<MarkerKey />} />
        <Route path="/plan/:id" element={<Plan />} />
        <Route path="/patient" element={<PatientMode />} />
        {IconGallery && (
          <Route
            path="/dev/icons"
            element={
              <Suspense fallback={null}>
                <IconGallery />
              </Suspense>
            }
          />
        )}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  )
}

function ModeSelection() {
  return (
    <main className="page-container">
      <div className="page-header">
        <h1 className="page-title">Choose a workflow</h1>
        <p className="page-subtitle">
          Pharmacist Mode can create a confirmed plan after review. Patient Mode only reads back the extraction and warning.
        </p>
      </div>
      <div className="panel" style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <Link className="btn btn-primary btn-lg" to="/pharmacist">
          Pharmacist Mode
        </Link>
        <Link className="btn btn-secondary btn-lg" to="/patient">
          Patient Mode
        </Link>
      </div>
      <p className="safety-banner" role="note">
        Pharmacist verification is simulated in this prototype; it is not authentication.
      </p>
    </main>
  )
}

function NotFound() {
  return (
    <main className="page-container">
      <div className="error-box" role="alert">This page is unavailable.</div>
      <Link to="/" className="btn btn-secondary">Return to start</Link>
    </main>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AppChrome />
    </BrowserRouter>
  )
}

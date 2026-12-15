import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { Capture } from './screens/Capture'
import { IconsPreview } from './screens/IconsPreview'
import { MarkerKey } from './screens/MarkerKey'
import { Plan } from './screens/Plan'
import { Verify } from './screens/Verify'

type WorkflowStep = 'capture' | 'verify' | 'match' | 'handoff'

const WORKFLOW_STEPS: readonly { key: WorkflowStep; num: number; label: string }[] = [
  { key: 'capture', num: 1, label: 'Capture' },
  { key: 'verify', num: 2, label: 'Verify' },
  { key: 'match', num: 3, label: 'Match' },
  { key: 'handoff', num: 4, label: 'Handoff' },
]

function getActiveStep(pathname: string): WorkflowStep {
  if (pathname.startsWith('/verify')) return 'verify'
  if (pathname.startsWith('/key/')) return 'match'
  if (pathname.startsWith('/plan/')) return 'handoff'
  return 'capture'
}

function AppChrome() {
  const location = useLocation()
  const isPatientPlan = location.pathname.startsWith('/plan/')
  const activeStep = getActiveStep(location.pathname)
  const activeIndex = WORKFLOW_STEPS.findIndex((s) => s.key === activeStep)

  return (
    <div className="app-shell">
      {!isPatientPlan && (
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

            <nav className="workflow-stepper" aria-label="Workflow steps">
              {WORKFLOW_STEPS.map((step, idx) => {
                const isDone = idx < activeIndex
                const isCurrent = idx === activeIndex
                return (
                  <div
                    key={step.key}
                    className={`workflow-step ${
                      isCurrent ? 'workflow-step--active' : ''
                    } ${isDone ? 'workflow-step--done' : ''}`}
                    aria-current={isCurrent ? 'step' : undefined}
                  >
                    <span className="workflow-step-num tabular">
                      {isDone ? '✓' : step.num}
                    </span>
                    <span className="workflow-step-label">{step.label}</span>
                  </div>
                )
              })}
            </nav>
          </div>
        </header>
      )}

      <Routes>
        <Route path="/" element={<Capture />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/plan/:id" element={<Plan />} />
        <Route path="/key/:id" element={<MarkerKey />} />
        <Route path="/icons" element={<IconsPreview />} />
      </Routes>
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AppChrome />
    </BrowserRouter>
  )
}

export default App

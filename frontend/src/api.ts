import planFixture from './fixtures/plan.json'
import prescriptionFixture from './fixtures/prescription.json'
import {
  MARKER_SPECS,
  type Drug,
  type Extraction,
  type LanguageCode,
  type Plan,
  type PlanDrug,
} from './types'
import { validateExtractionResponse, validatePlanResponse } from './validation'

const DEMO_STORAGE_KEY = 'chitra_rx_demo_plans_v1'
export const FIXTURES_ENABLED_BY_ENV = import.meta.env.VITE_USE_FIXTURES === '1'

export interface ExtractionResult extends Extraction {
  demoMode: boolean
}

export interface PlanResult extends Plan {
  demoMode: boolean
}

function readDemoPlans(): Record<string, Plan> {
  try {
    const raw = sessionStorage.getItem(DEMO_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, Plan>) : {}
  } catch {
    return {}
  }
}

function writeDemoPlan(plan: Plan): void {
  try {
    const current = readDemoPlans()
    current[plan.plan_id] = plan
    sessionStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(current))
  } catch {
    // Ignore storage quota errors in restricted environments.
  }
}

export function getSyntheticPrescriptionFixture(): ExtractionResult {
  const validated = validateExtractionResponse(structuredClone(prescriptionFixture))
  return { ...validated, demoMode: true }
}

export function getSyntheticPlanFixture(): PlanResult {
  const validated = validatePlanResponse(structuredClone(planFixture))
  return { ...validated, demoMode: true }
}

export function buildSimulatedPlan(language: LanguageCode, drugs: Drug[]): PlanResult {
  const planId = `demo-${Date.now().toString(36)}`
  const planDrugs: PlanDrug[] = drugs.slice(0, 5).map((drug, index) => {
    const marker = MARKER_SPECS[index]
    return {
      ...drug,
      marker_colour: marker.colour,
      marker_shape: marker.shape,
      audio: {
        morning: null,
        noon: null,
        night: null,
      },
    }
  })

  const plan = validatePlanResponse({
    plan_id: planId,
    language,
    drugs: planDrugs,
  })
  writeDemoPlan(plan)
  return { ...plan, demoMode: true }
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: string; message?: string }
    if (typeof body.detail === 'string' && body.detail.trim()) return body.detail
    if (typeof body.message === 'string' && body.message.trim()) return body.message
  } catch {
    // Fall back to HTTP status text.
  }
  return `Server returned ${response.status} (${response.statusText || 'Error'}).`
}

export function audioUrl(path: string): string {
  return path.startsWith('/api') ? path : `/api${path}`
}

export async function extract(file: Blob): Promise<ExtractionResult> {
  if (FIXTURES_ENABLED_BY_ENV) {
    return getSyntheticPrescriptionFixture()
  }

  const formData = new FormData()
  formData.append('image', file, 'prescription.jpg')

  let response: Response
  try {
    response = await fetch('/api/extract', {
      method: 'POST',
      body: formData,
    })
  } catch {
    throw new Error(
      'Unable to reach the prescription reader service (/api/extract). Check that the backend is running, or enter the prescription manually.',
    )
  }

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }

  let json: unknown
  try {
    json = await response.json()
  } catch {
    throw new Error('Prescription reader returned invalid JSON.')
  }

  const validated = validateExtractionResponse(json)
  return { ...validated, demoMode: false }
}

export async function createPlan(
  language: LanguageCode,
  drugs: Drug[],
  options?: { demoMode?: boolean },
): Promise<PlanResult> {
  if (options?.demoMode || FIXTURES_ENABLED_BY_ENV) {
    return buildSimulatedPlan(language, drugs)
  }

  let response: Response
  try {
    response = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language, drugs }),
    })
  } catch {
    throw new Error(
      'Unable to reach the plan service (/api/plan). Your edits are preserved — retry when connected.',
    )
  }

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }

  let json: unknown
  try {
    json = await response.json()
  } catch {
    throw new Error('Plan service returned invalid JSON.')
  }

  const validated = validatePlanResponse(json)
  return { ...validated, demoMode: false }
}

export async function getPlan(planId: string): Promise<PlanResult> {
  if (planId === 'demo') {
    return getSyntheticPlanFixture()
  }

  const cachedDemo = readDemoPlans()[planId]
  if (cachedDemo) {
    return { ...validatePlanResponse(cachedDemo), demoMode: true }
  }

  if (FIXTURES_ENABLED_BY_ENV) {
    throw new Error('Requested plan was not found in synthetic demo storage.')
  }

  let response: Response
  try {
    response = await fetch(`/api/plan/${encodeURIComponent(planId)}`)
  } catch {
    throw new Error('Could not reach the plan service.')
  }

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response))
  }

  let json: unknown
  try {
    json = await response.json()
  } catch {
    throw new Error('Plan response was malformed.')
  }

  const validated = validatePlanResponse(json)
  return { ...validated, demoMode: false }
}

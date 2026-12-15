import type {
  ConfirmedDrug,
  Extraction,
  LanguageCode,
  Plan,
  ReadbackResponse,
} from './types'
import {
  parseExtractionResponse,
  parsePlanRequest,
  parsePlanResponse,
  parseReadbackResponse,
} from './validation.ts'

const EXTRACT_TIMEOUT_MS = 60_000

export class ApiError extends Error {
  readonly status: number
  readonly extractionId?: string

  constructor(
    message: string,
    status: number,
    extractionId?: string,
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'ApiError'
    this.status = status
    this.extractionId = extractionId
  }
}

async function errorFrom(response: Response): Promise<ApiError> {
  let detail = `The server returned error ${response.status}.`
  let extractionId: string | undefined
  try {
    const body: unknown = await response.json()
    if (
      typeof body === 'object' &&
      body !== null &&
      !Array.isArray(body)
    ) {
      const record = body as Record<string, unknown>
      if (typeof record.detail === 'string' && record.detail.trim()) {
        detail = record.detail
      }
      if (
        response.status === 502 &&
        typeof record.extraction_id === 'string' &&
        /^[A-Za-z0-9_-]{8,64}$/.test(record.extraction_id)
      ) {
        extractionId = record.extraction_id
      }
    }
  } catch (cause) {
    detail = `The server returned an unreadable error response (${response.status}).`
    throw new ApiError(detail, response.status, extractionId, { cause })
  }
  return new ApiError(detail, response.status, extractionId)
}

async function jsonResponse(response: Response): Promise<unknown> {
  if (!response.ok) throw await errorFrom(response)
  try {
    return await response.json()
  } catch (cause) {
    throw new Error('The server returned invalid JSON.', { cause })
  }
}

export async function extract(
  image: Blob,
  mode: 'pharmacist' | 'patient',
): Promise<Extraction> {
  const body = new FormData()
  body.append('image', image, 'prescription.jpg')
  body.append('mode', mode)

  let response: Response
  try {
    response = await fetch('/api/extract', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(EXTRACT_TIMEOUT_MS),
    })
  } catch (cause) {
    throw new Error('Could not reach the prescription reader. Check the connection and try again.', {
      cause,
    })
  }
  return parseExtractionResponse(await jsonResponse(response), mode)
}

export async function createPlan(
  extractionId: string,
  language: LanguageCode,
  drugs: ConfirmedDrug[],
): Promise<Plan> {
  const request = parsePlanRequest({ extraction_id: extractionId, language, drugs })
  let response: Response
  try {
    response = await fetch('/api/plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
  } catch (cause) {
    throw new Error('Could not reach the plan service. Your edits are preserved; retry when connected.', {
      cause,
    })
  }
  return parsePlanResponse(await jsonResponse(response))
}

export async function getReadback(
  extractionId: string,
  language: LanguageCode,
): Promise<ReadbackResponse> {
  let response: Response
  try {
    response = await fetch('/api/readback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ extraction_id: extractionId, language }),
    })
  } catch (cause) {
    throw new Error('Could not reach the readback service. Please try again.', { cause })
  }
  return parseReadbackResponse(await jsonResponse(response), language)
}

export async function getPlan(planId: string): Promise<Plan> {
  let response: Response
  try {
    response = await fetch(`/api/plan/${encodeURIComponent(planId)}`)
  } catch (cause) {
    throw new Error('Could not reach the plan service.', { cause })
  }
  return parsePlanResponse(await jsonResponse(response), planId)
}

export function audioUrl(path: string): string {
  return `/api${path}`
}

export type ExtractionResult = Extraction
export type PlanResult = Plan

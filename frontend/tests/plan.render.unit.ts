import assert from 'node:assert/strict'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, before, test } from 'node:test'
import { Children, createElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer, type ViteDevServer } from 'vite'
import type { Plan, PlanSlot } from '../src/types.ts'
import { PLAN_LABELS } from '../src/planLabels.ts'
import { asNeededAudio } from './fixtures/as-needed-audio.ts'

type PlanViewProps = {
  plan: Plan
  activeSlot: string | null
  onPlaySlot: (medicineIndex: number, slot: PlanSlot | 'as_needed', path: string | null) => void
}

let server: ViteDevServer
let PlanView: (props: PlanViewProps) => ReactElement
let renderPlan: (plan: Plan) => string

before(async () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  server = await createServer({
    configFile: resolve(root, 'vite.config.ts'),
    server: { middlewareMode: true },
    appType: 'custom',
  })
  const module = await server.ssrLoadModule('/src/screens/Plan.tsx')
  PlanView = module.PlanView
  renderPlan = (plan) =>
    renderToStaticMarkup(createElement(PlanView, { plan, activeSlot: null, onPlaySlot: () => undefined }))
})

after(async () => {
  await server?.close()
})

function medicine(overrides: Partial<Plan['drugs'][number]> = {}): Plan['drugs'][number] {
  return {
    name: 'Test medicine',
    strength: null,
    sig_text: null,
    flags: [],
    notes: '',
    form: 'tablet',
    slots: { morning: 0.5, noon: 0, night: 1.5 },
    food: 'before',
    days: 30,
    as_needed: false,
    marker_colour: 'blue',
    marker_shape: 'circle',
    audio: { morning: '/audio/morning.mp3', noon: null, night: '/audio/night.mp3' },
    ...overrides,
  }
}

function patientPlan(drugs = [medicine()]): Plan {
  return {
    plan_id: 'plan-1',
    status: 'verified',
    source: 'pharmacist_review',
    language: 'ta',
    drugs,
  }
}

test('renders one wordless card per medicine with minimum-size slot targets', () => {
  const markup = renderPlan(
    patientPlan([
      medicine(),
      medicine({
        form: 'capsule',
        slots: null,
        food: 'after',
        days: null,
        as_needed: true,
        marker_colour: 'orange',
        marker_shape: 'square',
        audio: { morning: null, noon: null, night: null },
      }),
    ]),
  )

  assert.equal((markup.match(/<article\b/g) ?? []).length, 2)
  assert.equal((markup.match(/<button\b/g) ?? []).length, 3)
  assert.match(markup, /min-height:76px/)
  assert.equal(markup.replace(/<[^>]*>/g, '').trim(), '')
  assert.doesNotMatch(markup, /<(text|title|img)\b| title=/)
})

test('keeps empty slots visible but faint and renders half doses, food, and duration pictograms', () => {
  const markup = renderPlan(patientPlan())

  assert.match(markup, /opacity:0\.3/)
  assert.match(markup, /viewBox="0 0 96 64"/)
  assert.match(markup, /viewBox="0 0 114 64"/)
  assert.match(markup, /viewBox="5 26 54 12"/)
})

function findAsNeededButton(node: ReactNode): (() => void) | undefined {
  if (!isValidElement<{ 'aria-label'?: string; children?: ReactNode; onClick?: () => void }>(node)) return
  if (node.type === 'button' && node.props['aria-label'] === PLAN_LABELS.ta.as_needed) return node.props.onClick
  for (const child of Children.toArray(node.props.children)) {
    const handler = findAsNeededButton(child)
    if (handler) return handler
  }
}

test('the icon-only as-needed button plays its medicine and clip', (t) => {
  const plan = patientPlan([medicine(), medicine({
    slots: null,
    days: null,
    as_needed: true,
    marker_colour: 'orange',
    marker_shape: 'square',
    audio: asNeededAudio,
  })])
  const onPlaySlot = t.mock.fn()
  const view = PlanView({ plan, activeSlot: null, onPlaySlot })
  assert.match(
    renderToStaticMarkup(view),
    new RegExp(`<button[^>]*aria-label="${PLAN_LABELS.ta.as_needed}"[^>]*><svg[^>]*viewBox="0 0 64 64"`),
  )
  const tap = findAsNeededButton(view)
  assert.ok(tap)
  tap()
  assert.deepEqual(onPlaySlot.mock.calls[0].arguments, [1, 'as_needed', asNeededAudio.as_needed])
})

test('keeps all five marker silhouettes distinct for grayscale viewing', () => {
  const colours = ['blue', 'orange', 'black', 'yellow', 'pink'] as const
  const shapes = ['circle', 'square', 'triangle', 'star', 'diamond'] as const
  const drugs = shapes.map((marker_shape, index) =>
    medicine({ marker_shape, marker_colour: colours[index] }),
  )
  const markup = renderPlan(patientPlan(drugs))
  const silhouettes = [...markup.matchAll(/<svg width="40" height="40" viewBox="0 0 64 64"[^>]*><path d="([^"]+)"/g)].map(
    (match) => match[1],
  )

  assert.equal(silhouettes.length, 5)
  assert.equal(new Set(silhouettes).size, 5)
})

test('names the plan and every dose button in the plan language without painting any text', () => {
  for (const language of ['ta', 'hi', 'en'] as const) {
    const markup = renderPlan({ ...patientPlan(), language })
    const labels = PLAN_LABELS[language]
    assert.match(markup, new RegExp(`<main[^>]*lang="${language}"[^>]*aria-label="${labels.plan}"`))
    assert.match(markup, new RegExp(`aria-label="${labels.morning}"`))
    assert.match(markup, new RegExp(`aria-label="${labels.night}"`))
    assert.doesNotMatch(markup, new RegExp(`aria-label="${labels.noon}"`), 'a zero dose is not a button')
    assert.equal(markup.replace(/<[^>]*>/g, '').trim(), '')
  }
})

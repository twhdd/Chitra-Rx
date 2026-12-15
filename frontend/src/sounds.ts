import { audioUrl } from './api'

let activeAudioEl: HTMLAudioElement | null = null

export function stopActiveAudio(): void {
  if (activeAudioEl) {
    activeAudioEl.pause()
    activeAudioEl.currentTime = 0
    activeAudioEl = null
  }
}

export interface PlayClipCallbacks {
  onEnd: () => void
  onUnavailable: () => void
}

/**
 * Play a confirmed spoken instruction clip.
 * Never substitutes a chime for missing or failed speech audio.
 */
export function playSpokenClip(
  audioPath: string | null | undefined,
  callbacks: PlayClipCallbacks,
): void {
  stopActiveAudio()

  if (!audioPath) {
    callbacks.onUnavailable()
    return
  }

  const el = new Audio(audioUrl(audioPath))
  activeAudioEl = el

  let settled = false
  const handleEnd = () => {
    if (settled) return
    settled = true
    if (activeAudioEl === el) activeAudioEl = null
    callbacks.onEnd()
  }

  const handleError = () => {
    if (settled) return
    settled = true
    if (activeAudioEl === el) activeAudioEl = null
    callbacks.onUnavailable()
  }

  el.addEventListener('ended', handleEnd)
  el.addEventListener('error', handleError)

  el.play().catch(handleError)
}

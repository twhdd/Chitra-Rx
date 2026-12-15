import { audioUrl } from './api'

let activeAudio: HTMLAudioElement | null = null

export function stopSpokenAudio(): void {
  if (!activeAudio) return
  activeAudio.pause()
  activeAudio.currentTime = 0
  activeAudio = null
}

export function playSpokenAudio(
  path: string,
  onEnded: () => void,
  onError: () => void,
): void {
  stopSpokenAudio()
  const audio = new Audio(audioUrl(path))
  activeAudio = audio
  let settled = false

  const finish = (callback: () => void) => {
    if (settled) return
    settled = true
    audio.removeEventListener('ended', handleEnded)
    audio.removeEventListener('error', handleError)
    if (activeAudio === audio) activeAudio = null
    callback()
  }
  const handleEnded = () => finish(onEnded)
  const handleError = () => finish(onError)

  audio.addEventListener('ended', handleEnded)
  audio.addEventListener('error', handleError)
  void audio.play().catch(handleError)
}

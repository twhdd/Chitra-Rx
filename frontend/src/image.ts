const MAX_EDGE = 1600
const JPEG_QUALITY = 0.85

export function fitWithin(width: number, height: number, maxEdge: number) {
  const scale = Math.min(1, maxEdge / Math.max(width, height))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** Decodes any image the browser can read and returns it as a resized JPEG. */
export async function toJpeg(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    Object.assign(canvas, fitWithin(bitmap.width, bitmap.height, MAX_EDGE))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas is not available')
    // JPEG has no transparency: without this, transparent areas turn black.
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const jpeg = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY),
    )
    if (!jpeg) throw new Error('JPEG export failed')
    return jpeg
  } finally {
    bitmap.close()
  }
}

/** Resize and compress a camera frame so each photo is roughly 100-200 KB (keeps storage and data costs low). */
export async function canvasToSmallJpeg(source: HTMLVideoElement, maxWidth = 1000, quality = 0.7): Promise<Blob> {
  const w = source.videoWidth
  const h = source.videoHeight
  if (!w || !h) throw new Error('Camera is not ready')
  const scale = Math.min(1, maxWidth / w)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process the photo')
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)

  let q = quality
  for (let i = 0; i < 4; i++) {
    const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', q))
    if (!blob) throw new Error('Could not process the photo')
    if (blob.size <= 600_000 || i === 3) return blob
    q -= 0.15
  }
  throw new Error('Could not process the photo')
}

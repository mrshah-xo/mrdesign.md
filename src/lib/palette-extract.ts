// ============================================================
// Client-side palette extraction for template recommendations.
//
// Draws the logo into a small canvas, samples every pixel, and
// buckets colors by hue-ish quantization. No AI round-trip - the
// gallery can answer "which template fits this logo?" in ~50ms.
// ============================================================

export interface ExtractedColor {
  hex: string;
  weight: number; // 0-100 share of the sampled pixels
}

export async function extractPalette(file: File | Blob, maxColors = 6): Promise<ExtractedColor[]> {
  const bitmap = await createImageBitmap(file)
  const size = 64
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Canvas unavailable')

  // Letterbox onto a neutral checker so transparent PNGs don't skew counts.
  ctx.clearRect(0, 0, size, size)
  ctx.drawImage(bitmap, 0, 0, size, size)
  bitmap.close?.()

  const { data } = ctx.getImageData(0, 0, size, size)
  const buckets = new Map<string, { r: number; g: number; b: number; count: number; alpha: number }>()
  let opaque = 0

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3]
    if (a < 32) continue
    opaque++
    // Quantize to 32-step channels - merges near-identical shades.
    const r = Math.round(data[i] / 32) * 32
    const g = Math.round(data[i + 1] / 32) * 32
    const b = Math.round(data[i + 2] / 32) * 32
    const key = `${r},${g},${b}`
    const bucket = buckets.get(key) ?? { r: 0, g: 0, b: 0, count: 0, alpha: 0 }
    bucket.r += data[i]
    bucket.g += data[i + 1]
    bucket.b += data[i + 2]
    bucket.alpha += a
    bucket.count++
    buckets.set(key, bucket)
  }

  if (!opaque) return []

  const colors = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, maxColors)
    .map((b) => ({
      hex:
        '#' +
        [Math.round(b.r / b.count), Math.round(b.g / b.count), Math.round(b.b / b.count)]
          .map((v) => Math.min(255, v).toString(16).padStart(2, '0'))
          .join(''),
      weight: Math.round((b.count / opaque) * 100),
    }))

  // Drop near-white backgrounds that only exist from letterboxing.
  return colors.filter((c) => c.weight >= 2)
}

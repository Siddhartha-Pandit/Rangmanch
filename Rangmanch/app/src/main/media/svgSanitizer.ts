/**
 * Sanitizes an SVG string before importing it into a project:
 * - Strips <script>, <foreignObject>, <iframe>, <object>, <embed> elements
 * - Strips inline on* event handler attributes
 * - Strips javascript: and data:text/html URLs in href / xlink:href / src
 */
export function sanitizeSvg(rawSvg: string): { ok: true; svg: string } | { ok: false; error: string } {
  const trimmed = rawSvg.trim()
  if (!trimmed.includes('<svg')) {
    return { ok: false, error: 'File is not a valid SVG document' }
  }

  let cleaned = trimmed
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, '')
    .replace(/<embed\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /\s+(href|xlink:href|src)\s*=\s*("\s*(javascript:|data:text\/html)[^"]*"|'\s*(javascript:|data:text\/html)[^']*')/gi,
      ''
    )

  return { ok: true, svg: cleaned }
}

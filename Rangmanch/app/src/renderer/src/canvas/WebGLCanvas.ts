import { computeFloodFill } from '../../../shared/fill'
import type { StrokePoint } from '../../../shared/schema'

export interface RenderStroke {
  mode: 'stroke' | 'erase' | 'fill'
  color: string
  size: number
  opacity: number
  points: StrokePoint[]
  fill?: {
    x: number
    y: number
    tolerance: number
    gapSize: number
  }
}

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 a_position;
uniform vec2 u_resolution;

void main() {
  vec2 zeroToOne = a_position / u_resolution;
  vec2 clipSpace = zeroToOne * 2.0 - 1.0;
  gl_Position = vec4(clipSpace.x, -clipSpace.y, 0.0, 1.0);
}
`

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;
uniform vec4 u_color;
out vec4 outColor;

void main() {
  outColor = u_color;
}
`

const TEX_VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_uv;
out vec2 v_uv;
void main() {
  v_uv = a_uv;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const TEX_FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex;
out vec4 outColor;
void main() {
  outColor = texture(u_tex, v_uv);
}
`

function parseHexRgba(hex: string, alphaMultiplier: number): [number, number, number, number] {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  const a = (clean.length === 8 ? parseInt(clean.slice(6, 8), 16) / 255 : 1) * alphaMultiplier
  return [r, g, b, a]
}

function buildStrokeTriangles(points: StrokePoint[], baseSize: number): Float32Array {
  if (points.length === 0) {
    return new Float32Array(0)
  }

  const vertices: number[] = []
  const pushTri = (x1: number, y1: number, x2: number, y2: number, x3: number, y3: number): void => {
    vertices.push(x1, y1, x2, y2, x3, y3)
  }

  const pushCircle = (cx: number, cy: number, radius: number, segments = 12): void => {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2
      const a1 = ((i + 1) / segments) * Math.PI * 2
      pushTri(
        cx,
        cy,
        cx + Math.cos(a0) * radius,
        cy + Math.sin(a0) * radius,
        cx + Math.cos(a1) * radius,
        cy + Math.sin(a1) * radius
      )
    }
  }

  const radiusAt = (p: StrokePoint): number => {
    const pressure = Math.max(0.15, Math.min(1, p.pressure || 0.5))
    return Math.max(0.5, (baseSize * pressure) / 2)
  }

  const first = points[0]!
  pushCircle(first.x, first.y, radiusAt(first))

  for (let i = 1; i < points.length; i++) {
    const p0 = points[i - 1]!
    const p1 = points[i]!
    const dx = p1.x - p0.x
    const dy = p1.y - p0.y
    const len = Math.hypot(dx, dy)
    const r0 = radiusAt(p0)
    const r1 = radiusAt(p1)

    if (len < 0.001) {
      pushCircle(p1.x, p1.y, r1, 8)
      continue
    }

    const nx = -dy / len
    const ny = dx / len

    const ax = p0.x + nx * r0
    const ay = p0.y + ny * r0
    const bx = p0.x - nx * r0
    const by = p0.y - ny * r0
    const cx = p1.x + nx * r1
    const cy = p1.y + ny * r1
    const dxp = p1.x - nx * r1
    const dyp = p1.y - ny * r1

    pushTri(ax, ay, bx, by, cx, cy)
    pushTri(bx, by, dxp, dyp, cx, cy)
    pushCircle(p1.x, p1.y, r1, 10)
  }

  return new Float32Array(vertices)
}

export class WebGLCanvas {
  private readonly gl: WebGL2RenderingContext | null
  private readonly program: WebGLProgram | null = null
  private readonly positionLoc: number = -1
  private readonly resolutionLoc: WebGLUniformLocation | null = null
  private readonly colorLoc: WebGLUniformLocation | null = null
  private readonly buffer: WebGLBuffer | null = null
  private readonly texProgram: WebGLProgram | null = null
  private readonly texPosLoc: number = -1
  private readonly texUvLoc: number = -1
  private readonly texLoc: WebGLUniformLocation | null = null
  private readonly texBuffer: WebGLBuffer | null = null
  private readonly fillTexture: WebGLTexture | null = null

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true
    })
    this.gl = gl
    if (!gl) {
      return
    }

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC)
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC)
    if (!vs || !fs) {
      return
    }

    const program = gl.createProgram()
    if (!program) {
      return
    }
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program)
      return
    }

    this.program = program
    this.positionLoc = gl.getAttribLocation(program, 'a_position')
    this.resolutionLoc = gl.getUniformLocation(program, 'u_resolution')
    this.colorLoc = gl.getUniformLocation(program, 'u_color')
    this.buffer = gl.createBuffer()

    const tvs = this.compileShader(gl, gl.VERTEX_SHADER, TEX_VERTEX_SHADER_SRC)
    const tfs = this.compileShader(gl, gl.FRAGMENT_SHADER, TEX_FRAGMENT_SHADER_SRC)
    if (tvs && tfs) {
      const tp = gl.createProgram()
      if (tp) {
        gl.attachShader(tp, tvs)
        gl.attachShader(tp, tfs)
        gl.linkProgram(tp)
        if (gl.getProgramParameter(tp, gl.LINK_STATUS)) {
          this.texProgram = tp
          this.texPosLoc = gl.getAttribLocation(tp, 'a_pos')
          this.texUvLoc = gl.getAttribLocation(tp, 'a_uv')
          this.texLoc = gl.getUniformLocation(tp, 'u_tex')
          this.texBuffer = gl.createBuffer()
          this.fillTexture = gl.createTexture()
        }
      }
    }

    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  }

  private compileShader(
    gl: WebGL2RenderingContext,
    type: number,
    source: string
  ): WebGLShader | null {
    const shader = gl.createShader(type)
    if (!shader) {
      return null
    }
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader)
      return null
    }
    return shader
  }

  isWebGL2(): boolean {
    return Boolean(this.gl && this.program)
  }

  render(
    canvasWidth: number,
    canvasHeight: number,
    _background: string | null,
    strokes: RenderStroke[]
  ): void {
    const gl = this.gl
    if (!gl || !this.program || !this.buffer) {
      return
    }

    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)

    gl.useProgram(this.program)
    gl.uniform2f(this.resolutionLoc, canvasWidth, canvasHeight)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.enableVertexAttribArray(this.positionLoc)
    gl.vertexAttribPointer(this.positionLoc, 2, gl.FLOAT, false, 0, 0)

    for (const stroke of strokes) {
      if (stroke.mode === 'fill' && stroke.fill) {
        this.renderFillAction(canvasWidth, canvasHeight, stroke)
        gl.useProgram(this.program)
        gl.uniform2f(this.resolutionLoc, canvasWidth, canvasHeight)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
        gl.enableVertexAttribArray(this.positionLoc)
        gl.vertexAttribPointer(this.positionLoc, 2, gl.FLOAT, false, 0, 0)
        continue
      }

      const verts = buildStrokeTriangles(stroke.points, stroke.size)
      if (verts.length === 0) {
        continue
      }
      if (stroke.mode === 'erase') {
        gl.blendFuncSeparate(
          gl.ZERO,
          gl.ONE_MINUS_SRC_ALPHA,
          gl.ZERO,
          gl.ONE_MINUS_SRC_ALPHA
        )
        gl.uniform4f(this.colorLoc, 0, 0, 0, stroke.opacity)
      } else {
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
        const [r, g, b, a] = parseHexRgba(stroke.color, stroke.opacity)
        gl.uniform4f(this.colorLoc, r, g, b, a)
      }
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.TRIANGLES, 0, verts.length / 2)
    }
  }

  private renderFillAction(
    canvasWidth: number,
    canvasHeight: number,
    action: RenderStroke
  ): void {
    const gl = this.gl
    if (
      !gl ||
      !this.texProgram ||
      !this.texBuffer ||
      !this.fillTexture ||
      !action.fill
    ) {
      return
    }
    const w = gl.canvas.width
    const h = gl.canvas.height
    const pixels = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)

    // Flip Y from WebGL bottom-left to top-left for computeFloodFill
    const flipped = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) {
      const srcRow = (h - 1 - y) * w * 4
      const dstRow = y * w * 4
      flipped.set(pixels.subarray(srcRow, srcRow + w * 4), dstRow)
    }

    const sx = (action.fill.x / Math.max(1, canvasWidth)) * w
    const sy = (action.fill.y / Math.max(1, canvasHeight)) * h
    const result = computeFloodFill({
      width: w,
      height: h,
      rgba: flipped,
      startX: sx,
      startY: sy,
      tolerance: action.fill.tolerance,
      gapSize: action.fill.gapSize
    })
    if (result.pixelCount === 0) return

    const [rf, gf, bf, af] = parseHexRgba(action.color, action.opacity)
    const rByte = Math.round(rf * 255)
    const gByte = Math.round(gf * 255)
    const bByte = Math.round(bf * 255)
    const aByte = Math.round(af * 255)

    const outRgba = new Uint8Array(w * h * 4)
    for (let i = 0; i < w * h; i++) {
      if (result.mask[i] === 1) {
        const p = i * 4
        outRgba[p] = rByte
        outRgba[p + 1] = gByte
        outRgba[p + 2] = bByte
        outRgba[p + 3] = aByte
      }
    }

    gl.bindTexture(gl.TEXTURE_2D, this.fillTexture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, outRgba)

    gl.useProgram(this.texProgram)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    const quad = new Float32Array([
      -1, -1, 0, 1,
      1, -1, 1, 1,
      -1, 1, 0, 0,
      -1, 1, 0, 0,
      1, -1, 1, 1,
      1, 1, 1, 0
    ])
    gl.bindBuffer(gl.ARRAY_BUFFER, this.texBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(this.texPosLoc)
    gl.vertexAttribPointer(this.texPosLoc, 2, gl.FLOAT, false, 16, 0)
    gl.enableVertexAttribArray(this.texUvLoc)
    gl.vertexAttribPointer(this.texUvLoc, 2, gl.FLOAT, false, 16, 8)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.fillTexture)
    gl.uniform1i(this.texLoc, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
  }

  checkFillHitsBoundary(
    canvasWidth: number,
    canvasHeight: number,
    x: number,
    y: number,
    tolerance: number,
    gapSize: number
  ): boolean {
    const gl = this.gl
    if (!gl) return false
    const w = gl.canvas.width
    const h = gl.canvas.height
    const pixels = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)

    const flipped = new Uint8ClampedArray(w * h * 4)
    for (let row = 0; row < h; row++) {
      const srcRow = (h - 1 - row) * w * 4
      const dstRow = row * w * 4
      flipped.set(pixels.subarray(srcRow, srcRow + w * 4), dstRow)
    }

    const res = computeFloodFill({
      width: w,
      height: h,
      rgba: flipped,
      startX: (x / Math.max(1, canvasWidth)) * w,
      startY: (y / Math.max(1, canvasHeight)) * h,
      tolerance,
      gapSize
    })
    return res.hitBoundary
  }

  pickColorAt(normalizedX: number, normalizedY: number): string | null {
    const gl = this.gl
    if (!gl) {
      return null
    }
    const px = Math.max(0, Math.min(gl.canvas.width - 1, Math.round(normalizedX * gl.canvas.width)))
    const py = Math.max(
      0,
      Math.min(gl.canvas.height - 1, Math.round((1 - normalizedY) * gl.canvas.height))
    )
    const pixel = new Uint8Array(4)
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    if ((pixel[3] ?? 0) === 0) {
      return null
    }
    const toHex = (n: number): string => n.toString(16).padStart(2, '0').toUpperCase()
    return `#${toHex(pixel[0] ?? 0)}${toHex(pixel[1] ?? 0)}${toHex(pixel[2] ?? 0)}`
  }

  dispose(): void {
    if (!this.gl) {
      return
    }
    if (this.buffer) {
      this.gl.deleteBuffer(this.buffer)
    }
    if (this.program) {
      this.gl.deleteProgram(this.program)
    }
  }
}

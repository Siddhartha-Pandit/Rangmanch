import { getBrushById, sampleBrushStamps } from '../../../shared/brushes'
import { mixWetPaint, type RgbaSample } from '../../../shared/brushes/wetPaint'
import { computeFloodFill } from '../../../shared/fill'
import type { StrokePoint } from '../../../shared/schema'

export interface RenderStroke {
  mode: 'stroke' | 'erase' | 'smudge' | 'fill' | 'vectorFill'
  brushId?: string
  seed?: number
  color: string
  size: number
  opacity: number
  points: StrokePoint[]
  subpathPolygons?: StrokePoint[][]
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

const STAMP_VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
in vec2 a_uv;
in float a_alpha;
uniform vec2 u_resolution;
out vec2 v_uv;
out float v_alpha;
void main() {
  vec2 zeroToOne = a_pos / u_resolution;
  vec2 clipSpace = zeroToOne * 2.0 - 1.0;
  gl_Position = vec4(clipSpace.x, -clipSpace.y, 0.0, 1.0);
  v_uv = a_uv;
  v_alpha = a_alpha;
}
`

const STAMP_FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_alpha;
uniform vec3 u_rgb;
uniform float u_grain;
uniform int u_tipKind;
out vec4 outColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float dist = length(p);
  float mask = 1.0;

  if (u_tipKind == 1) {
    // soft airbrush / cloud
    mask = smoothstep(1.0, 0.0, dist);
    mask = mask * mask;
  } else if (u_tipKind == 2) {
    // flat / chisel nib
    mask = (abs(p.x) <= 0.9 && abs(p.y) <= 0.35) ? 1.0 : 0.0;
  } else if (u_tipKind == 3) {
    // star / sparkle
    float a = atan(p.y, p.x);
    float r = 0.45 + 0.45 * cos(a * 5.0);
    mask = dist <= r ? 1.0 : 0.0;
  } else if (u_tipKind == 4) {
    // heart
    vec2 hp = vec2(p.x, -p.y + 0.15) * 1.15;
    float eq = pow(hp.x * hp.x + hp.y * hp.y - 0.65, 3.0) - hp.x * hp.x * pow(hp.y, 3.0);
    mask = eq <= 0.0 ? 1.0 : 0.0;
  } else if (u_tipKind == 5) {
    // bokeh / bubble ring
    float ring = smoothstep(1.0, 0.85, dist) - smoothstep(0.75, 0.6, dist) * 0.7;
    mask = clamp(ring, 0.0, 1.0);
  } else if (u_tipKind == 6) {
    // flower / leaf
    float a = atan(p.y, p.x);
    float r = 0.5 + 0.4 * abs(sin(a * 3.0));
    mask = dist <= r ? 1.0 : 0.0;
  } else if (u_tipKind == 7) {
    // smiley
    float face = smoothstep(1.0, 0.9, dist);
    float leftEye = length(p - vec2(-0.32, -0.22)) < 0.12 ? 1.0 : 0.0;
    float rightEye = length(p - vec2(0.32, -0.22)) < 0.12 ? 1.0 : 0.0;
    float smile = (abs(dist - 0.48) < 0.08 && p.y > 0.1) ? 1.0 : 0.0;
    mask = clamp(face - leftEye - rightEye - smile, 0.0, 1.0);
  } else {
    // round / textured / dot / halftone
    mask = smoothstep(1.0, 0.82, dist);
  }

  if (u_grain > 0.01) {
    float n = hash(floor(v_uv * 16.0));
    mask *= mix(1.0, n, u_grain);
  }

  float alpha = mask * v_alpha;
  if (alpha <= 0.005) discard;
  outColor = vec4(u_rgb, alpha);
}
`

function tipToInt(tip: string): number {
  if (tip === 'soft' || tip === 'cloud' || tip === 'smoke') return 1
  if (tip === 'flat' || tip === 'chisel' || tip === 'oblique') return 2
  if (tip === 'star' || tip === 'sparkle') return 3
  if (tip === 'heart') return 4
  if (tip === 'bokeh' || tip === 'bubble') return 5
  if (tip === 'flower' || tip === 'leaf') return 6
  if (tip === 'smiley') return 7
  return 0
}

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
  private readonly stampProgram: WebGLProgram | null = null
  private readonly stampPosLoc: number = -1
  private readonly stampUvLoc: number = -1
  private readonly stampAlphaLoc: number = -1
  private readonly stampResLoc: WebGLUniformLocation | null = null
  private readonly stampRgbLoc: WebGLUniformLocation | null = null
  private readonly stampGrainLoc: WebGLUniformLocation | null = null
  private readonly stampTipLoc: WebGLUniformLocation | null = null
  private readonly stampBuffer: WebGLBuffer | null = null
  private cacheFbo: WebGLFramebuffer | null = null
  private cacheTex: WebGLTexture | null = null
  private cacheStencilRbo: WebGLRenderbuffer | null = null
  private cacheWidth = 0
  private cacheHeight = 0
  private cachedStrokesRef: RenderStroke[] | null = null
  private cachedLogicalW = 0
  private cachedLogicalH = 0

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      stencil: true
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

    const svs = this.compileShader(gl, gl.VERTEX_SHADER, STAMP_VERTEX_SHADER_SRC)
    const sfs = this.compileShader(gl, gl.FRAGMENT_SHADER, STAMP_FRAGMENT_SHADER_SRC)
    if (svs && sfs) {
      const sp = gl.createProgram()
      if (sp) {
        gl.attachShader(sp, svs)
        gl.attachShader(sp, sfs)
        gl.linkProgram(sp)
        if (gl.getProgramParameter(sp, gl.LINK_STATUS)) {
          this.stampProgram = sp
          this.stampPosLoc = gl.getAttribLocation(sp, 'a_pos')
          this.stampUvLoc = gl.getAttribLocation(sp, 'a_uv')
          this.stampAlphaLoc = gl.getAttribLocation(sp, 'a_alpha')
          this.stampResLoc = gl.getUniformLocation(sp, 'u_resolution')
          this.stampRgbLoc = gl.getUniformLocation(sp, 'u_rgb')
          this.stampGrainLoc = gl.getUniformLocation(sp, 'u_grain')
          this.stampTipLoc = gl.getUniformLocation(sp, 'u_tipKind')
          this.stampBuffer = gl.createBuffer()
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

  private ensureCacheFbo(gl: WebGL2RenderingContext): boolean {
    const w = gl.canvas.width
    const h = gl.canvas.height
    if (w <= 0 || h <= 0) return false
    if (this.cacheFbo && this.cacheTex && this.cacheWidth === w && this.cacheHeight === h) {
      return true
    }
    if (this.cacheTex) gl.deleteTexture(this.cacheTex)
    if (this.cacheStencilRbo) gl.deleteRenderbuffer(this.cacheStencilRbo)
    if (this.cacheFbo) gl.deleteFramebuffer(this.cacheFbo)

    const tex = gl.createTexture()
    const rbo = gl.createRenderbuffer()
    const fbo = gl.createFramebuffer()
    if (!tex || !rbo || !fbo) return false
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindRenderbuffer(gl.RENDERBUFFER, rbo)
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH24_STENCIL8, w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, rbo)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.cacheTex = tex
    this.cacheStencilRbo = rbo
    this.cacheFbo = fbo
    this.cacheWidth = w
    this.cacheHeight = h
    this.cachedStrokesRef = null
    return true
  }

  private blitCacheTexture(gl: WebGL2RenderingContext): void {
    if (!this.texProgram || !this.texBuffer || !this.cacheTex) return
    const quad = new Float32Array([
      -1, -1, 0, 0,
      1, -1, 1, 0,
      -1, 1, 0, 1,
      -1, 1, 0, 1,
      1, -1, 1, 0,
      1, 1, 1, 1
    ])
    gl.useProgram(this.texProgram)
    gl.blendFunc(gl.ONE, gl.ZERO)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.cacheTex)
    gl.uniform1i(this.texLoc, 0)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.texBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(this.texPosLoc)
    gl.vertexAttribPointer(this.texPosLoc, 2, gl.FLOAT, false, 16, 0)
    gl.enableVertexAttribArray(this.texUvLoc)
    gl.vertexAttribPointer(this.texUvLoc, 2, gl.FLOAT, false, 16, 8)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  }

  renderScene(
    canvasWidth: number,
    canvasHeight: number,
    background: string | null,
    committedStrokes: RenderStroke[],
    liveStroke: RenderStroke | null = null
  ): void {
    const gl = this.gl
    if (!gl || !this.program || !this.buffer) return

    if (!liveStroke || !this.texProgram || !this.ensureCacheFbo(gl)) {
      const list = liveStroke ? [...committedStrokes, liveStroke] : committedStrokes
      this.render(canvasWidth, canvasHeight, background, list)
      if (!liveStroke && this.ensureCacheFbo(gl)) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.cacheFbo)
        gl.blitFramebuffer(
          0,
          0,
          gl.canvas.width,
          gl.canvas.height,
          0,
          0,
          gl.canvas.width,
          gl.canvas.height,
          gl.COLOR_BUFFER_BIT,
          gl.NEAREST
        )
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        this.cachedStrokesRef = committedStrokes
        this.cachedLogicalW = canvasWidth
        this.cachedLogicalH = canvasHeight
      }
      return
    }

    if (
      this.cachedStrokesRef !== committedStrokes ||
      this.cachedLogicalW !== canvasWidth ||
      this.cachedLogicalH !== canvasHeight
    ) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.cacheFbo)
      this.render(canvasWidth, canvasHeight, background, committedStrokes)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      this.cachedStrokesRef = committedStrokes
      this.cachedLogicalW = canvasWidth
      this.cachedLogicalH = canvasHeight
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    this.blitCacheTexture(gl)
    this.drawStrokeList(canvasWidth, canvasHeight, [liveStroke])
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
    this.drawStrokeList(canvasWidth, canvasHeight, strokes)
  }

  private drawStrokeList(
    canvasWidth: number,
    canvasHeight: number,
    strokes: RenderStroke[]
  ): void {
    const gl = this.gl
    if (!gl || !this.program || !this.buffer) {
      return
    }

    gl.useProgram(this.program)
    gl.uniform2f(this.resolutionLoc, canvasWidth, canvasHeight)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.enableVertexAttribArray(this.positionLoc)
    gl.vertexAttribPointer(this.positionLoc, 2, gl.FLOAT, false, 0, 0)

    for (const stroke of strokes) {
      if (stroke.mode === 'vectorFill' && stroke.subpathPolygons && stroke.subpathPolygons.length > 0) {
        this.renderVectorFill(stroke)
        continue
      }
      if (stroke.mode === 'fill' && stroke.fill) {
        this.renderFillAction(canvasWidth, canvasHeight, stroke)
        gl.useProgram(this.program)
        gl.uniform2f(this.resolutionLoc, canvasWidth, canvasHeight)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
        gl.enableVertexAttribArray(this.positionLoc)
        gl.vertexAttribPointer(this.positionLoc, 2, gl.FLOAT, false, 0, 0)
        continue
      }

      if (stroke.mode === 'smudge') {
        const brush = getBrushById(stroke.brushId ?? 'watercolor-smudge')
        this.renderSmudgeAction(canvasWidth, canvasHeight, stroke, brush.mixing || 0.85, brush.wetness || 0.9)
        gl.useProgram(this.program)
        gl.uniform2f(this.resolutionLoc, canvasWidth, canvasHeight)
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
        gl.enableVertexAttribArray(this.positionLoc)
        gl.vertexAttribPointer(this.positionLoc, 2, gl.FLOAT, false, 0, 0)
        continue
      }

      const brush = stroke.mode === 'stroke' ? getBrushById(stroke.brushId) : null
      const useStampEngine =
        brush &&
        this.stampProgram &&
        this.stampBuffer &&
        (brush.tip !== 'round' ||
          brush.scatter > 0 ||
          brush.grain > 0 ||
          brush.jitter > 0)

      if (useStampEngine && brush) {
        const stamps = sampleBrushStamps(
          stroke.points,
          brush,
          stroke.size,
          stroke.opacity,
          stroke.seed ?? 1
        )
        if (stamps.length > 0) {
          const data = new Float32Array(stamps.length * 6 * 5)
          let idx = 0
          for (const st of stamps) {
            const c = Math.cos(st.angle)
            const s = Math.sin(st.angle)
            const r = st.radius
            const corners: Array<[number, number, number, number]> = [
              [-r, -r, 0, 0],
              [r, -r, 1, 0],
              [-r, r, 0, 1],
              [-r, r, 0, 1],
              [r, -r, 1, 0],
              [r, r, 1, 1]
            ]
            for (const [lx, ly, u, v] of corners) {
              data[idx++] = st.x + lx * c - ly * s
              data[idx++] = st.y + lx * s + ly * c
              data[idx++] = u
              data[idx++] = v
              data[idx++] = st.opacity
            }
          }
          const [rgbR, rgbG, rgbB] = parseHexRgba(stroke.color, 1)
          gl.useProgram(this.stampProgram)
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
          gl.uniform2f(this.stampResLoc, canvasWidth, canvasHeight)
          gl.uniform3f(this.stampRgbLoc, rgbR, rgbG, rgbB)
          gl.uniform1f(this.stampGrainLoc, brush.grain)
          gl.uniform1i(this.stampTipLoc, tipToInt(brush.tip))
          gl.bindBuffer(gl.ARRAY_BUFFER, this.stampBuffer)
          gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
          gl.enableVertexAttribArray(this.stampPosLoc)
          gl.vertexAttribPointer(this.stampPosLoc, 2, gl.FLOAT, false, 20, 0)
          gl.enableVertexAttribArray(this.stampUvLoc)
          gl.vertexAttribPointer(this.stampUvLoc, 2, gl.FLOAT, false, 20, 8)
          gl.enableVertexAttribArray(this.stampAlphaLoc)
          gl.vertexAttribPointer(this.stampAlphaLoc, 1, gl.FLOAT, false, 20, 16)
          gl.drawArrays(gl.TRIANGLES, 0, stamps.length * 6)

          gl.useProgram(this.program)
          gl.uniform2f(this.resolutionLoc, canvasWidth, canvasHeight)
          gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
          gl.enableVertexAttribArray(this.positionLoc)
          gl.vertexAttribPointer(this.positionLoc, 2, gl.FLOAT, false, 0, 0)
          continue
        }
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

  private renderVectorFill(stroke: RenderStroke): void {
    const gl = this.gl
    const polygons = stroke.subpathPolygons
    if (!gl || !this.program || !this.buffer || !polygons || polygons.length === 0) return

    const triCoords: number[] = []
    for (const rawPoly of polygons) {
      // Remove duplicate closing point if present
      const pts =
        rawPoly.length > 2 &&
        Math.hypot(rawPoly[0]!.x - rawPoly[rawPoly.length - 1]!.x, rawPoly[0]!.y - rawPoly[rawPoly.length - 1]!.y) < 0.01
          ? rawPoly.slice(0, -1)
          : [...rawPoly]
      if (pts.length < 3) continue

      // Ensure CCW winding for ear clipping
      let area2 = 0
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i]!
        const b = pts[(i + 1) % pts.length]!
        area2 += a.x * b.y - b.x * a.y
      }
      if (area2 < 0) pts.reverse()

      const indices = pts.map((_, i) => i)
      let guard = pts.length * pts.length
      while (indices.length > 3 && guard-- > 0) {
        let earFound = false
        const m = indices.length
        for (let i = 0; i < m; i++) {
          const i0 = indices[(i - 1 + m) % m]!
          const i1 = indices[i]!
          const i2 = indices[(i + 1) % m]!
          const a = pts[i0]!
          const b = pts[i1]!
          const c = pts[i2]!
          const cross = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
          if (cross <= 1e-6) continue

          let containsOther = false
          for (let j = 0; j < m; j++) {
            const idx = indices[j]!
            if (idx === i0 || idx === i1 || idx === i2) continue
            const p = pts[idx]!
            const c1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
            const c2 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x)
            const c3 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x)
            if (c1 >= 0 && c2 >= 0 && c3 >= 0) {
              containsOther = true
              break
            }
          }
          if (!containsOther) {
            triCoords.push(a.x, a.y, b.x, b.y, c.x, c.y)
            indices.splice(i, 1)
            earFound = true
            break
          }
        }
        if (!earFound) break
      }
      if (indices.length === 3) {
        const a = pts[indices[0]!]!
        const b = pts[indices[1]!]!
        const c = pts[indices[2]!]!
        triCoords.push(a.x, a.y, b.x, b.y, c.x, c.y)
      }
    }

    if (triCoords.length === 0) return

    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    const [r, g, b, a] = parseHexRgba(stroke.color, stroke.opacity)
    gl.uniform4f(this.colorLoc, r, g, b, a)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(triCoords), gl.DYNAMIC_DRAW)
    gl.drawArrays(gl.TRIANGLES, 0, triCoords.length / 2)
  }

  private renderSmudgeAction(
    canvasWidth: number,
    canvasHeight: number,
    stroke: RenderStroke,
    mixing: number,
    wetness: number
  ): void {
    const gl = this.gl
    if (!gl || !this.program || !this.buffer || stroke.points.length === 0) return

    const first = stroke.points[0]!
    const nx = first.x / Math.max(1, canvasWidth)
    const ny = first.y / Math.max(1, canvasHeight)
    const px = Math.max(0, Math.min(gl.canvas.width - 1, Math.round(nx * gl.canvas.width)))
    const py = Math.max(0, Math.min(gl.canvas.height - 1, Math.round((1 - ny) * gl.canvas.height)))
    const pixel = new Uint8Array(4)
    gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    if ((pixel[3] ?? 0) === 0) {
      // Smudging an empty area does nothing
      return
    }

    let carried: RgbaSample = {
      r: (pixel[0] ?? 0) / 255,
      g: (pixel[1] ?? 0) / 255,
      b: (pixel[2] ?? 0) / 255,
      a: ((pixel[3] ?? 0) / 255) * stroke.opacity
    }

    gl.useProgram(this.program)
    gl.uniform2f(this.resolutionLoc, canvasWidth, canvasHeight)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.enableVertexAttribArray(this.positionLoc)
    gl.vertexAttribPointer(this.positionLoc, 2, gl.FLOAT, false, 0, 0)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)

    for (let i = 1; i < stroke.points.length; i++) {
      const p0 = stroke.points[i - 1]!
      const p1 = stroke.points[i]!
      const sx = Math.max(0, Math.min(gl.canvas.width - 1, Math.round((p1.x / Math.max(1, canvasWidth)) * gl.canvas.width)))
      const sy = Math.max(0, Math.min(gl.canvas.height - 1, Math.round((1 - p1.y / Math.max(1, canvasHeight)) * gl.canvas.height)))
      gl.readPixels(sx, sy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      const underlying: RgbaSample = {
        r: (pixel[0] ?? 0) / 255,
        g: (pixel[1] ?? 0) / 255,
        b: (pixel[2] ?? 0) / 255,
        a: (pixel[3] ?? 0) / 255
      }
      carried = mixWetPaint(carried, underlying, mixing, wetness)
      const segVerts = buildStrokeTriangles([p0, p1], stroke.size)
      if (segVerts.length === 0) continue
      gl.uniform4f(this.colorLoc, carried.r, carried.g, carried.b, carried.a)
      gl.bufferData(gl.ARRAY_BUFFER, segVerts, gl.DYNAMIC_DRAW)
      gl.drawArrays(gl.TRIANGLES, 0, segVerts.length / 2)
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
    if (this.cacheTex) {
      this.gl.deleteTexture(this.cacheTex)
    }
    if (this.cacheFbo) {
      this.gl.deleteFramebuffer(this.cacheFbo)
    }
    if (this.buffer) {
      this.gl.deleteBuffer(this.buffer)
    }
    if (this.program) {
      this.gl.deleteProgram(this.program)
    }
  }
}

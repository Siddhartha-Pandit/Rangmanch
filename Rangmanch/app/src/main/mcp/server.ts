import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'http'
import { timingSafeEqual } from 'crypto'
import { z } from 'zod'
import { commandSchema } from '../../shared/commands'

export interface McpToolDefinition {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export interface McpActionLogEntry {
  id: string
  timestamp: string
  tool: string
  status: 'ok' | 'error' | 'paused' | 'stopped'
  summary: string
}

export interface McpBridgeCallbacks {
  onApprovalNeeded: (clientInfo: string) => Promise<boolean>
  onExecuteTool: (name: string, args: Record<string, unknown>) => Promise<unknown>
  onLog?: (entry: McpActionLogEntry) => void
}

const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'project.create',
    description: 'Create a new Rangmanch project',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        width: { type: 'number' },
        height: { type: 'number' },
        fps: { type: 'number' },
        background: { type: ['string', 'null'] }
      }
    }
  },
  {
    name: 'project.get',
    description: 'Get the current open project metadata, layers, cels, and actions',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'project.save',
    description: 'Save the open project to a .rgm file',
    inputSchema: {
      type: 'object',
      properties: { filePath: { type: 'string' }, overwrite: { type: 'boolean' } },
      required: ['filePath']
    }
  },
  {
    name: 'project.export',
    description: 'Export the open project to SVG, PNG, PNG sequence, GIF, or MP4',
    inputSchema: {
      type: 'object',
      properties: {
        format: { type: 'string', enum: ['svg', 'png', 'png-sequence', 'gif', 'mp4'] },
        outputPath: { type: 'string' },
        width: { type: 'number' },
        height: { type: 'number' },
        startFrame: { type: 'number' },
        endFrame: { type: 'number' }
      },
      required: ['format', 'outputPath']
    }
  },
  {
    name: 'command.execute',
    description:
      'Execute any typed Rangmanch project command (layer.*, stroke.*, fill.add, selection.*, cel.*, audio.*, project.update)',
    inputSchema: {
      type: 'object',
      properties: {
        type: { type: 'string' },
        payload: { type: 'object' }
      },
      required: ['type', 'payload']
    }
  },
  {
    name: 'command.undo',
    description: 'Undo the last command',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'command.redo',
    description: 'Redo the last undone command',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'canvas.snapshot',
    description: 'Capture a PNG image of the current canvas so AI can inspect its drawing',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'ai.draw',
    description:
      'Draw a stroke progressively on the dedicated AI Layer with human-like timing; can be paused or stopped at any moment',
    inputSchema: {
      type: 'object',
      properties: {
        brushId: { type: 'string' },
        color: { type: 'string' },
        size: { type: 'number' },
        opacity: { type: 'number' },
        points: { type: 'array' }
      },
      required: ['points']
    }
  },
  ...([
    ['path.transform', 'Move, scale, rotate, or flip one or more paths'],
    ['path.duplicate', 'Duplicate selected paths'],
    ['path.paste', 'Paste copied paths onto a cel'],
    ['path.deleteMany', 'Delete selected paths'],
    ['path.group', 'Group selected paths'],
    ['path.ungroup', 'Ungroup selected paths'],
    ['path.reorder', 'Reorder selected paths (front, forward, backward, back)'],
    ['path.setFlags', 'Lock/unlock or hide/show selected paths'],
    ['path.nodesMove', 'Move one or more selected nodes together'],
    ['path.insertBetweenSelected', 'Add a node halfway between neighboring selected nodes'],
    ['path.nodeInsert', 'Insert a node on a path segment'],
    ['path.nodeDelete', 'Delete a node while keeping curve shape'],
    ['path.nodeKind', 'Switch a node between corner and smooth'],
    ['path.break', 'Break a path at a node'],
    ['path.join', 'Join two paths'],
    ['path.mergeEndNodes', 'Merge two end nodes into one'],
    ['path.segmentBend', 'Bend a segment between two nodes'],
    ['path.segmentKind', 'Switch a segment between straight and curve'],
    ['path.segmentDelete', 'Delete a segment between two nodes'],
    ['path.setRotationCenter', 'Set or reset the rotation center cross on selected paths'],
    ['path.rotateAroundCenter', 'Rotate selected paths around their rotation center cross'],
    ['path.resetBoxAngle', 'Reset selection box angle to 0 without moving the shape']
  ] as Array<[string, string]>).map(([name, description]) => ({
    name,
    description,
    inputSchema: { type: 'object', additionalProperties: true }
  }))
]

const jsonRpcSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number(), z.null()]).optional(),
  method: z.string().min(1),
  params: z.record(z.unknown()).optional()
})

function safeTokenMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf-8')
  const b = Buffer.from(expected, 'utf-8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true // Non-browser MCP clients omit Origin
  try {
    const url = new URL(origin)
    return url.hostname === '127.0.0.1' || url.hostname === 'localhost'
  } catch {
    return false
  }
}

export class RangmanchMcpServer {
  private server: Server | null = null
  private port = 0
  private token: string
  private approvedClients = new Set<string>()
  private paused = false
  private stopped = false
  private readonly callbacks: McpBridgeCallbacks

  constructor(token: string, callbacks: McpBridgeCallbacks) {
    this.token = token
    this.callbacks = callbacks
  }

  isRunning(): boolean {
    return this.server !== null
  }

  getAddress(): string | null {
    return this.server ? `http://127.0.0.1:${this.port}/mcp` : null
  }

  setToken(nextToken: string): void {
    this.token = nextToken
    this.approvedClients.clear()
  }

  setPaused(paused: boolean): void {
    this.paused = paused
  }

  stopAiWork(): void {
    this.stopped = true
  }

  resumeAiWork(): void {
    this.stopped = false
    this.paused = false
  }

  disconnectAll(): void {
    this.approvedClients.clear()
  }

  async start(port = 0): Promise<string> {
    if (this.server) {
      return this.getAddress()!
    }

    const srv = createServer((req, res) => {
      void this.handleRequest(req, res)
    })

    await new Promise<void>((resolve, reject) => {
      srv.once('error', reject)
      srv.listen(port, '127.0.0.1', () => {
        const addr = srv.address()
        if (addr && typeof addr === 'object') {
          this.port = addr.port
        }
        resolve()
      })
    })

    this.server = srv
    return this.getAddress()!
  }

  async stop(): Promise<void> {
    if (!this.server) return
    const srv = this.server
    this.server = null
    this.port = 0
    this.approvedClients.clear()
    await new Promise<void>((resolve) => srv.close(() => resolve()))
  }

  private sendJson(res: ServerResponse, status: number, body: unknown): void {
    const json = JSON.stringify(body)
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(json)
    })
    res.end(json)
  }

  private async handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.url !== '/mcp') {
      this.sendJson(res, 404, { error: 'Not found' })
      return
    }

    const origin = req.headers.origin
    if (!isAllowedOrigin(origin)) {
      this.sendJson(res, 403, { error: 'Forbidden origin' })
      return
    }

    const authHeader = req.headers.authorization ?? ''
    const match = /^Bearer\s+(.+)$/i.exec(authHeader)
    if (!match || !safeTokenMatch(match[1]!.trim(), this.token)) {
      this.sendJson(res, 401, { error: 'Unauthorized: invalid or missing token' })
      return
    }

    if (req.method !== 'POST') {
      this.sendJson(res, 405, { error: 'Method not allowed; use POST /mcp' })
      return
    }

    const clientKey = String(req.headers['user-agent'] ?? 'mcp-client')
    if (!this.approvedClients.has(clientKey)) {
      const allowed = await this.callbacks.onApprovalNeeded(clientKey)
      if (!allowed) {
        this.sendJson(res, 403, { error: 'Connection denied by user' })
        return
      }
      this.approvedClients.add(clientKey)
    }

    const chunks: Buffer[] = []
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    }

    let parsedBody: unknown
    try {
      parsedBody = JSON.parse(Buffer.concat(chunks).toString('utf-8'))
    } catch {
      this.sendJson(res, 400, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error' }
      })
      return
    }

    const rpc = jsonRpcSchema.safeParse(parsedBody)
    if (!rpc.success) {
      this.sendJson(res, 400, {
        jsonrpc: '2.0',
        id: null,
        error: { code: -32600, message: 'Invalid JSON-RPC request' }
      })
      return
    }

    const { id = null, method, params = {} } = rpc.data

    if (method === 'initialize') {
      this.sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          serverInfo: { name: 'rangmanch-mcp', version: '0.1.0' },
          capabilities: { tools: {} }
        }
      })
      return
    }

    if (method === 'tools/list') {
      this.sendJson(res, 200, {
        jsonrpc: '2.0',
        id,
        result: { tools: MCP_TOOLS }
      })
      return
    }

    if (method === 'tools/call') {
      const toolName = String(params['name'] ?? '')
      const args = (params['arguments'] ?? {}) as Record<string, unknown>

      if (this.stopped) {
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          error: { code: -32001, message: 'AI work was stopped by the user' }
        })
        return
      }
      if (this.paused) {
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          error: { code: -32002, message: 'AI work is paused by the user' }
        })
        return
      }

      if (toolName === 'command.execute') {
        const checked = commandSchema.safeParse({ ...args, source: 'ai' })
        if (!checked.success) {
          this.sendJson(res, 200, {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32602,
              message: checked.error.issues.map((i) => i.message).join('; ')
            }
          })
          return
        }
      }

      try {
        const output = await this.callbacks.onExecuteTool(toolName, args)
        this.callbacks.onLog?.({
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date().toISOString(),
          tool: toolName,
          status: 'ok',
          summary: `${toolName} completed`
        })
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(output) }]
          }
        })
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Tool execution failed'
        this.callbacks.onLog?.({
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date().toISOString(),
          tool: toolName,
          status: 'error',
          summary: msg
        })
        this.sendJson(res, 200, {
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: msg }
        })
      }
      return
    }

    this.sendJson(res, 200, {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` }
    })
  }
}

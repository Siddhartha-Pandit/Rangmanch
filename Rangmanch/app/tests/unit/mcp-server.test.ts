import { existsSync, mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { describe, expect, it } from 'vitest'
import { ProjectExporter } from '../../src/main/export/exporter'
import { RangmanchMcpServer } from '../../src/main/mcp/server'
import { McpTokenStore } from '../../src/main/mcp/tokens'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('MCP server, token security, and tools', () => {
  it('refuses wrong tokens and bad origins, and creates & exports a project on valid token', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'rangmanch-mcp-'))
    const store = new McpTokenStore(dir)
    const token = store.getOrCreateToken()

    let processor = new CommandProcessor(createEmptyProject())
    const exporter = new ProjectExporter()

    const mcp = new RangmanchMcpServer(token, {
      onApprovalNeeded: async () => true,
      onExecuteTool: async (name, args) => {
        if (name === 'project.create') {
          processor = new CommandProcessor(
            createEmptyProject({
              name: String(args['name'] ?? 'AI Scene'),
              width: Number(args['width'] ?? 1280),
              height: Number(args['height'] ?? 720)
            })
          )
          return { ok: true, projectId: processor.getProject().id }
        }
        if (name === 'command.execute') {
          const res = processor.execute({ ...args, source: 'ai' })
          if (!res.ok) throw new Error(res.error)
          return { ok: true }
        }
        if (name === 'project.export') {
          const p = processor.getProject()
          const res = await exporter.export({
            project: p,
            format: 'svg',
            outputPath: String(args['outputPath']),
            width: p.width,
            height: p.height,
            startFrame: 1,
            endFrame: 1,
            framePngDataUrls: []
          })
          if (!res.ok) throw new Error(res.error)
          return res
        }
        throw new Error(`Unknown tool: ${name}`)
      }
    })

    try {
      const url = await mcp.start(0)

      // 1. Wrong token is refused (401)
      const badTokenRes = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer wrong-token'
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
      })
      expect(badTokenRes.status).toBe(401)

      // 2. Remote origin is refused (403)
      const badOriginRes = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil.example.com',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })
      })
      expect(badOriginRes.status).toBe(403)

      // 3. Valid token creates a project, draws a stroke, and exports SVG
      const createRes = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 3,
          method: 'tools/call',
          params: { name: 'project.create', arguments: { name: 'MCP Art', width: 800, height: 600 } }
        })
      })
      expect(createRes.status).toBe(200)

      const celId = Object.keys(processor.getProject().cels)[0]!
      const strokeRes = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: {
            name: 'command.execute',
            arguments: {
              type: 'stroke.add',
              payload: {
                celId,
                brushId: 'pen-gel',
                color: '#B4233C',
                size: 12,
                opacity: 1,
                points: [
                  { x: 20, y: 20, pressure: 0.5, tiltX: 0, tiltY: 0, time: 0 },
                  { x: 120, y: 120, pressure: 0.8, tiltX: 0, tiltY: 0, time: 16 }
                ]
              }
            }
          }
        })
      })
      expect(strokeRes.status).toBe(200)

      const outSvg = join(dir, 'mcp-export.svg')
      const exportRes = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: {
            name: 'project.export',
            arguments: { format: 'svg', outputPath: outSvg }
          }
        })
      })
      expect(exportRes.status).toBe(200)
      expect(existsSync(outSvg)).toBe(true)
    } finally {
      await mcp.stop()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

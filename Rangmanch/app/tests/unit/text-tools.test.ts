import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'

describe('Step 29: Text tool, Devanagari, and convert to paths', () => {
  it('adds and updates Devanagari text with Mukta and converts it to editable paths', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const textId = '11111111-1111-4111-8111-111111111111'
    const addRes = processor.execute({
      type: 'text.add',
      payload: {
        actionId: textId,
        celId,
        text: {
          content: 'रङ्गमञ्च',
          fontId: 'Mukta',
          size: 64,
          x: 200,
          y: 300,
          spacing: 2,
          align: 'center',
          color: '#1E1E22'
        }
      }
    })
    expect(addRes.ok).toBe(true)
    expect(processor.getProject().texts[textId]!.content).toBe('रङ्गमञ्च')
    expect(processor.getProject().texts[textId]!.fontId).toBe('Mukta')

    const updRes = processor.execute({
      type: 'text.update',
      payload: {
        actionId: textId,
        text: {
          content: 'नमस्ते रङ्गमञ्च',
          fontId: 'Mukta',
          size: 72,
          x: 220,
          y: 320,
          spacing: 4,
          align: 'left',
          color: '#B4233C'
        }
      }
    })
    expect(updRes.ok).toBe(true)
    expect(processor.getProject().texts[textId]!.content).toBe('नमस्ते रङ्गमञ्च')

    const toPathRes = processor.execute({
      type: 'text.toPaths',
      payload: { celId, actionId: textId }
    })
    expect(toPathRes.ok).toBe(true)
    expect(processor.getProject().texts[textId]).toBeUndefined()
    expect(processor.getProject().paths[textId]).toBeDefined()
    expect(processor.getProject().paths[textId]!.subpaths.length).toBe(
      Array.from('नमस्ते रङ्गमञ्च').length
    )

    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().texts[textId]!.content).toBe('नमस्ते रङ्गमञ्च')
  })
})

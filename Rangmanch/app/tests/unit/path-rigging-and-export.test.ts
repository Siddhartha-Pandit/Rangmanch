import { describe, expect, it } from 'vitest'
import { buildProjectSvg } from '../../src/main/export/exporter'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { deformPathData } from '../../src/shared/rigging'

describe('Step 30: Path rigging weights and SVG export', () => {
  it('computes auto weights on path nodes, deforms path nodes on bone pose, and exports paths & text to SVG', () => {
    const project = createEmptyProject()
    const layerId = project.layerOrder[0]!
    const celId = Object.values(project.cels).find((c) => c.layerId === layerId)!.id
    const processor = new CommandProcessor(project)

    const pathId = '11111111-1111-4111-8111-111111111111'
    expect(
      processor.execute({
        type: 'shape.add',
        payload: {
          actionId: pathId,
          celId,
          shape: 'rectangle',
          x: 100,
          y: 100,
          width: 100,
          height: 80,
          stroke: { brushId: 'pen-gel', color: '#1E1E22', size: 4, opacity: 1, seed: 1, ends: 'round' },
          fill: '#B4233C'
        }
      }).ok
    ).toBe(true)

    const textId = '22222222-2222-4222-8222-222222222222'
    expect(
      processor.execute({
        type: 'text.add',
        payload: {
          actionId: textId,
          celId,
          text: {
            content: 'रङ्गमञ्च',
            fontId: 'Mukta',
            size: 48,
            x: 300,
            y: 200,
            spacing: 0,
            align: 'left',
            color: '#1F4E9A'
          }
        }
      }).ok
    ).toBe(true)

    const boneId = '33333333-3333-4333-8333-333333333333'
    expect(
      processor.execute({
        type: 'rig.addBone',
        payload: {
          layerId,
          boneId,
          name: 'Arm',
          parentId: null,
          x: 100,
          y: 140,
          length: 120,
          angle: 0
        }
      }).ok
    ).toBe(true)

    expect(
      processor.execute({
        type: 'rig.autoWeights',
        payload: { layerId, maxDistance: 200 }
      }).ok
    ).toBe(true)

    const rigId = processor.getProject().layers[layerId]!.rigId!
    const weights = processor.getProject().weights[rigId]!
    expect(weights.some((w) => w.actionId === pathId && Boolean(w.nodeId))).toBe(true)

    expect(
      processor.execute({
        type: 'rig.pose',
        payload: { layerId, boneId, angle: 45, frame: 1 }
      }).ok
    ).toBe(true)

    const deformed = deformPathData(
      pathId,
      processor.getProject().paths[pathId]!,
      processor.getProject().rigs[rigId]!,
      weights,
      processor.getProject().keyframes,
      1
    )
    expect(deformed.subpaths[0]!.nodes[1]!.y).not.toBeCloseTo(100, 1)

    const svg = buildProjectSvg(processor.getProject(), 1)
    expect(svg).toContain('<path ')
    expect(svg).toContain('fill="#B4233C"')
    expect(svg).toContain('रङ्गमञ्च')
  })
})

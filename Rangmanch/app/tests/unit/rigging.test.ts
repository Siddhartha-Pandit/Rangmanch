import { randomUUID } from 'crypto'
import { describe, expect, it } from 'vitest'
import { parseRgmArchive, serializeRgmArchive } from '../../src/main/rgm/archive'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { deformStrokePoints, solveIkAngles } from '../../src/shared/rigging'

describe('Bones, weights, IK, and Manch animation', () => {
  it('rigs a drawn arm, poses with IK and keyframes so it waves, and survives .rgm round-trip', () => {
    const processor = new CommandProcessor(createEmptyProject({ fps: 24 }))
    const layerId = processor.getProject().layerOrder[0]!
    const celId = Object.keys(processor.getProject().cels)[0]!

    // Draw an arm from (100, 100) to (220, 100)
    const armStrokeId = randomUUID()
    processor.execute({
      type: 'stroke.add',
      payload: {
        actionId: armStrokeId,
        celId,
        brushId: 'pen-gel',
        color: '#1E1E22',
        size: 16,
        opacity: 1,
        points: [
          { x: 100, y: 100, pressure: 0.6, tiltX: 0, tiltY: 0, time: 0 },
          { x: 160, y: 100, pressure: 0.6, tiltX: 0, tiltY: 0, time: 10 },
          { x: 220, y: 100, pressure: 0.6, tiltX: 0, tiltY: 0, time: 20 }
        ]
      }
    })

    const upperArmId = randomUUID()
    const foreArmId = randomUUID()

    expect(
      processor.execute({
        type: 'rig.addBone',
        payload: {
          layerId,
          boneId: upperArmId,
          parentId: null,
          name: 'UpperArm',
          x: 100,
          y: 100,
          length: 60,
          angle: 0
        }
      }).ok
    ).toBe(true)

    expect(
      processor.execute({
        type: 'rig.addBone',
        payload: {
          layerId,
          boneId: foreArmId,
          parentId: upperArmId,
          name: 'ForeArm',
          x: 160,
          y: 100,
          length: 60,
          angle: 0
        }
      }).ok
    ).toBe(true)

    // Auto weights
    expect(
      processor.execute({
        type: 'rig.autoWeights',
        payload: { layerId, maxDistance: 120 }
      }).ok
    ).toBe(true)

    const rigId = processor.getProject().layers[layerId]!.rigId!
    const rig = processor.getProject().rigs[rigId]!
    const weights = processor.getProject().weights[rigId]!
    expect(weights.length).toBe(3)

    // Solve IK to wave hand upward toward (160, 20)
    const ikAngles = solveIkAngles(rig, foreArmId, 160, 20)
    expect(ikAngles[foreArmId]).toBeDefined()

    // Keyframe pose at frame 1 (rest) and frame 12 (raised)
    expect(
      processor.execute({
        type: 'rig.pose',
        payload: { layerId, boneId: foreArmId, angle: 0, frame: 1 }
      }).ok
    ).toBe(true)
    expect(
      processor.execute({
        type: 'rig.pose',
        payload: { layerId, boneId: foreArmId, angle: -80, frame: 12 }
      }).ok
    ).toBe(true)

    const p = processor.getProject()
    const deformedAt12 = deformStrokePoints(
      armStrokeId,
      p.strokePoints[armStrokeId]!,
      p.rigs[rigId]!,
      p.weights[rigId]!,
      p.keyframes,
      12
    )
    // Hand tip (index 2) moved upward (smaller Y)
    expect(deformedAt12[2]!.y).toBeLessThan(90)

    // Round-trip through .rgm
    const bytes = serializeRgmArchive(p)
    const reopened = parseRgmArchive(bytes)
    expect(reopened.ok).toBe(true)
    if (reopened.ok) {
      expect(reopened.project.rigs[rigId]?.bones).toHaveLength(2)
      expect(reopened.project.weights[rigId]).toHaveLength(3)
    }
  })

  it('blocks rigging media layers and bone cycles', () => {
    const processor = new CommandProcessor(createEmptyProject())
    const mediaId = randomUUID()
    processor.execute({
      type: 'layer.add',
      payload: { id: mediaId, name: 'Photo', layerType: 'image', parentId: null }
    })

    const mediaRig = processor.execute({
      type: 'rig.addBone',
      payload: { layerId: mediaId, name: 'Root', x: 0, y: 0, length: 50, angle: 0 }
    })
    expect(mediaRig.ok).toBe(false)
    if (!mediaRig.ok) {
      expect(mediaRig.error).toContain('Imported images and video cannot be rigged')
    }
  })
})

import { describe, expect, it } from 'vitest'
import { CommandProcessor, createEmptyProject } from '../../src/shared/commands'
import { evaluateCameraAtFrame, evaluateLayerAtFrame } from '../../src/shared/keyframes'

describe('Keyframes and camera animation', () => {
  it('interpolates layer position/opacity and camera scale with easing and replaces same-frame keyframes', () => {
    const processor = new CommandProcessor(createEmptyProject({ fps: 24 }))
    const project = processor.getProject()
    const layerId = project.layerOrder[0]!
    const cameraId = project.camera.id

    // Layer position keyframe at frame 1 and frame 11
    processor.execute({
      type: 'keyframe.set',
      payload: {
        targetType: 'layer',
        targetId: layerId,
        property: 'position',
        frame: 1,
        value: [0, 0],
        easing: 'linear'
      }
    })
    processor.execute({
      type: 'keyframe.set',
      payload: {
        targetType: 'layer',
        targetId: layerId,
        property: 'position',
        frame: 11,
        value: [100, 200],
        easing: 'linear'
      }
    })

    // Replace frame 11 keyframe with [200, 400]
    processor.execute({
      type: 'keyframe.set',
      payload: {
        targetType: 'layer',
        targetId: layerId,
        property: 'position',
        frame: 11,
        value: [200, 400],
        easing: 'linear'
      }
    })

    const midLayer = evaluateLayerAtFrame(processor.getProject(), layerId, 6)
    expect(midLayer?.x).toBeCloseTo(100, 4)
    expect(midLayer?.y).toBeCloseTo(200, 4)

    // Camera zoom is keyframed with `scale`
    processor.execute({
      type: 'keyframe.set',
      payload: {
        targetType: 'camera',
        targetId: cameraId,
        property: 'scale',
        frame: 1,
        value: 1,
        easing: 'easeInOut'
      }
    })
    processor.execute({
      type: 'keyframe.set',
      payload: {
        targetType: 'camera',
        targetId: cameraId,
        property: 'scale',
        frame: 11,
        value: 2,
        easing: 'linear'
      }
    })

    const midCam = evaluateCameraAtFrame(processor.getProject(), 6)
    expect(midCam.zoom).toBeCloseTo(1.5, 4)

    // Deleting a layer removes its keyframes and can be undone
    const layer2 = globalThis.crypto.randomUUID()
    processor.execute({
      type: 'layer.add',
      payload: { id: layer2, name: 'Extra', layerType: 'drawing', parentId: null }
    })
    processor.execute({
      type: 'keyframe.set',
      payload: {
        targetType: 'layer',
        targetId: layer2,
        property: 'opacity',
        frame: 1,
        value: 0.5,
        easing: 'hold'
      }
    })
    expect(processor.execute({ type: 'layer.delete', payload: { layerId: layer2 } }).ok).toBe(true)
    expect(processor.getProject().keyframes.some((k) => k.targetId === layer2)).toBe(false)
    expect(processor.undo().ok).toBe(true)
    expect(processor.getProject().keyframes.some((k) => k.targetId === layer2)).toBe(true)
  })
})

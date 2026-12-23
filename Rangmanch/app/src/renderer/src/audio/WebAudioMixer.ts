import type { Project } from '../../../shared/schema'

export class WebAudioMixer {
  private ctx: AudioContext | null = null
  private decodedCache = new Map<string, AudioBuffer>()
  private activeSources: AudioBufferSourceNode[] = []

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  async decodeAsset(assetId: string, dataUrl: string): Promise<AudioBuffer | null> {
    const cached = this.decodedCache.get(assetId)
    if (cached) return cached

    try {
      const ctx = this.ensureContext()
      const response = await fetch(dataUrl)
      const buf = await response.arrayBuffer()
      const decoded = await ctx.decodeAudioData(buf)
      this.decodedCache.set(assetId, decoded)
      return decoded
    } catch {
      return null
    }
  }

  extractWaveformPeaks(buffer: AudioBuffer, bucketCount = 64): number[] {
    const channel = buffer.getChannelData(0)
    const step = Math.max(1, Math.floor(channel.length / bucketCount))
    const peaks: number[] = []
    for (let i = 0; i < bucketCount; i++) {
      let max = 0
      const start = i * step
      const end = Math.min(channel.length, start + step)
      for (let j = start; j < end; j++) {
        const v = Math.abs(channel[j] ?? 0)
        if (v > max) max = v
      }
      peaks.push(max)
    }
    return peaks
  }

  async startPlayback(
    project: Project,
    currentFrame: number,
    assetDataUrls: Record<string, string>
  ): Promise<void> {
    this.stop()
    const ctx = this.ensureContext()
    const playheadSec = (currentFrame - 1) / project.fps
    const now = ctx.currentTime

    for (const layerId of project.layerOrder) {
      const layer = project.layers[layerId]
      if (!layer || !layer.visible || !layer.assetId) continue
      if (layer.type !== 'audio' && layer.type !== 'video') continue
      const url = assetDataUrls[layer.assetId]
      if (!url) continue

      const buffer = await this.decodeAsset(layer.assetId, url)
      if (!buffer) continue

      const layerStartSec = (layer.startFrame - 1) / project.fps
      const layerDurSec = layer.duration / project.fps
      const layerEndSec = layerStartSec + layerDurSec
      if (playheadSec >= layerEndSec) continue

      const media = layer.mediaSettings ?? {
        trimIn: 0,
        trimOut: buffer.duration,
        speed: 1,
        volume: 1,
        fadeIn: 0,
        fadeOut: 0
      }

      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = media.speed

      const gain = ctx.createGain()
      const vol = media.volume * layer.opacity
      gain.gain.setValueAtTime(vol, now)

      const delay = Math.max(0, layerStartSec - playheadSec)
      const offsetIntoLayer = Math.max(0, playheadSec - layerStartSec)
      const offsetInAudio = media.trimIn + offsetIntoLayer
      const remainingDur = Math.max(0.01, layerDurSec - offsetIntoLayer)

      if (media.fadeIn > 0 && offsetIntoLayer < media.fadeIn) {
        gain.gain.setValueAtTime(0, now + delay)
        gain.gain.linearRampToValueAtTime(vol, now + delay + (media.fadeIn - offsetIntoLayer))
      }
      if (media.fadeOut > 0 && remainingDur > media.fadeOut) {
        const fadeStart = now + delay + remainingDur - media.fadeOut
        gain.gain.setValueAtTime(vol, fadeStart)
        gain.gain.linearRampToValueAtTime(0, now + delay + remainingDur)
      }

      source.connect(gain)
      gain.connect(ctx.destination)
      source.start(now + delay, Math.min(buffer.duration, offsetInAudio), remainingDur)
      this.activeSources.push(source)
    }
  }

  stop(): void {
    for (const src of this.activeSources) {
      try {
        src.stop()
      } catch {
        // already stopped
      }
    }
    this.activeSources = []
  }
}

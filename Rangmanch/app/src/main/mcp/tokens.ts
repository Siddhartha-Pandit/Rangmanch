import { randomBytes } from 'crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'

export interface SafeStorageLike {
  isEncryptionAvailable: () => boolean
  encryptString: (plainText: string) => Buffer
  decryptString: (encrypted: Buffer) => string
}

export class McpTokenStore {
  private readonly secretsPath: string
  private readonly safeStorage?: SafeStorageLike
  private cachedToken: string | null = null

  constructor(dataDir: string, safeStorage?: SafeStorageLike) {
    this.secretsPath = join(dataDir, 'secrets.bin')
    this.safeStorage = safeStorage
  }

  getOrCreateToken(): string {
    if (this.cachedToken) return this.cachedToken

    if (existsSync(this.secretsPath)) {
      try {
        const raw = readFileSync(this.secretsPath)
        const payload = JSON.parse(raw.toString('utf-8')) as { encrypted: boolean; data: string }
        if (payload.encrypted && this.safeStorage?.isEncryptionAvailable()) {
          this.cachedToken = this.safeStorage.decryptString(Buffer.from(payload.data, 'base64'))
          return this.cachedToken
        }
        if (!payload.encrypted) {
          this.cachedToken = Buffer.from(payload.data, 'base64').toString('utf-8')
          return this.cachedToken
        }
      } catch {
        // regenerate if unreadable
      }
    }

    return this.rotateToken()
  }

  rotateToken(): string {
    const token = randomBytes(24).toString('hex')
    this.cachedToken = token
    mkdirSync(dirname(this.secretsPath), { recursive: true })

    if (this.safeStorage?.isEncryptionAvailable()) {
      const enc = this.safeStorage.encryptString(token)
      writeFileSync(
        this.secretsPath,
        JSON.stringify({ encrypted: true, data: enc.toString('base64') }),
        'utf-8'
      )
    } else {
      writeFileSync(
        this.secretsPath,
        JSON.stringify({ encrypted: false, data: Buffer.from(token, 'utf-8').toString('base64') }),
        'utf-8'
      )
    }
    return token
  }
}

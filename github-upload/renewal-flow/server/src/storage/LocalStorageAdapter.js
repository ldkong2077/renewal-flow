import path from 'path'
import fs from 'fs'
import { v4 as uuidv4 } from 'uuid'
import { StorageAdapter } from './StorageAdapter.js'

export class LocalStorageAdapter extends StorageAdapter {
  constructor(options = {}) {
    super()
    this.baseDir = options.baseDir || path.join(process.cwd(), 'uploads')
  }

  async save(file, context = {}) {
    const dirName = (context.projectId)
      ? String(context.projectId).replace(/[^a-zA-Z0-9_-]/g, '')
      : 'general'
    const uploadDir = path.join(this.baseDir, dirName)
    fs.mkdirSync(uploadDir, { recursive: true })

    const ext = path.extname(file.originalname)
    const filename = `${uuidv4()}${ext}`
    const filePath = path.join(uploadDir, filename)

    await fs.promises.writeFile(filePath, file.buffer)

    return {
      path: filePath,
      url: `/uploads/${dirName}/${filename}`,
      size: file.size
    }
  }

  async getReadStream(storageKey) {
    const filePath = path.join(this.baseDir, storageKey.replace('/uploads/', ''))
    if (!fs.existsSync(filePath)) {
      throw new Error('File not found')
    }
    return fs.createReadStream(filePath)
  }

  async delete(storageKey) {
    const relativePath = storageKey.replace('/uploads/', '')
    const filePath = path.join(this.baseDir, relativePath)
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath)
    }
  }

  async getSignedUrl(storageKey, _expiresIn = 3600) {
    return storageKey
  }
}
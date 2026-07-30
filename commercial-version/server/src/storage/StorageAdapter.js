/**
 * 存储适配器抽象基类
 * 社区版使用本地磁盘存储（LocalStorageAdapter）
 * 商业版可替换为 OSS/S3 实现
 */
export class StorageAdapter {
  async save(_file, _context) { throw new Error('Not implemented') }
  async getReadStream(_storageKey) { throw new Error('Not implemented') }
  async delete(_storageKey) { throw new Error('Not implemented') }
  async getSignedUrl(_storageKey, _expiresIn) { throw new Error('Not implemented') }
}
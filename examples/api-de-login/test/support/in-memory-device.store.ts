import { DeviceStore } from '../../src/modules/auth/domain/device.store.js';

export class InMemoryDeviceStore implements DeviceStore {
  private readonly expiry = new Map<string, number>();

  remember(userId: string, hash: string, ttl: number): Promise<void> {
    this.expiry.set(`${userId}:${hash}`, Date.now() + ttl * 1000);
    return Promise.resolve();
  }

  async touch(userId: string, hash: string, ttl: number): Promise<boolean> {
    if ((this.expiry.get(`${userId}:${hash}`) ?? 0) <= Date.now()) return false;
    await this.remember(userId, hash, ttl);
    return true;
  }

  forget(userId: string, hash: string): Promise<void> {
    this.expiry.delete(`${userId}:${hash}`);
    return Promise.resolve();
  }

  forgetAll(userId: string): Promise<void> {
    for (const key of this.expiry.keys()) {
      if (key.startsWith(`${userId}:`)) this.expiry.delete(key);
    }
    return Promise.resolve();
  }
}

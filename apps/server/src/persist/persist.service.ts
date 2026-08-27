import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ArcadeEvent } from '@mario-office/shared';

// Optional Mongo history, flushed in batches off the hot path.
// Without MONGO_URI everything stays in memory — fine for a demo.
@Injectable()
export class PersistService implements OnModuleInit, OnModuleDestroy {
  private queue: ArcadeEvent[] = [];
  private client: any = null;
  private timer?: NodeJS.Timeout;

  async onModuleInit() {
    const uri = process.env.MONGO_URI;
    if (!uri) {
      console.log('[persist] MONGO_URI not set, running in-memory only');
      return;
    }
    const { MongoClient } = await import('mongodb');
    this.client = new MongoClient(uri);
    await this.client.connect();
    this.timer = setInterval(() => void this.flush(), 5000);
    console.log('[persist] connected to Mongo');
  }

  record(ev: ArcadeEvent) {
    if (this.client) this.queue.push(ev);
  }

  private async flush() {
    if (!this.queue.length) return;
    const batch = this.queue.splice(0);
    try {
      await this.client
        .db('mario_office')
        .collection('events')
        .insertMany(batch, { ordered: false });
    } catch (e) {
      console.error('[persist] flush failed', e);
    }
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.flush();
    if (this.client) await this.client.close();
  }
}

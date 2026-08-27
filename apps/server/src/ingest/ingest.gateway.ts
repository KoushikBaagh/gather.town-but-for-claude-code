import { MessageBody, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import { ArcadeEvent } from '@mario-office/shared';
import { AggregatorService } from '../aggregate/aggregator.service';
import { LruSet } from '../aggregate/lru-set';
import { PersistService } from '../persist/persist.service';

// Collectors connect here. Delivery is at-least-once (they resend on
// reconnect), so we dedupe by id and ack the highest seq back.
@WebSocketGateway({ namespace: '/ingest', cors: { origin: '*' } })
export class IngestGateway {
  private seen = new LruSet(50_000);
  private lastSeq = new Map<string, number>();

  constructor(
    private aggregator: AggregatorService,
    private persist: PersistService,
  ) {}

  @SubscribeMessage('events')
  handleEvents(@MessageBody() events: ArcadeEvent[]): { ack: number } {
    let last = 0;
    for (const ev of events ?? []) {
      if (!ev?.id || typeof ev.seq !== 'number') continue;
      last = Math.max(last, ev.seq);
      if (this.seen.has(ev.id)) continue;
      this.seen.add(ev.id);
      const prev = this.lastSeq.get(ev.collectorId) ?? 0;
      if (ev.seq > prev + 1 && prev > 0) {
        console.warn(`[ingest] seq gap from ${ev.collectorId}: ${prev} -> ${ev.seq}`);
      }
      this.lastSeq.set(ev.collectorId, Math.max(prev, ev.seq));
      this.aggregator.apply(ev);
      this.persist.record(ev);
    }
    return { ack: last };
  }
}

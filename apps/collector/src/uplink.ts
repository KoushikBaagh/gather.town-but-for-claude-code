import * as os from 'os';
import { io, Socket } from 'socket.io-client';
import { ArcadeEvent, EventKind } from '@mario-office/shared';

// Buffers events until the server acks them, so a dropped connection
// never loses token counts. collectorId is unique per boot, which keeps
// (collectorId, seq) ids collision-free across restarts.
export class Uplink {
  readonly collectorId = `${os.hostname()}-${process.pid.toString(36)}${Math.floor(
    Math.random() * 1e6,
  ).toString(36)}`;

  private socket: Socket;
  private buffer: ArcadeEvent[] = [];
  private seq = 0;
  private inFlight = false;

  constructor(
    serverUrl: string,
    private dev: string,
    private demo = false,
  ) {
    this.socket = io(`${serverUrl}/ingest`, {
      transports: ['websocket', 'polling'],
    });
    this.socket.on('connect', () => {
      console.log(`[uplink:${this.dev}] connected`);
      this.flush();
    });
    this.socket.on('disconnect', () =>
      console.log(`[uplink:${this.dev}] disconnected, buffering`),
    );
  }

  send(kind: EventKind, payload: Record<string, any> = {}) {
    this.seq++;
    const ev: ArcadeEvent = {
      id: `${this.collectorId}:${this.seq}`,
      collectorId: this.collectorId,
      seq: this.seq,
      ts: Date.now(),
      dev: this.dev,
      kind,
      payload,
      demo: this.demo || undefined,
    };
    this.buffer.push(ev);
    // hard safety cap so an offline weekend can't eat all memory
    if (this.buffer.length > 5000) this.buffer.splice(0, this.buffer.length - 5000);
    this.flush();
  }

  private flush() {
    if (this.inFlight || !this.socket.connected || this.buffer.length === 0) return;
    const batch = this.buffer.slice(0, 200);
    this.inFlight = true;
    this.socket
      .timeout(5000)
      .emit('events', batch, (err: unknown, res?: { ack: number }) => {
        this.inFlight = false;
        if (err || !res) return; // stays buffered, retried on next send/connect
        this.buffer = this.buffer.filter((e) => e.seq > res.ack);
        if (this.buffer.length) this.flush();
      });
  }
}

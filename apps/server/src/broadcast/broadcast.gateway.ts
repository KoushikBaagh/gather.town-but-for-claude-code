import { OnModuleInit } from '@nestjs/common';
import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { FRAME_INTERVAL_MS } from '@mario-office/shared';
import { AggregatorService } from '../aggregate/aggregator.service';

// Micro-batcher: a burst of events becomes at most one frame per tick,
// so fan-out cost tracks tick rate, not event rate.
@WebSocketGateway({ namespace: '/office', cors: { origin: '*' } })
export class BroadcastGateway implements OnModuleInit, OnGatewayConnection {
  @WebSocketServer() server!: Server;

  constructor(private aggregator: AggregatorService) {}

  onModuleInit() {
    let sinceFull = 0;
    setInterval(() => {
      sinceFull += FRAME_INTERVAL_MS;
      // a slow full frame keeps FSM expiry + away detection fresh
      const force = sinceFull >= 2000;
      if (!this.aggregator.hasDirty() && !force) return;
      sinceFull = 0;
      this.aggregator.clearDirty();
      this.server.emit('frame', { ts: Date.now(), devs: this.aggregator.snapshot() });
    }, FRAME_INTERVAL_MS);
  }

  handleConnection(client: Socket) {
    client.emit('frame', { ts: Date.now(), devs: this.aggregator.snapshot() });
  }
}

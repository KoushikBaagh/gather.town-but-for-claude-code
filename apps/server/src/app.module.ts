import { Module } from '@nestjs/common';
import { AggregatorService } from './aggregate/aggregator.service';
import { BroadcastGateway } from './broadcast/broadcast.gateway';
import { IngestGateway } from './ingest/ingest.gateway';
import { PersistService } from './persist/persist.service';

@Module({
  providers: [AggregatorService, PersistService, IngestGateway, BroadcastGateway],
})
export class AppModule {}

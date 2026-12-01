import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { RoomController, RoomWebhookController } from './room.controller';
import { RoomService } from './room.service';

import {
  ChoreAssignment,
  ChoreAssignmentSchema,
} from './schemas/chore-assignment.schema';
import { BedFolding, BedFoldingSchema } from './schemas/bed-folding.schema';
import { Fine, FineSchema } from './schemas/fine.schema';
import { RoomSettings, RoomSettingsSchema } from './schemas/room-settings.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ChoreAssignment.name, schema: ChoreAssignmentSchema },
      { name: BedFolding.name, schema: BedFoldingSchema },
      { name: Fine.name, schema: FineSchema },
      { name: RoomSettings.name, schema: RoomSettingsSchema },
    ]),
  ],
  controllers: [RoomController, RoomWebhookController],
  providers: [RoomService],
  exports: [RoomService],
})
export class RoomModule {}

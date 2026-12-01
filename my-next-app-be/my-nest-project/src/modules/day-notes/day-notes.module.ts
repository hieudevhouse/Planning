import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DayNote, DayNoteSchema } from './day-note.schema';
import { DayNotesController } from './day-notes.controller';
import { DayNotesService } from './day-notes.service';

@Module({
  imports: [MongooseModule.forFeature([{ name: DayNote.name, schema: DayNoteSchema }])],
  controllers: [DayNotesController],
  providers: [DayNotesService],
})
export class DayNotesModule {}

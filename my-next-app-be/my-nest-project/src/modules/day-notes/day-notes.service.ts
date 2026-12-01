import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, mongo } from 'mongoose';
import { DayNote } from './day-note.schema';
import { SaveDayNoteDto } from './day-note.dto';

@Injectable()
export class DayNotesService {
  constructor(@InjectModel(DayNote.name) private readonly notes: Model<DayNote>) {}

  async get(userId: string, date: string) {
    const note = await this.notes.findById(this.id(userId, date)).lean();
    return note ? this.view(date, note) : { date, title: '', body: '', version: 0, updatedAt: null };
  }

  async save(userId: string, date: string, { title, body, version }: SaveDayNoteDto) {
    const _id = this.id(userId, date);
    if (version === 0) {
      try {
        const note = await this.notes.create({ _id, title, body, version: 1 });
        return this.view(date, note);
      } catch (error) {
        if (!(error instanceof mongo.MongoServerError) || error.code !== 11000) throw error;
        throw this.conflict();
      }
    }
    const note = await this.notes.findOneAndUpdate(
      { _id, version },
      { $set: { title, body }, $inc: { version: 1 } },
      { returnDocument: 'after' },
    ).lean();
    if (!note) throw this.conflict();
    return this.view(date, note);
  }

  private id(userId: string, date: string) {
    const parsed = new Date(date + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
      throw new BadRequestException('Ngày ghi chú không hợp lệ.');
    }
    return userId + '/' + date;
  }

  private view(date: string, { title, body, version, updatedAt }: DayNote) {
    return { date, title, body, version, updatedAt };
  }

  private conflict() {
    return new ConflictException('Ghi chú đã được cập nhật ở một phiên khác.');
  }
}

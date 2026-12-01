import { Body, Controller, Get, Header, Param, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { SaveDayNoteDto } from './day-note.dto';
import { DayNotesService } from './day-notes.service';

@UseGuards(JwtAuthGuard)
@Controller('day-notes')
export class DayNotesController {
  constructor(private readonly notes: DayNotesService) {}

  @Get(':date')
  @Header('Cache-Control', 'private, no-store')
  get(@CurrentUser() user: AuthenticatedUser, @Param('date') date: string) {
    return this.notes.get(user.userId, date);
  }

  @Put(':date')
  save(@CurrentUser() user: AuthenticatedUser, @Param('date') date: string, @Body() dto: SaveDayNoteDto) {
    return this.notes.save(user.userId, date, dto);
  }
}

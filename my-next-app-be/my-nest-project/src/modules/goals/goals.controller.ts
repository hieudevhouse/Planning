import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateGoalDto, GoalEntryDto, UpdateGoalDto } from './goal.dto';
import { GoalsService } from './goals.service';

@UseGuards(JwtAuthGuard)
@Controller('goals')
export class GoalsController {
  constructor(private readonly goals: GoalsService) {}
  @Get() list(@CurrentUser() user: AuthenticatedUser) { return this.goals.list(user.userId); }
  @Post() create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateGoalDto) { return this.goals.create(user.userId, dto); }
  @Patch(':id') update(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: UpdateGoalDto) { return this.goals.update(user.userId, id, dto); }
  @Delete(':id') remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) { return this.goals.remove(user.userId, id); }
  @Post(':id/entries') addEntry(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: GoalEntryDto) { return this.goals.addEntry(user.userId, id, dto); }
  @Delete(':id/entries/:entryId') removeEntry(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Param('entryId') entryId: string) { return this.goals.removeEntry(user.userId, id, entryId); }
}

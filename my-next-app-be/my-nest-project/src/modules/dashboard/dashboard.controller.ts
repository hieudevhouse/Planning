import { Body, Controller, Delete, Get, Header, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/authenticated-user';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DashboardService } from './dashboard.service';
import { AddAppDto } from './dto/create-app.dto';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { MoveAppDto } from './dto/move-app.dto';

@UseGuards(JwtAuthGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.dashboard.findAll(user.userId);
  }

  @Post('group')
  createGroup(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateDashboardDto) {
    return this.dashboard.createGroup(user.userId, dto);
  }

  @Delete('group/:groupId')
  removeGroup(@CurrentUser() user: AuthenticatedUser, @Param('groupId') groupId: string) {
    return this.dashboard.removeGroup(user.userId, groupId);
  }

  @Post(':groupId/app')
  addApp(@CurrentUser() user: AuthenticatedUser, @Param('groupId') groupId: string, @Body() dto: AddAppDto) {
    return this.dashboard.addApp(user.userId, groupId, dto);
  }

  @Delete(':groupId/app/:appId')
  removeApp(@CurrentUser() user: AuthenticatedUser, @Param('groupId') groupId: string, @Param('appId') appId: string) {
    return this.dashboard.removeApp(user.userId, groupId, appId);
  }

  @Post('move-app')
  moveApp(@CurrentUser() user: AuthenticatedUser, @Body() dto: MoveAppDto) {
    return this.dashboard.moveApp(user.userId, dto);
  }
}

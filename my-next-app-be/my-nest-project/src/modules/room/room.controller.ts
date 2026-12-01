import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import type { Webhook } from '@payos/node';
import { RoomService } from './room.service';
import { GenerateScheduleDto } from './dto/generate-schedule.dto';
import { ReportLateDto } from './dto/report-late.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TaskType } from './schemas/chore-assignment.schema';
import { type AuthenticatedUser, requireAdmin } from '../auth/authenticated-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@UseGuards(JwtAuthGuard)
@Controller('room')
export class RoomController {
  constructor(private readonly roomService: RoomService) {}

  // ─── OVERVIEW ─────────────────────────────
  @Get('overview')
  getOverview() {
    return this.roomService.getRoomOverview();
  }

  // ─── SETTINGS ─────────────────────────────
  @Get('settings')
  getSettings() {
    return this.roomService.getPublicSettings();
  }

  @Patch('settings')
  async updateSettings(@Request() req, @Body() dto: UpdateSettingsDto) {
    requireAdmin(req.user);
    const settings = await this.roomService.updateSettings(dto);
    return this.roomService.getPublicSettings(settings);
  }

  // ─── CHORE SCHEDULE ───────────────────────

  // Tạo lịch tự động (admin)
  @Post('chores/generate')
  generateSchedule(@Request() req, @Body() dto: GenerateScheduleDto) {
    requireAdmin(req.user);
    return this.roomService.generateSchedule(dto);
  }

  // Lấy lịch hôm nay
  @Get('chores/today')
  getTodayChores() {
    return this.roomService.getTodayChores();
  }

  // Lấy lịch tuần
  @Get('chores/week')
  getWeekChores(@Query('weekStart') weekStart?: string) {
    return this.roomService.getWeekChores(weekStart);
  }

  // Lịch của tôi
  @Get('chores/my')
  getMyChores(@Request() req) {
    return this.roomService.getMyChores(req.user.userId);
  }

  // Hoán đổi lịch (admin)
  @Patch('chores/swap')
  swapChore(
    @Request() req,
    @Body() body: { date: string; fromUserId: string; toUserId: string },
  ) {
    requireAdmin(req.user);
    return this.roomService.swapChore(body.date, body.fromUserId, body.toUserId);
  }

  // Đánh dấu hoàn thành task
  @Patch('chores/:id/complete')
  completeTask(
    @Param('id') id: string,
    @Body() body: { taskType: TaskType },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.roomService.completeTask(id, body.taskType, user);
  }

  // ─── BED FOLDING ──────────────────────────

  // Báo cáo người dậy muộn (admin)
  @Post('bed-folding/report')
  reportLate(@Request() req, @Body() dto: ReportLateDto) {
    requireAdmin(req.user);
    return this.roomService.reportLate(dto, req.user.userId);
  }

  // Đánh dấu đã gấp chăn
  @Patch('bed-folding/:id/complete')
  completeBedFolding(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.roomService.completeBedFolding(id, user);
  }

  // ─── FINES ────────────────────────────────

  // Phạt của tôi
  @Get('fines/my')
  getMyFines(@Request() req) {
    return this.roomService.getMyFines(req.user.userId);
  }

  // Tất cả phạt (admin)
  @Get('fines/all')
  getAllFines(@Request() req) {
    requireAdmin(req.user);
    return this.roomService.getAllFines();
  }

  // Tổng hợp phạt theo user (admin)
  @Get('fines/summary')
  getFinesSummary(@Request() req) {
    requireAdmin(req.user);
    return this.roomService.getFinesSummary();
  }

  // Tạo PayOS QR để thanh toán
  @Post('fines/:id/create-payment')
  createPaymentLink(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.roomService.createPaymentLink(id, user);
  }

  // Admin xác nhận thu tiền thủ công
  @Patch('fines/:id/mark-paid')
  markFinePaid(@Request() req, @Param('id') id: string) {
    requireAdmin(req.user);
    return this.roomService.markFinePaid(id);
  }

  // Tự động xử lý phạt (admin trigger thủ công)
  @Post('fines/process-overdue')
  processOverdueFines(@Request() req) {
    requireAdmin(req.user);
    return this.roomService.processOverdueFines();
  }
}

@Controller('room/fines/webhook')
export class RoomWebhookController {
  constructor(private readonly roomService: RoomService) {}

  @Post('payos')
  @HttpCode(HttpStatus.OK)
  handlePayosWebhook(@Body() body: Webhook) {
    return this.roomService.handlePayosWebhook(body);
  }
}

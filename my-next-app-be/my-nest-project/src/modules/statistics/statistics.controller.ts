// src/statistics/statistics.controller.ts
import {
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { 
  ApiTags, 
  ApiOperation, 
  ApiResponse, 
  ApiBearerAuth 
} from '@nestjs/swagger';
import { StatisticsService } from './statistics.service';
import { CertificatesService } from './certificates.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('Statistics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('statistics')
export class StatisticsController {
  constructor(
    private readonly statisticsService: StatisticsService,
    private readonly certificates: CertificatesService,
  ) {}

  @Get('reminders')
  getReminders(@CurrentUser() user: any) {
    return this.statisticsService.getReminders(user.userId);
  }

  @Get('certificates')
  getCertificates(@CurrentUser() user: any) {
    return this.certificates.list(user.userId);
  }

  @Get('user-stats')
  @ApiOperation({ summary: 'Lấy thống kê tổng quan của user' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved successfully' })
  getUserStats(@CurrentUser() user: any) {
    return this.statisticsService.getUserStats(user.userId);
  }

  @Get('streaks')
  @ApiOperation({ summary: 'Lấy thông tin streaks (chuỗi liên tiếp)' })
  @ApiResponse({ status: 200, description: 'Streaks retrieved successfully' })
  getStreaks(@CurrentUser() user: any) {
    return this.statisticsService.getStreaks(user.userId);
  }

  @Post('check-in')
  @ApiOperation({ summary: 'Điểm danh hôm nay' })
  @ApiResponse({ status: 200, description: 'Check-in successful' })
  @ApiResponse({ status: 400, description: 'Already checked in today' })
  checkIn(@CurrentUser() user: any) {
    return this.statisticsService.checkIn(user.userId);
  }

  @Get('check-in-history')
  @ApiOperation({ summary: 'Lịch sử điểm danh' })
  @ApiResponse({ status: 200, description: 'Check-in history retrieved' })
  getCheckInHistory(
    @CurrentUser() user: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.statisticsService.getCheckInHistory(user.userId, startDate, endDate);
  }
}

import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  ParseIntPipe,
} from '@nestjs/common';
import { 
  ApiTags, 
  ApiOperation, 
  ApiResponse, 
  ApiBearerAuth 
} from '@nestjs/swagger';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { QueryTaskDto } from './dto/query-task.dto';
import { ApplyTaskGroupDto } from './dto/apply-task-group.dto';
import { CopyTasksDto, SaveTaskGroupDto, ScheduleTaskGroupDto } from './dto/task-group.dto';
import { TaskGroupsService } from './task-groups.service';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/authenticated-user';

@ApiTags('Tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tasks')
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
    private readonly groupsService: TaskGroupsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Tạo task mới' })
  @ApiResponse({ status: 201, description: 'Task created successfully' })
  @ApiResponse({ status: 400, description: 'Bad request (time conflict or invalid data)' })
  create(
    @CurrentUser() user: any,
    @Body() createTaskDto: CreateTaskDto,
  ) {
    return this.tasksService.create(user.userId, createTaskDto);
  }

  @Post('apply-group')
  @ApiOperation({ summary: 'Áp dụng nhóm công việc cho ngày kế tiếp' })
  applyGroup(@CurrentUser() user: AuthenticatedUser, @Body() dto: ApplyTaskGroupDto) {
    return this.tasksService.applyGroup(user.userId, dto);
  }

  @Get('groups')
  listGroups(@CurrentUser() user: AuthenticatedUser) {
    return this.groupsService.list(user.userId);
  }

  @Post('groups')
  createGroup(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveTaskGroupDto) {
    return this.groupsService.save(user.userId, dto);
  }

  @Post('groups/today')
  @HttpCode(200)
  today(@CurrentUser() user: AuthenticatedUser) {
    return this.groupsService.today(user.userId);
  }

  @Post('groups/:id/default')
  @HttpCode(200)
  setDefault(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.groupsService.setDefault(user.userId, id === 'none' ? null : id);
  }

  @Patch('groups/:id')
  updateGroup(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: SaveTaskGroupDto) {
    return this.groupsService.save(user.userId, dto, id);
  }

  @Post('groups/:id/apply')
  scheduleGroup(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() dto: ScheduleTaskGroupDto) {
    return this.groupsService.apply(user.userId, id, dto.date);
  }

  @Post('copy')
  copyTasks(@CurrentUser() user: AuthenticatedUser, @Body() dto: CopyTasksDto) {
    return this.tasksService.copyTasks(user.userId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách tasks (có filter)' })
  @ApiResponse({ status: 200, description: 'Tasks retrieved successfully' })
  findAll(
    @CurrentUser() user: any,
    @Query() query: QueryTaskDto,
  ) {
    return this.tasksService.findAll(user.userId, query);
  }

  // ✅ CÁC ROUTE CỐ ĐỊNH PHẢI ĐẶT TRƯỚC :id
  @Get('statistics')
  @ApiOperation({ summary: 'Lấy thống kê tasks' })
  @ApiResponse({ status: 200, description: 'Statistics retrieved successfully' })
  getStatistics(
    @CurrentUser() user: any,
    @Query('date') date?: string,
  ) {
    return this.tasksService.getStatistics(user.userId, date);
  }

  @Get('month/:year/:month')
  @ApiOperation({ summary: 'Lấy tasks theo tháng (cho calendar)' })
  @ApiResponse({ status: 200, description: 'Tasks grouped by date' })
  findByMonth(
    @CurrentUser() user: any,
    @Param('year') year: string,
    @Param('month') month: string,
  ) {
    return this.tasksService.findByMonth(
      user.userId,
      parseInt(year),
      parseInt(month),
    );
  }

  @Get('year/:year')
  getYear(@CurrentUser() user: AuthenticatedUser, @Param('year', ParseIntPipe) year: number) {
    return this.tasksService.getYear(user.userId, year);
  }

  // ✅ :id routes đặt sau cùng
  @Get(':id')
  @ApiOperation({ summary: 'Lấy chi tiết task' })
  @ApiResponse({ status: 200, description: 'Task retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  findOne(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.tasksService.findOne(user.userId, id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật task' })
  @ApiResponse({ status: 200, description: 'Task updated successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' }) // ✅ Fixed: bỏ dấu } thừa
  update(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() updateTaskDto: UpdateTaskDto,
  ) {
    return this.tasksService.update(user.userId, id, updateTaskDto);
  }

  @Patch(':id/toggle-complete')
  @ApiOperation({ summary: 'Toggle trạng thái hoàn thành' })
  @ApiResponse({ status: 200, description: 'Task status toggled' })
  toggleComplete(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.tasksService.toggleComplete(user.userId, id);
  }

  // ✅ Route này PHẢI đặt TRƯỚC DELETE :id
  @Delete('completed/all')
  @ApiOperation({ summary: 'Xóa tất cả tasks đã hoàn thành' })
  @ApiResponse({ status: 200, description: 'Completed tasks deleted' })
  removeCompleted(@CurrentUser() user: any) {
    return this.tasksService.removeCompleted(user.userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa task' })
  @ApiResponse({ status: 204, description: 'Task deleted successfully' })
  @ApiResponse({ status: 404, description: 'Task not found' })
  remove(
    @CurrentUser() user: any,
    @Param('id') id: string,
  ) {
    return this.tasksService.remove(user.userId, id);
  }
}

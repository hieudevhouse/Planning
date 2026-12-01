import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { type AuthenticatedUser, requireAdmin } from '../auth/authenticated-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { UserRole } from './user.schema';

@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateUserDto) {
    requireAdmin(user);
    return this.usersService.create(dto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthenticatedUser) {
    requireAdmin(user);
    return this.usersService.findAll();
  }

  @Get(':id')
  findOne(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    this.requireOwnerOrAdmin(user, id.toLowerCase());
    return this.usersService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const normalizedId = id.toLowerCase();
    this.requireOwnerOrAdmin(user, normalizedId);
    if (dto.role !== undefined || dto.status !== undefined) requireAdmin(user);
    return this.usersService.update(normalizedId, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    requireAdmin(user);
    return this.usersService.remove(id);
  }

  private requireOwnerOrAdmin(user: AuthenticatedUser, id: string) {
    if (user.userId !== id && user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Bạn không có quyền truy cập tài khoản này');
    }
  }
}

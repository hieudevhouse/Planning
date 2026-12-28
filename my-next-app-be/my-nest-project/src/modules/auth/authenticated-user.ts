import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '../users/user.schema';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: UserRole;
  issuedAt?: number;
  loginBinding?: string;
}

export function requireAdmin(user: AuthenticatedUser) {
  if (user.role !== UserRole.ADMIN) {
    throw new ForbiddenException('Chỉ admin mới có quyền thực hiện thao tác này');
  }
}

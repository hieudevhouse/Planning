import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { UserRole, UserStatus } from '../user.schema';

export class CreateUserDto {
    @IsEmail()
    email: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsString()
    @IsOptional()
    description?: string;

    @IsEnum(UserRole)
    @IsOptional()
    role?: UserRole;

    @IsEnum(UserStatus)
    @IsOptional()
    status?: UserStatus;
}

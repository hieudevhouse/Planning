import { IsOptional, IsString, IsBoolean, IsEnum, Matches } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class QueryTaskDto {
  @ApiPropertyOptional({ example: '2026-01-15', description: 'Filter by specific date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'date must be in format YYYY-MM-DD'
  })
  date?: string;

  @ApiPropertyOptional({ example: '2026-01-01', description: 'Filter from date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'startDate must be in format YYYY-MM-DD'
  })
  startDate?: string;

  @ApiPropertyOptional({ example: '2026-01-31', description: 'Filter to date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'endDate must be in format YYYY-MM-DD'
  })
  endDate?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'Filter by completion status' })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value;
  })
  @IsBoolean()
  completed?: boolean;

  @ApiPropertyOptional({ enum: ['low', 'medium', 'high'], description: 'Filter by priority' })
  @IsOptional()
  @IsEnum(['low', 'medium', 'high'])
  priority?: string;
}
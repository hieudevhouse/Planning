import { ArrayMaxSize, IsArray, IsIn, IsNumber, IsOptional, IsString, Length, Matches, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { PartialType } from '@nestjs/mapped-types';

class MilestoneDto {
  @IsString() @Matches(/\S/) @Length(1, 100) name: string;
  @IsNumber() @Min(0.000001) @Max(1e15) target: number;
}

export class CreateGoalDto {
  @IsOptional() @IsIn(['initial', 'added']) plan?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(24) @ValidateNested({ each: true }) @Type(() => MilestoneDto)
  milestones?: MilestoneDto[];
  @IsString() @Length(1, 200) name: string;
  @IsOptional() @IsString() @Length(0, 2000) description?: string;
  @IsIn(['finance', 'career', 'learning', 'health', 'personal', 'business', 'other']) category: string;
  @IsIn(['yearly', 'monthly']) period: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) deadline: string;
  @IsNumber() @Min(0.000001) @Max(1000000000000000) target: number;
  @IsString() @Length(1, 30) unit: string;
  @IsOptional() @IsIn(['low', 'medium', 'high']) priority?: string;
  @IsOptional() @IsIn(['active', 'paused', 'completed']) status?: string;
}
export class UpdateGoalDto extends PartialType(CreateGoalDto) {}
export class GoalEntryDto {
  @IsOptional() @IsIn(['add', 'subtract', 'multiply', 'divide']) operation?: string;
  @IsOptional() @IsNumber() expectedTotal?: number;
  @IsNumber() @Min(0.000001) @Max(1000000000000000) amount: number;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date: string;
  @IsOptional() @IsString() @Length(0, 500) note?: string;
}

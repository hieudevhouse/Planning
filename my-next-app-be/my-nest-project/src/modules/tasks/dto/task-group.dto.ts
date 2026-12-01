import { OmitType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsMongoId, IsOptional, IsString, Length, Matches, ValidateNested } from 'class-validator';
import { CreateTaskDto } from './create-task.dto';

class TaskGroupItemDto extends OmitType(CreateTaskDto, ['date', 'group'] as const) {
  @IsOptional()
  @IsMongoId()
  _id?: string;
}

export class SaveTaskGroupDto {
  @IsString()
  @Length(1, 60)
  @Matches(/\S/)
  name: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => TaskGroupItemDto)
  tasks: TaskGroupItemDto[];
}

export class ScheduleTaskGroupDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;
}

export class CopyTasksDto extends ScheduleTaskGroupDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  sourceDate: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1440)
  @ArrayUnique()
  @IsMongoId({ each: true })
  taskIds: string[];
}

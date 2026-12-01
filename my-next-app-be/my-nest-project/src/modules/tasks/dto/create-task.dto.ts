import { 
  IsString, 
  IsNumber, 
  IsEnum, 
  IsBoolean, 
  IsOptional, 
  Min, 
  Max,
  Matches,
  Length
} from 'class-validator';

export class CreateTaskDto {
  @IsString()
  @Length(1, 200)
  name: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'Date must be in format YYYY-MM-DD'
  })
  date: string;

  @IsNumber()
  @Min(0)
  @Max(1439 / 60)
  start: number;

  @IsNumber()
  @Min(1 / 60)
  @Max(24)
  duration: number;

  @IsEnum(['low', 'medium', 'high'])
  @IsOptional()
  priority?: string;

  @IsString()
  @IsOptional()
  @Length(0, 1000)
  note?: string;

  @IsString()
  @IsOptional()
  @Length(0, 60)
  group?: string;

  // ❌ BỎ field này - không cho phép set completed khi tạo
  // @IsBoolean()
  // @IsOptional()
  // completed?: boolean;
}

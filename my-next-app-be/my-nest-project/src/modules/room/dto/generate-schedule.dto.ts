import { IsDateString, IsNotEmpty, IsNumber, IsArray, ArrayMinSize, ArrayMaxSize, IsMongoId } from 'class-validator';

export class GenerateScheduleDto {
  @IsDateString()
  @IsNotEmpty()
  startDate: string; // YYYY-MM-DD

  @IsDateString()
  @IsNotEmpty()
  endDate: string; // YYYY-MM-DD

  // Mảng 3 userId theo thứ tự xoay vòng
  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(3)
  @IsMongoId({ each: true })
  memberOrder: string[];
}

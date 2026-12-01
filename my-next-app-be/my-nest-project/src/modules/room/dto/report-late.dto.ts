import { IsMongoId, IsNotEmpty, IsDateString, IsOptional, IsString } from 'class-validator';

export class ReportLateDto {
  @IsMongoId()
  @IsNotEmpty()
  userId: string; // Người dậy muộn

  @IsDateString()
  @IsNotEmpty()
  date: string; // YYYY-MM-DD

  @IsString()
  @IsOptional()
  note?: string;
}

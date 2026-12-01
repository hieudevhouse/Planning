import { IsNumber, IsOptional, IsArray, IsMongoId, IsString, Min, Max, ArrayMaxSize, ArrayMinSize, IsDateString } from 'class-validator';

export class UpdateSettingsDto {
  @IsNumber()
  @IsOptional()
  @Min(0)
  fineAmountPerTask?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  fineAmountBedFolding?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(23)
  deadlineHour?: number;

  @IsDateString()
  @IsOptional()
  startDate?: string;

  @IsArray()
  @IsOptional()
  @ArrayMinSize(3)
  @ArrayMaxSize(3)
  @IsMongoId({ each: true })
  memberOrder?: string[];

  @IsString()
  @IsOptional()
  payosClientId?: string;

  @IsString()
  @IsOptional()
  payosApiKey?: string;

  @IsString()
  @IsOptional()
  payosChecksumKey?: string;
}

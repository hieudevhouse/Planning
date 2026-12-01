import { IsString, Length, Matches } from 'class-validator';

export class ApplyTaskGroupDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  sourceDate: string;

  @IsString()
  @Length(1, 60)
  @Matches(/\S/)
  group: string;
}

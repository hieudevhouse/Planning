import { IsInt, IsString, MaxLength, Min } from 'class-validator';

export class SaveDayNoteDto {
  @IsString()
  @MaxLength(140)
  title: string;

  @IsString()
  @MaxLength(20000)
  body: string;

  @IsInt()
  @Min(0)
  version: number;
}

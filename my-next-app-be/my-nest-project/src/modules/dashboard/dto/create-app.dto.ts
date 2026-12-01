import { IsString, IsNotEmpty, IsUrl } from 'class-validator';

export class AddAppDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsUrl()
  @IsNotEmpty()
  url: string;
}
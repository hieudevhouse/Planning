import { IsString, IsNotEmpty, IsMongoId } from 'class-validator';

export class MoveAppDto {
  @IsMongoId()
  @IsNotEmpty()
  fromGroupId: string;

  @IsMongoId()
  @IsNotEmpty()
  toGroupId: string;

  @IsMongoId()
  @IsNotEmpty()
  appId: string;
}
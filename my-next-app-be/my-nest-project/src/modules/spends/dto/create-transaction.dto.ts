// src/transactions/dto/create-transaction.dto.ts
import { IsNotEmpty, IsNumber, IsString, IsEnum, IsDateString, Min } from 'class-validator';

export class CreateTransactionDto {
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  amount: number;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsString()
  @IsNotEmpty()
  category: string;

  @IsDateString()
  @IsNotEmpty()
  date: string;

  @IsEnum(['income', 'expense'])
  @IsNotEmpty()
  type: 'income' | 'expense';
}



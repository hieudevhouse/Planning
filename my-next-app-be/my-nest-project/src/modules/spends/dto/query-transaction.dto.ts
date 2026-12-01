// src/transactions/dto/query-transaction.dto.ts
import { IsOptional, IsEnum, IsDateString } from 'class-validator';

export class QueryTransactionDto {
  @IsOptional()
  @IsEnum(['day', 'month', 'year'])
  viewMode?: 'day' | 'month' | 'year';

  @IsOptional()
  @IsDateString()
  selectedDate?: string;

  @IsOptional()
  @IsEnum(['income', 'expense'])
  type?: 'income' | 'expense';
}
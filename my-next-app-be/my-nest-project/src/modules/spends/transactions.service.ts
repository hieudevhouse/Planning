// src/transactions/transactions.service.ts
import { BadRequestException, Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Transaction, TransactionDocument } from './transaction.schema';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { UpdateTransactionDto } from './dto/update-transaction.dto';
import { QueryTransactionDto } from './dto/query-transaction.dto';

const vietnamOffset = 7 * 60 * 60 * 1000;

function getTransactionPeriod(date: string, mode: NonNullable<QueryTransactionDto['viewMode']>) {
  const parsed = new Date(date);
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(date);
  if (!Number.isFinite(parsed.getTime()) || (dateOnly && parsed.toISOString().slice(0, 10) !== date)) {
    throw new BadRequestException('Ngày thống kê không hợp lệ.');
  }
  const local = dateOnly ? parsed : new Date(parsed.getTime() + vietnamOffset);
  local.setUTCHours(0, 0, 0, 0);
  if (mode === 'month') local.setUTCDate(1);
  if (mode === 'year') local.setUTCMonth(0, 1);

  const next = new Date(local);
  if (mode === 'day') next.setUTCDate(next.getUTCDate() + 1);
  else if (mode === 'month') next.setUTCMonth(next.getUTCMonth() + 1);
  else next.setUTCFullYear(next.getUTCFullYear() + 1);
  return { $gte: new Date(local.getTime() - vietnamOffset), $lt: new Date(next.getTime() - vietnamOffset) };
}

@Injectable()
export class TransactionsService {
  constructor(
    @InjectModel(Transaction.name)
    private transactionModel: Model<TransactionDocument>,
  ) {}

  async create(userId: string, createDto: CreateTransactionDto): Promise<Transaction> {
    const transaction = new this.transactionModel({
      ...createDto,
      userId: new Types.ObjectId(userId),
    });
    return transaction.save();
  }

  async findAll(userId: string, query: QueryTransactionDto): Promise<Transaction[]> {
    const filter: any = { userId: new Types.ObjectId(userId) };

    // Lọc theo type nếu có
    if (query.type) {
      filter.type = query.type;
    }

    if (query.viewMode && query.selectedDate) {
      filter.date = getTransactionPeriod(query.selectedDate, query.viewMode);
    }

    return this.transactionModel
      .find(filter)
      .sort({ date: -1, createdAt: -1 })
      .exec();
  }

  // Changed return type from Transaction to TransactionDocument
  async findOne(id: string, userId: string): Promise<TransactionDocument> {
    const transaction = await this.transactionModel.findById(id).exec();
    
    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    if (transaction.userId.toString() !== userId) {
      throw new ForbiddenException('Access denied');
    }

    return transaction;
  }

  async update(id: string, userId: string, updateDto: UpdateTransactionDto): Promise<Transaction> {
    const transaction = await this.findOne(id, userId);
    
    Object.assign(transaction, updateDto);
    return transaction.save();
  }

  async remove(id: string, userId: string): Promise<void> {
    const transaction = await this.findOne(id, userId);
    await transaction.deleteOne();
  }

  async getStatistics(userId: string, query: QueryTransactionDto) {
    const transactions = await this.findAll(userId, query);

    const totalIncome = transactions
      .filter(tx => tx.type === 'income')
      .reduce((sum, tx) => sum + tx.amount, 0);

    const totalExpense = transactions
      .filter(tx => tx.type === 'expense')
      .reduce((sum, tx) => sum + tx.amount, 0);

    const balance = totalIncome - totalExpense;

    // Thống kê theo danh mục
    const categoryStats = transactions.reduce((acc, tx) => {
      if (!acc[tx.category]) {
        acc[tx.category] = {
          category: tx.category,
          type: tx.type,
          amount: 0,
          count: 0,
        };
      }
      acc[tx.category].amount += tx.amount;
      acc[tx.category].count += 1;
      return acc;
    }, {});

    return {
      totalIncome,
      totalExpense,
      balance,
      categoryStats: Object.values(categoryStats),
      transactionCount: transactions.length,
    };
  }
}

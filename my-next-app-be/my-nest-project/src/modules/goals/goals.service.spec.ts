import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { GoalsService } from './goals.service';
import { goalProgress } from './goal-math';

describe('GoalsService', () => {
  const owner = new Types.ObjectId().toString();
  const goalId = new Types.ObjectId().toString();
  const model = { findOne: jest.fn(), create: jest.fn(), deleteOne: jest.fn() };
  const service = new GoalsService(model as never);
  const goal = { name: 'Learn', category: 'learning', period: 'yearly', startDate: '2028-02-29', deadline: '2028-12-31', target: 365, unit: 'hours' };

  beforeEach(() => jest.resetAllMocks());

  it('accepts leap days and stores the authenticated owner', async () => {
    model.create.mockResolvedValue(goal);
    await service.create(owner, goal);
    expect(model.create).toHaveBeenCalledWith(expect.objectContaining({ userId: new Types.ObjectId(owner), startDate: '2028-02-29' }));
  });
  it('rejects invalid dates and reversed periods', async () => {
    await expect(service.create(owner, { ...goal, startDate: '2027-02-29' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create(owner, { ...goal, deadline: '2028-01-01' })).rejects.toBeInstanceOf(BadRequestException);
    expect(model.create).not.toHaveBeenCalled();
  });
  it('scopes progress entries to the authenticated user', async () => {
    model.findOne.mockResolvedValue(null);
    await expect(service.addEntry(owner, goalId, { amount: 10, date: '2028-02-29' })).rejects.toBeInstanceOf(NotFoundException);
    expect(model.findOne).toHaveBeenCalledWith({ _id: new Types.ObjectId(goalId), userId: new Types.ObjectId(owner) });
  });
  it('applies the four operations in order, treating legacy entries as addition', () => {
    const entries = [{ amount: 0.1 }, { operation: 'add', amount: 0.2 }, { operation: 'subtract', amount: 0.1 },
      { operation: 'multiply', amount: 6 }, { operation: 'divide', amount: 2 }];
    expect(goalProgress({ entries, unit: 'km', target: 1 })).toMatchObject({
      balances: [0.1, 0.3, 0.2, 1.2, 0.6], percent: 60, difference: 0.4,
    });
    expect(goalProgress({ entries: [{ amount: 101 }, { operation: 'divide', amount: 2 }], target: 40, unit: 'VNĐ' }))
      .toMatchObject({ total: 51, percent: 127.5, bar: 100, reached: true });
    expect(() => goalProgress({ entries: [{ operation: 'divide', amount: 0 }], target: 1, unit: 'km' })).toThrow();
  });
  it('rejects stale previews and locks the goal when the target is reached', async () => {
    const record = { ...goal, entries: [{ amount: 360 }], status: 'active', save: jest.fn() };
    model.findOne.mockResolvedValue(record);
    const entry = { amount: 5, date: goal.startDate };
    await expect(service.addEntry(owner, goalId, { ...entry, expectedTotal: 350 })).rejects.toBeInstanceOf(ConflictException);
    expect(record.save).not.toHaveBeenCalled();
    await service.addEntry(owner, goalId, { ...entry, expectedTotal: 360 });
    expect(record.status).toBe('completed');
    expect(record.save).toHaveBeenCalledTimes(1);
  });
  it('checks cumulative milestone ranges', async () => {
    for (const values of [[90, 80], [30, 366], [20, 20]]) {
      await expect(service.create(owner, { ...goal, milestones: values.map(target => ({ name: 'Q', target })) }))
        .rejects.toBeInstanceOf(BadRequestException);
    }
  });
  it('returns a conflict for every mutation on completed goals', async () => {
    const save = jest.fn();
    model.findOne.mockResolvedValue({ ...goal, status: 'completed', save });
    const entryId = new Types.ObjectId().toString();
    await expect(service.update(owner, goalId, { name: 'Changed' })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.addEntry(owner, goalId, { amount: 10, date: '2028-02-29' })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.removeEntry(owner, goalId, entryId)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.remove(owner, goalId)).rejects.toBeInstanceOf(ConflictException);
    expect(save).not.toHaveBeenCalled();
    expect(model.deleteOne).not.toHaveBeenCalled();
  });
});

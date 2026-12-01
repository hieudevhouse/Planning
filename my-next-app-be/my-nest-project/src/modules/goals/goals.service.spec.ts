import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { GoalsService } from './goals.service';

describe('GoalsService', () => {
  const owner = new Types.ObjectId().toString();
  const goalId = new Types.ObjectId().toString();
  const model = { aggregate: jest.fn(), create: jest.fn(), findOneAndUpdate: jest.fn(), deleteOne: jest.fn() };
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
    model.findOneAndUpdate.mockResolvedValue(null);
    model.aggregate.mockResolvedValue([]);
    await expect(service.addEntry(owner, goalId, { amount: 10, date: '2028-02-29' })).rejects.toBeInstanceOf(NotFoundException);
    expect(model.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ _id: new Types.ObjectId(goalId), userId: new Types.ObjectId(owner), $expr: expect.any(Object) }),
      { $push: { entries: { amount: 10, date: '2028-02-29' } } },
      { returnDocument: 'after', runValidators: true },
    );
  });
  it('returns a conflict for every mutation on completed goals', async () => {
    model.aggregate.mockResolvedValue([{ ...goal, status: 'completed' }]);
    model.findOneAndUpdate.mockResolvedValue(null);
    model.deleteOne.mockResolvedValue({ deletedCount: 0 });
    const entryId = new Types.ObjectId().toString();
    await expect(service.update(owner, goalId, { name: 'Changed' })).rejects.toBeInstanceOf(ConflictException);
    expect(model.findOneAndUpdate).not.toHaveBeenCalled();
    await expect(service.addEntry(owner, goalId, { amount: 10, date: '2028-02-29' })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.removeEntry(owner, goalId, entryId)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.remove(owner, goalId)).rejects.toBeInstanceOf(ConflictException);
  });
});

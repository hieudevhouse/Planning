import { Types } from 'mongoose';
import { planningDay } from '../../common/planning-time';
import { TaskGroupsService } from './task-groups.service';

describe('daily default group', () => {
  const user = new Types.ObjectId().toString();
  const group = { name: 'Default', _id: new Types.ObjectId(), tasks: [{ name: 'Study' }] };
  const tasks = { findAll: jest.fn(), scheduleCopies: jest.fn() };
  const groups = { findOne: jest.fn() };
  const plans = { findById: jest.fn(), updateOne: jest.fn() };
  const service = new TaskGroupsService(groups as never, plans as never, tasks as never);

  beforeEach(() => {
    jest.resetAllMocks();
    tasks.findAll.mockResolvedValue([]);
    plans.findById.mockReturnValue({ lean: async () => null });
    groups.findOne.mockReturnValue({ sort: () => ({ lean: async () => group }) });
    tasks.scheduleCopies.mockResolvedValue({ copied: ['Study'], existing: [] });
  });

  it('never touches a day with existing tasks', async () => {
    tasks.findAll.mockResolvedValue([{ name: 'Manual' }]);
    expect(await service.today(user)).toEqual({ tasks: [{ name: 'Manual' }] });
    expect(tasks.scheduleCopies).not.toHaveBeenCalled();
  });
  it('uses the named default for an empty day and remembers it', async () => {
    const date = planningDay();
    await service.today(user);
    expect(groups.findOne).toHaveBeenCalledWith({ userId: user, name: expect.any(RegExp) });
    expect(tasks.scheduleCopies).toHaveBeenCalledWith(user, date, [{ name: 'Study', group: 'Default' }], true);
    expect(plans.updateOne).toHaveBeenCalledWith({ _id: user }, expect.objectContaining({ $max: { lastApplied: date } }), { upsert: true });
  });
  it('respects an explicit selection, a disabled default and an intentionally cleared day', async () => {
    plans.findById.mockReturnValueOnce({ lean: async () => ({ groupId: null }) })
      .mockReturnValueOnce({ lean: async () => ({ lastApplied: planningDay() }) })
      .mockReturnValueOnce({ lean: async () => ({ groupId: group._id, lastApplied: '2020-01-01' }) });
    await service.today(user);
    await service.today(user);
    expect(tasks.scheduleCopies).not.toHaveBeenCalled();
    await service.today(user);
    expect(groups.findOne).toHaveBeenCalledWith({ userId: user, _id: group._id });
  });
});

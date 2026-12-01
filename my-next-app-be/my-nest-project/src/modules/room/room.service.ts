import {
  Injectable,
  NotFoundException,
  BadRequestException,
  BadGatewayException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomInt } from 'node:crypto';
import { PayOS, type Webhook, type WebhookData } from '@payos/node';

import {
  ChoreAssignment,
  ChoreAssignmentDocument,
  TaskType,
} from './schemas/chore-assignment.schema';
import {
  BedFolding,
  BedFoldingDocument,
} from './schemas/bed-folding.schema';
import { Fine, FineDocument, FineSourceType } from './schemas/fine.schema';
import {
  RoomSettings,
  RoomSettingsDocument,
} from './schemas/room-settings.schema';
import { GenerateScheduleDto } from './dto/generate-schedule.dto';
import { ReportLateDto } from './dto/report-late.dto';
import { UpdateSettingsDto } from './dto/update-settings.dto';
import { AuthenticatedUser } from '../auth/authenticated-user';
import { UserRole } from '../users/user.schema';

@Injectable()
export class RoomService {
  constructor(
    @InjectModel(ChoreAssignment.name)
    private choreModel: Model<ChoreAssignmentDocument>,
    @InjectModel(BedFolding.name)
    private bedFoldingModel: Model<BedFoldingDocument>,
    @InjectModel(Fine.name)
    private fineModel: Model<FineDocument>,
    @InjectModel(RoomSettings.name)
    private settingsModel: Model<RoomSettingsDocument>,
  ) {}

  // ─────────────────────────────────────────
  // SETTINGS
  // ─────────────────────────────────────────

  async getSettings(): Promise<RoomSettings> {
    let settings = await this.settingsModel.findOne().populate('memberOrder', 'name email');
    if (!settings) {
      // Tạo default nếu chưa có
      settings = await this.settingsModel.create({
        startDate: new Date().toISOString().split('T')[0],
        fineAmountPerTask: 10000,
        fineAmountBedFolding: 5000,
        deadlineHour: 22,
        memberOrder: [],
      });
    }
    return settings;
  }

  async updateSettings(dto: UpdateSettingsDto): Promise<RoomSettings> {
    const { memberOrder, ...settingsUpdate } = dto;
    const updates = memberOrder
      ? { ...settingsUpdate, memberOrder: memberOrder.map((id) => new Types.ObjectId(id)) }
      : settingsUpdate;
    let settings = await this.settingsModel.findOne();
    if (!settings) {
      settings = await this.settingsModel.create({
        startDate: dto.startDate || new Date().toISOString().split('T')[0],
        ...updates,
      });
    } else {
      settings.set(updates);
      await settings.save();
    }
    return settings.populate('memberOrder', 'name email');
  }

  async getPublicSettings(settings?: RoomSettings) {
    const room = settings ?? await this.getSettings();
    return {
      fineAmountPerTask: room.fineAmountPerTask,
      fineAmountBedFolding: room.fineAmountBedFolding,
      deadlineHour: room.deadlineHour,
      startDate: room.startDate,
      memberOrder: room.memberOrder,
      payosConfigured: Boolean(this.getPayosCredentials(room)),
    };
  }

  // ─────────────────────────────────────────
  // CHORES - Lịch phân công
  // ─────────────────────────────────────────

  // Tạo lịch tự động cho khoảng thời gian
  async generateSchedule(dto: GenerateScheduleDto) {
    const { startDate, endDate, memberOrder } = dto;

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start > end) {
      throw new BadRequestException('startDate phải trước endDate');
    }

    const chores: any[] = [];
    let dayIndex = 0;
    const current = new Date(start);

    while (current <= end) {
      const dateStr = current.toISOString().split('T')[0];
      const assignedUserId = memberOrder[dayIndex % 3];

      // Kiểm tra ngày này đã có lịch chưa - nếu có thì skip
      const existing = await this.choreModel.findOne({ date: dateStr });
      if (!existing) {
        chores.push({
          date: dateStr,
          assignedUserId: new Types.ObjectId(assignedUserId),
          dayIndex,
          tasks: [
            { type: TaskType.CLEANING, completed: false, completedAt: null },
            { type: TaskType.COOKING, completed: false, completedAt: null },
          ],
          isOverdue: false,
          fineCreated: false,
        });
      }

      dayIndex++;
      current.setDate(current.getDate() + 1);
    }

    if (chores.length > 0) {
      await this.choreModel.insertMany(chores);
    }

    // Lưu memberOrder vào settings
    await this.updateSettings({ memberOrder, startDate });

    return {
      message: `Đã tạo lịch cho ${chores.length} ngày`,
      created: chores.length,
    };
  }

  // Lấy lịch hôm nay (tất cả thành viên)
  async getTodayChores() {
    const today = new Date().toISOString().split('T')[0];
    const chore = await this.choreModel
      .findOne({ date: today })
      .populate('assignedUserId', 'name email');

    const bedFoldings = await this.bedFoldingModel
      .find({ date: today })
      .populate('assignedUserId', 'name email')
      .populate('reportedBy', 'name email');

    return { date: today, chore, bedFoldings };
  }

  // Lấy lịch theo tuần
  async getWeekChores(weekStart?: string) {
    let start: Date;
    if (weekStart) {
      start = new Date(weekStart);
    } else {
      start = new Date();
      const day = start.getDay();
      const diff = day === 0 ? -6 : 1 - day; // Thứ 2 đầu tuần
      start.setDate(start.getDate() + diff);
    }

    const dates: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      dates.push(d.toISOString().split('T')[0]);
    }

    const chores = await this.choreModel
      .find({ date: { $in: dates } })
      .populate('assignedUserId', 'name email')
      .sort({ date: 1 });

    const bedFoldings = await this.bedFoldingModel
      .find({ date: { $in: dates } })
      .populate('assignedUserId', 'name email')
      .sort({ date: 1 });

    // Group by date
    const result = dates.map((date) => ({
      date,
      chore: chores.find((c) => c.date === date) || null,
      bedFoldings: bedFoldings.filter((b) => b.date === date),
    }));

    return result;
  }

  // Lấy lịch của cá nhân (tôi)
  async getMyChores(userId: string) {
    const today = new Date().toISOString().split('T')[0];
    const sevenDaysLater = new Date();
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);
    const endDate = sevenDaysLater.toISOString().split('T')[0];

    const chores = await this.choreModel
      .find({
        assignedUserId: new Types.ObjectId(userId),
        date: { $gte: today, $lte: endDate },
      })
      .sort({ date: 1 });

    const bedFoldings = await this.bedFoldingModel
      .find({
        assignedUserId: new Types.ObjectId(userId),
        date: { $gte: today },
      })
      .sort({ date: 1 });

    return { chores, bedFoldings };
  }

  // Đánh dấu hoàn thành một task trong ngày
  async completeTask(choreId: string, taskType: TaskType, user: AuthenticatedUser) {
    const chore = await this.choreModel.findById(choreId);
    if (!chore) throw new NotFoundException('Không tìm thấy lịch phân công');

    this.requireAssigneeOrAdmin(user, chore.assignedUserId);
    const task = chore.tasks.find((t) => t.type === taskType);
    if (!task) throw new NotFoundException('Không tìm thấy công việc này');

    if (task.completed) {
      throw new BadRequestException('Công việc này đã được hoàn thành rồi');
    }

    task.completed = true;
    task.completedAt = new Date();

    await chore.save();
    return chore;
  }

  // Hoán đổi lịch giữa 2 người trong 1 ngày (admin)
  async swapChore(date: string, fromUserId: string, toUserId: string) {
    const chore = await this.choreModel.findOne({ date });
    if (!chore) throw new NotFoundException(`Không có lịch cho ngày ${date}`);

    if (chore.assignedUserId.toString() !== fromUserId) {
      throw new BadRequestException(
        'Người được chỉ định không phải người có lịch ngày này',
      );
    }

    chore.assignedUserId = new Types.ObjectId(toUserId);
    await chore.save();

    return { message: 'Đã hoán đổi lịch thành công', chore };
  }

  // ─────────────────────────────────────────
  // BED FOLDING - Gấp chăn
  // ─────────────────────────────────────────

  // Admin báo cáo người dậy muộn
  async reportLate(dto: ReportLateDto, reportedByUserId: string) {
    const existing = await this.bedFoldingModel.findOne({
      date: dto.date,
      assignedUserId: new Types.ObjectId(dto.userId),
    });

    if (existing) {
      throw new BadRequestException(
        'Người này đã được báo cáo dậy muộn ngày này rồi',
      );
    }

    const bedFolding = await this.bedFoldingModel.create({
      date: dto.date,
      assignedUserId: new Types.ObjectId(dto.userId),
      reportedBy: new Types.ObjectId(reportedByUserId),
      completed: false,
      completedAt: null,
      isOverdue: false,
      fineCreated: false,
    });

    return bedFolding.populate(['assignedUserId', 'reportedBy']);
  }

  // Đánh dấu đã gấp chăn
  async completeBedFolding(bedFoldingId: string, user: AuthenticatedUser) {
    const bf = await this.bedFoldingModel.findById(bedFoldingId);
    if (!bf) throw new NotFoundException('Không tìm thấy record gấp chăn');

    this.requireAssigneeOrAdmin(user, bf.assignedUserId);
    if (bf.completed) {
      throw new BadRequestException('Đã gấp chăn rồi!');
    }

    bf.completed = true;
    bf.completedAt = new Date();
    await bf.save();

    return bf;
  }

  // ─────────────────────────────────────────
  // FINES - Tiền phạt
  // ─────────────────────────────────────────

  // Tạo fine thủ công (admin gọi sau deadline)
  async createFine(
    userId: string,
    amount: number,
    reason: string,
    sourceType: FineSourceType,
    sourceId: string,
    date: string,
  ) {
    const fine = await this.fineModel.create({
      userId: new Types.ObjectId(userId),
      reason,
      amount,
      date,
      sourceType,
      sourceId: new Types.ObjectId(sourceId),
      paid: false,
    });
    return fine;
  }

  // Tự động tạo fine cho lịch quá deadline
  async processOverdueFines() {
    const settings = await this.getSettings();
    const today = new Date().toISOString().split('T')[0];
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    let finesCreated = 0;

    // Xử lý chores quá hạn
    const overdueChores = await this.choreModel.find({
      date: yesterdayStr,
      fineCreated: false,
    });

    for (const chore of overdueChores) {
      const incompleteTasks = chore.tasks.filter((t) => !t.completed);
      for (const task of incompleteTasks) {
        await this.createFine(
          chore.assignedUserId.toString(),
          settings.fineAmountPerTask,
          `Không hoàn thành ${task.type === TaskType.CLEANING ? 'dọn dẹp' : 'nấu cơm'} ngày ${yesterdayStr}`,
          FineSourceType.CHORE,
          (chore._id as any).toString(),
          yesterdayStr,
        );
        finesCreated++;
      }
      chore.isOverdue = true;
      chore.fineCreated = true;
      await chore.save();
    }

    // Xử lý bed folding quá hạn
    const overdueBedFolding = await this.bedFoldingModel.find({
      date: yesterdayStr,
      completed: false,
      fineCreated: false,
    });

    for (const bf of overdueBedFolding) {
      await this.createFine(
        bf.assignedUserId.toString(),
        settings.fineAmountBedFolding,
        `Không gấp chăn ngày ${yesterdayStr}`,
        FineSourceType.BED_FOLDING,
        (bf._id as any).toString(),
        yesterdayStr,
      );
      bf.isOverdue = true;
      bf.fineCreated = true;
      await bf.save();
      finesCreated++;
    }

    return { message: `Đã xử lý ${finesCreated} vi phạm`, finesCreated };
  }

  // Lấy danh sách phạt của tôi
  async getMyFines(userId: string) {
    return this.fineModel
      .find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 });
  }

  // Lấy tất cả phạt (admin)
  async getAllFines() {
    return this.fineModel
      .find()
      .populate('userId', 'name email')
      .sort({ createdAt: -1 });
  }

  // Lấy tổng hợp phạt theo user (admin dashboard)
  async getFinesSummary() {
    const summary = await this.fineModel.aggregate([
      {
        $group: {
          _id: '$userId',
          totalAmount: { $sum: '$amount' },
          unpaidAmount: {
            $sum: { $cond: [{ $eq: ['$paid', false] }, '$amount', 0] },
          },
          totalCount: { $sum: 1 },
          unpaidCount: {
            $sum: { $cond: [{ $eq: ['$paid', false] }, 1, 0] },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'user',
        },
      },
      { $unwind: '$user' },
      {
        $project: {
          userId: '$_id',
          userName: '$user.name',
          userEmail: '$user.email',
          totalAmount: 1,
          unpaidAmount: 1,
          totalCount: 1,
          unpaidCount: 1,
        },
      },
      { $sort: { unpaidAmount: -1 } },
    ]);
    return summary;
  }

  // Tạo PayOS payment link để thanh toán phạt
  async createPaymentLink(fineId: string, user: AuthenticatedUser) {
    const fine = await this.fineModel.findById(fineId);
    if (!fine) throw new NotFoundException('Không tìm thấy khoản phạt');
    this.requireAssigneeOrAdmin(user, fine.userId);
    if (fine.paid) throw new BadRequestException('Khoản phạt này đã được thanh toán');

    const payos = await this.makePayosClient();
    if (fine.payosPaymentLinkId) {
      const existing = await payos.paymentRequests.get(fine.payosPaymentLinkId).catch(() => {
        throw new BadGatewayException('Không thể kiểm tra liên kết thanh toán PayOS');
      });
      if (existing.status === 'PAID') {
        throw new ConflictException('PayOS đã ghi nhận thanh toán, vui lòng tải lại sau');
      }
      if (['PENDING', 'UNDERPAID', 'PROCESSING'].includes(existing.status)) {
        return this.paymentDetails(fine);
      }
    }
    const frontendUrl = process.env.FRONTEND_URL ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000');

    const orderCode = randomInt(1, 100_000_000_000_000);
    const paymentData = {
      orderCode,
      amount: fine.amount,
      description: 'Phat phong tro',
      returnUrl: new URL('/room?tab=fines&paid=true', frontendUrl).href,
      cancelUrl: new URL('/room?tab=fines&cancelled=true', frontendUrl).href,
    };

    const paymentLinkRes = await payos.paymentRequests.create(paymentData).catch(() => {
      throw new BadGatewayException('Không thể tạo liên kết thanh toán PayOS');
    });

    const updated = await this.fineModel.findOneAndUpdate(
      { _id: fine._id, paid: false, payosOrderCode: fine.payosOrderCode ?? null },
      {
        payosOrderCode: orderCode,
        payosPaymentLinkId: paymentLinkRes.paymentLinkId,
        payosQrCode: paymentLinkRes.qrCode,
        payosCheckoutUrl: paymentLinkRes.checkoutUrl,
      },
      { new: true },
    );
    if (!updated) {
      // This link was never sent to the customer. Keep the link saved by the other request.
      await payos.paymentRequests.cancel(paymentLinkRes.paymentLinkId).catch(() => undefined);
      throw new ConflictException('Khoản phạt vừa thay đổi, vui lòng tải lại và thử lại');
    }
    return this.paymentDetails(updated);
  }

  private paymentDetails(fine: FineDocument) {
    return {
      fineId: fine._id,
      amount: fine.amount,
      reason: fine.reason,
      orderCode: fine.payosOrderCode,
      qrCode: fine.payosQrCode,
      checkoutUrl: fine.payosCheckoutUrl,
    };
  }

  // PayOS Webhook - xác nhận thanh toán thành công
  async handlePayosWebhook(webhook: Webhook) {
    const payos = await this.makePayosClient();
    let payment: WebhookData;
    try {
      payment = await payos.webhooks.verify(webhook);
    } catch {
      throw new BadRequestException('PayOS webhook không hợp lệ');
    }
    if (payment.code !== '00' || payment.currency !== 'VND') {
      return { message: 'Payment not successful' };
    }
    const fine = await this.fineModel.findOneAndUpdate(
      {
        payosOrderCode: payment.orderCode,
        payosPaymentLinkId: payment.paymentLinkId,
        amount: payment.amount,
        paid: false,
      },
      { paid: true, paidAt: new Date() },
    );
    if (!fine) return { message: 'No matching unpaid fine' };
    return { message: 'Payment confirmed', fineId: fine._id };
  }

  private getPayosCredentials(settings: RoomSettings) {
    const env = {
      clientId: process.env.PAYOS_CLIENT_ID,
      apiKey: process.env.PAYOS_API_KEY,
      checksumKey: process.env.PAYOS_CHECKSUM_KEY,
    };
    if (env.clientId && env.apiKey && env.checksumKey) return env;
    const {
      payosClientId: clientId,
      payosApiKey: apiKey,
      payosChecksumKey: checksumKey,
    } = settings;
    return clientId && apiKey && checksumKey ? { clientId, apiKey, checksumKey } : null;
  }

  private async makePayosClient() {
    const credentials = this.getPayosCredentials(await this.getSettings());
    if (!credentials) {
      throw new BadRequestException('Admin chưa cấu hình PayOS. Vui lòng liên hệ admin.');
    }
    return new PayOS({ ...credentials, timeout: 10_000, maxRetries: 0 });
  }

  private requireAssigneeOrAdmin(user: AuthenticatedUser, assigneeId: Types.ObjectId) {
    if (user.role !== UserRole.ADMIN && !assigneeId.equals(user.userId)) {
      throw new ForbiddenException('Bạn không có quyền thực hiện thao tác này');
    }
  }

  // Admin xác nhận đã thu tiền thủ công
  async markFinePaid(fineId: string) {
    const fine = await this.fineModel.findById(fineId);
    if (!fine) throw new NotFoundException('Không tìm thấy khoản phạt');

    fine.paid = true;
    fine.paidAt = new Date();
    await fine.save();

    return { message: 'Đã xác nhận thanh toán', fine };
  }

  // ─────────────────────────────────────────
  // OVERVIEW - Dashboard tổng quan
  // ─────────────────────────────────────────

  async getRoomOverview() {
    const today = new Date().toISOString().split('T')[0];

    const [todayChore, todayBedFoldings, totalUnpaidFines, settings] =
      await Promise.all([
        this.choreModel
          .findOne({ date: today })
          .populate('assignedUserId', 'name email'),
        this.bedFoldingModel
          .find({ date: today })
          .populate('assignedUserId', 'name email'),
        this.fineModel.aggregate([
          { $match: { paid: false } },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        this.getSettings(),
      ]);

    return {
      today,
      todayChore,
      todayBedFoldings,
      totalUnpaidFines: totalUnpaidFines[0]?.total || 0,
      settings: {
        fineAmountPerTask: settings.fineAmountPerTask,
        fineAmountBedFolding: settings.fineAmountBedFolding,
        deadlineHour: settings.deadlineHour,
      },
    };
  }
}

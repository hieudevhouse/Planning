import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Error as MongooseError, Model, Types, mongo } from 'mongoose';
import { Dashboard } from './dashboard.schema';
import { AddAppDto } from './dto/create-app.dto';
import { CreateDashboardDto } from './dto/create-dashboard.dto';
import { MoveAppDto } from './dto/move-app.dto';

@Injectable()
export class DashboardService {
  constructor(@InjectModel(Dashboard.name) private readonly dashboards: Model<Dashboard>) {}

  async findAll(userId: string) {
    const dashboard = await this.dashboards.findById(new Types.ObjectId(userId), { groups: 1 }).lean();
    return dashboard?.groups ?? [];
  }

  createGroup(userId: string, dto: CreateDashboardDto) {
    return this.change(userId, dashboard => {
      const group = dashboard.groups.create({ categoryName: dto.categoryName, apps: [] });
      dashboard.groups.push(group);
      return group;
    });
  }

  removeGroup(userId: string, groupId: string) {
    return this.change(userId, dashboard => {
      const group = this.findGroup(dashboard, groupId);
      group.deleteOne();
      return { message: 'Đã xóa nhóm.', group };
    });
  }

  addApp(userId: string, groupId: string, dto: AddAppDto) {
    return this.change(userId, dashboard => {
      const group = this.findGroup(dashboard, groupId);
      group.apps.push(group.apps.create({ name: dto.name, url: dto.url }));
      return group;
    });
  }

  removeApp(userId: string, groupId: string, appId: string) {
    return this.change(userId, dashboard => {
      const group = this.findGroup(dashboard, groupId);
      const app = group.apps.id(appId);
      if (!app) throw new NotFoundException('Không tìm thấy ứng dụng.');
      app.deleteOne();
      return group;
    });
  }

  moveApp(userId: string, { fromGroupId, toGroupId, appId }: MoveAppDto) {
    return this.change(userId, dashboard => {
      const from = this.findGroup(dashboard, fromGroupId);
      const to = this.findGroup(dashboard, toGroupId);
      const app = from.apps.id(appId);
      if (!app && !to.apps.id(appId)) throw new NotFoundException('Không tìm thấy ứng dụng.');
      if (app && !from._id.equals(to._id)) {
        to.apps.push(to.apps.create({ _id: app._id, name: app.name, url: app.url }));
        app.deleteOne();
      }
      return { message: 'Đã di chuyển ứng dụng.' };
    });
  }

  private findGroup(dashboard: Dashboard, groupId: string) {
    const group = dashboard.groups.id(groupId);
    if (!group) throw new NotFoundException('Không tìm thấy nhóm ứng dụng.');
    return group;
  }

  private async change<T>(userId: string, mutate: (dashboard: Dashboard) => T): Promise<T> {
    const owner = new Types.ObjectId(userId);
    for (let attempt = 0; attempt < 4; attempt++) {
      const dashboard = await this.dashboards.findById(owner) ?? new this.dashboards({ _id: owner });
      const result = mutate(dashboard);
      try {
        if (dashboard.isNew || dashboard.isModified()) await dashboard.save();
        return result;
      } catch (error) {
        const concurrentInsert = error instanceof mongo.MongoServerError && error.code === 11000;
        if (!(error instanceof MongooseError.VersionError) && !concurrentInsert) throw error;
      }
    }
    throw new ConflictException('Danh sách ứng dụng vừa thay đổi. Hãy thử lại.');
  }
}

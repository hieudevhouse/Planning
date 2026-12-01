import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, isObjectIdOrHexString } from 'mongoose';
import { User, UserStatus } from './user.schema';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

interface VerifiedGoogleAccount {
  sub: string;
  email: string;
  name: string;
  authoritativeEmail: boolean;
}

function isDuplicateKey(error: unknown) {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 11000);
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<User>,
  ) {}

  async findOrLinkGoogleAccount({ sub, email, name, authoritativeEmail }: VerifiedGoogleAccount) {
    await this.userModel.init();

    const linked = await this.userModel.findOne({ googleSub: sub });
    if (linked) return linked;

    const existing = await this.userModel.findOne({ email }).select('+googleSub');
    if (existing) {
      if (existing.status !== UserStatus.ACTIVE) {
        throw new ForbiddenException('Tài khoản đã bị khóa hoặc chưa kích hoạt');
      }
      if (existing.googleSub === sub) return existing;
      if (existing.googleSub || !authoritativeEmail) {
        throw new ConflictException('Không thể tự động liên kết tài khoản cũ');
      }

      try {
        const updated = await this.userModel.findOneAndUpdate(
          { _id: existing._id, email, googleSub: { $exists: false }, status: UserStatus.ACTIVE },
          { $set: { googleSub: sub } },
          { returnDocument: 'after' },
        );
        if (updated) return updated;
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
    } else {
      try {
        return await this.userModel.create({ name, email, googleSub: sub });
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
    }

    // Another callback may have attached this identity while this request was in flight.
    const concurrent = await this.userModel.findOne({ googleSub: sub });
    if (concurrent) return concurrent;
    throw new ConflictException('Không thể liên kết tài khoản cũ');
  }

  async findById(id: string): Promise<User | null> {
    if (!isObjectIdOrHexString(id)) return null;
    return this.userModel.findById(id).exec();
  }

  async create(dto: CreateUserDto) {
    try {
      return await this.userModel.create(dto);
    } catch (error) {
      if (isDuplicateKey(error)) throw new BadRequestException('Email đã tồn tại');
      throw error;
    }
  }

  findAll() {
    return this.userModel.find();
  }

  async findOne(id: string) {
    const user = await this.findById(id);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async update(id: string, dto: UpdateUserDto) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException('User not found');
    const user = await this.userModel.findByIdAndUpdate(id, dto, {
      returnDocument: 'after',
      runValidators: true,
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async remove(id: string) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException('User not found');
    const user = await this.userModel.findByIdAndDelete(id);
    if (!user) throw new NotFoundException('User not found');
    return { message: 'Delete success' };
  }
}

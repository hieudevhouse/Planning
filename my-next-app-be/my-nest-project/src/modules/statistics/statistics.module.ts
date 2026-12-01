// src/statistics/statistics.module.ts
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { StatisticsController } from './statistics.controller';
import { StatisticsService } from './statistics.service';
import { CertificatesService } from './certificates.service';
import { Certificate, CertificateSchema } from './schemas/certificate.schema';
import { CheckIn, CheckInSchema } from './schemas/check-in.schema';
import { Task, TaskSchema } from '../tasks/schemas/task.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CheckIn.name, schema: CheckInSchema },
      { name: Task.name, schema: TaskSchema },
      { name: Certificate.name, schema: CertificateSchema },
    ]),
  ],
  controllers: [StatisticsController],
  providers: [StatisticsService, CertificatesService],
  exports: [StatisticsService],
})
export class StatisticsModule {}

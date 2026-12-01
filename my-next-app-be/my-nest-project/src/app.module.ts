import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { configDB } from './config/configDB';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { TransactionsModule } from './modules/spends/transactions.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { StatisticsModule } from './modules/statistics/statistics.module';
import { RoomModule } from './modules/room/room.module';
import { GoalsModule } from './modules/goals/goals.module';
import { DayNotesModule } from './modules/day-notes/day-notes.module';


@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: configDB,
    }),

    UsersModule,
    AuthModule,
    TransactionsModule,
    DashboardModule,
    TasksModule,
    StatisticsModule,
    RoomModule,
    GoalsModule,
    DayNotesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

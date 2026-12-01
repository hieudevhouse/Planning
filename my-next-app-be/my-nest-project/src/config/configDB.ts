import { ConfigService } from '@nestjs/config';
import { MongooseModuleOptions } from '@nestjs/mongoose';
import { readRequiredEnv } from './environment';

export const configDB = (
  configService: ConfigService,
): MongooseModuleOptions => ({
  uri: readRequiredEnv(configService, 'MONGO_URI'),
  maxPoolSize: 10,
  minPoolSize: 0,
  maxIdleTimeMS: 60_000,
  serverSelectionTimeoutMS: 5_000,
  retryAttempts: 1,
});

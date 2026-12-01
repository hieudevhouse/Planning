import { ConfigService } from '@nestjs/config';

export function readRequiredEnv(config: ConfigService, key: string) {
  const value = config.get<string>(key)?.trim();
  if (!value) throw new Error(`${key} must be configured`);
  return value;
}

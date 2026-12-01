import { createApi } from './http';

async function bootstrap() {
  const app = await createApi();
  const port = Number(process.env.PORT || 3001);
  await app.listen(port, '0.0.0.0');
}

void bootstrap();

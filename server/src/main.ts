import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { join } from 'path';
import { ListingsModule } from './listings/listings.module';

async function bootstrap() {
  try {
    process.loadEnvFile('../.env');
  } catch {
  }
  const app = await NestFactory.create<NestExpressApplication>(ListingsModule);
  app.enableCors({ origin: 'http://localhost:5500' });
  if (process.env.APP_DIR) serveApp(app, process.env.APP_DIR);
  await app.listen(process.env.PORT ?? 3000);
}

function serveApp(app: NestExpressApplication, dir: string) {
  app.setGlobalPrefix('api');
  app.useStaticAssets(dir);
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' || /^\/api(\/|$)/.test(req.path)) return next();
    res.sendFile(join(dir, 'index.html'));
  });
}

bootstrap();

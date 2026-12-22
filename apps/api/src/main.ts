import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import express from 'express';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({ origin: origins, credentials: true });

  app.use((_req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('LaTeX Studio API')
    .setDescription('REST API of the collaborative LaTeX editor')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, swaggerConfig));

  const storageDir = process.env.STORAGE_DIR ?? './storage';
  for (const dir of ['builds', 'projects', 'avatars']) {
    mkdirSync(join(storageDir, dir), { recursive: true });
  }

  const publicCandidates = [
    process.env.PUBLIC_DIR,
    join(process.cwd(), 'public'),
    join(process.cwd(), '..', 'web', 'dist'),
    join(process.cwd(), '..', '..', 'public'),
  ].filter((candidate): candidate is string => Boolean(candidate));
  const publicDir = publicCandidates.find((candidate) => existsSync(join(candidate, 'index.html')));
  if (publicDir) {
    app.use(express.static(publicDir, { index: false, maxAge: '1h' }));
    app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        return next();
      }
      res.sendFile(join(publicDir, 'index.html'));
    });
  }

  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port, '0.0.0.0');
  Logger.log(`API is listening on http://localhost:${port}`, 'Bootstrap');
  Logger.log(`Swagger documentation is available at http://localhost:${port}/api/docs`, 'Bootstrap');
}

bootstrap();

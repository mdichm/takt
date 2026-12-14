// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApplication } from './bootstrap';

const applicationGet = vi.fn();
const instanceExpress = { set: vi.fn() };
const application = {
  enableCors: vi.fn(),
  get: applicationGet,
  setGlobalPrefix: vi.fn(),
  use: vi.fn(),
  getHttpAdapter: vi.fn(() => ({
    getInstance: vi.fn(() => instanceExpress),
  })),
} as unknown as INestApplication;

const config = {
  get: vi.fn((cle: string) => {
    if (cle === 'NODE_ENV') return environment;
    if (cle === 'CORS_ORIGINS') return 'https://takt.test';
    if (cle === 'API_PREFIX') return 'api/v1';
    if (cle === 'TRUST_PROXY_HOPS') return '2';
    return undefined;
  }),
};

let environment = 'test';

vi.mock('@nestjs/core', async (importOriginal) => {
  const original = await importOriginal<typeof import('@nestjs/core')>();
  return {
    ...original,
    NestFactory: {
      ...original.NestFactory,
      create: vi.fn(),
    },
  };
});

vi.mock('@nestjs/swagger', async (importOriginal) => {
  const original = await importOriginal<typeof import('@nestjs/swagger')>();
  return {
    ...original,
    SwaggerModule: {
      ...original.SwaggerModule,
      setup: vi.fn(),
    },
  };
});

vi.mock('./modules/common/openapi/openapi-document', () => ({
  construireDocumentOpenApi: vi.fn(() => ({ openapi: '3.0.0' })),
}));

describe('createApplication', () => {
  beforeEach(() => {
    environment = 'test';
    vi.clearAllMocks();
    vi.mocked(NestFactory.create).mockResolvedValue(application);
    applicationGet.mockReturnValue(config);
  });

  it('monte Swagger hors production', async () => {
    await createApplication();

    expect(SwaggerModule.setup).toHaveBeenCalledOnce();
    expect(SwaggerModule.setup).toHaveBeenCalledWith(
      'api/docs',
      application,
      expect.objectContaining({ openapi: '3.0.0' }),
    );
  });

  it('ne monte pas Swagger en production', async () => {
    environment = 'production';

    await createApplication();

    expect(SwaggerModule.setup).not.toHaveBeenCalled();
  });

  it('configure le nombre de proxies de confiance', async () => {
    await createApplication();

    const adaptateur = application.getHttpAdapter();
    const instance = adaptateur.getInstance() as { set: ReturnType<typeof vi.fn> };
    expect(instance.set).toHaveBeenCalledWith('trust proxy', 2);
  });
});

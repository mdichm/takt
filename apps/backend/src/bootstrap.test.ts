// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createApplication } from './bootstrap';

const applicationGet = vi.fn();
const application = {
  enableCors: vi.fn(),
  get: applicationGet,
  setGlobalPrefix: vi.fn(),
  use: vi.fn(),
} as unknown as INestApplication;

const config = {
  get: vi.fn((cle: string) => {
    if (cle === 'NODE_ENV') return environment;
    if (cle === 'CORS_ORIGINS') return 'https://takt.test';
    if (cle === 'API_PREFIX') return 'api/v1';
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
});

// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// Déclaration de module pour @takt/solver-client (package ESM) depuis le backend CommonJS.
// Les types sont volontairement larges (any) car le module est invoque par import
// dynamique a l execution (compatibilite CJS/ESM, meme patron que pg-boss).
declare module '@takt/solver-client' {
  export class SolverClient {
    constructor(options: Record<string, unknown>);
    solve(derivedFile: unknown, options?: Record<string, unknown>): Promise<unknown[]>;
  }
  export interface SolverClientOptions {
    derivedDir: string;
    scenariosDir: string;
    solverCommand?: string;
    timeoutMs?: number;
    maxScenarios?: number;
    memoryLimitMb?: number;
    graceMs?: number;
    logger?: { log?: (message: string) => void; error?: (message: string) => void };
  }
  export interface SolveOptions {
    overrideTimeoutMs?: number;
    overrideMaxScenarios?: number;
  }
}
// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, Logger } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { STOCKAGE_FICHIERS, StockageFichiers } from '../../common/di/stockage-fichiers.token';
import { type Solveur, type ScenarioSolveur } from '../../common/di/solveur.token';
import { DerivedFileService } from '../derived-file/derived-file.service';

/**
 * Adaptateur du vrai solveur CP-SAT derrière le token `SOLVEUR`.
 *
 * Remplace `SolveurDouble` (qui renvoyait toujours `[]`) par `SolverClient`,
 * qui invoque le worker CP-SAT dans un sous-processus isolé (pas de DATABASE_URL,
 * pas d'accès base de données — conforme GG-10 / TE-ARCH-01).
 *
 * @takt/solver-client est un package ESM ; son instanciation se fait par import
 * dynamique afin de rester compatible avec le backend CommonJS (meme patron que
 * pg-boss dans BossQueueService). Le type SolverClient n'est pas importe
 * statiquement (see any-justify ci-dessous).
 *
 * Le fichier dérivé est deja ecrit par DerivedFileService ; cet adaptateur en
 * relit le contenu avant de le transmettre a SolverClient.
 */
@Injectable()
export class SolveurClientAdapter implements Solveur {
  private readonly logger = new Logger(SolveurClientAdapter.name);
  // any-justify: @takt/solver-client est un package ESM ; son type n'est pas
  // statiquement importable depuis le backend CommonJS (rootDir restreint).
  // L'instance est cree par import dynamique dans getClient().
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private client: any = null;

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(STOCKAGE_FICHIERS) private readonly stockage: StockageFichiers,
    private readonly derivedFileService: DerivedFileService,
  ) {}

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private async getClient(): Promise<any> {
    if (!this.client) {
      // any-justify: import dynamique d'un module ESM depuis du CommonJS.
      // Le nom du module est passe via une variable pour eviter que tsc ne
      // tente de resoudre les sources ESM de @takt/solver-client (hors rootDir).
      const solverClientPkg = '@takt/solver-client';
      const { SolverClient } = await import(solverClientPkg);
      this.client = new SolverClient({
        derivedDir: process.env.DERIVED_FILE_DIR ?? '/tmp/takt/derived',
        scenariosDir: process.env.SCENARIOS_DIR ?? '/tmp/takt/scenarios',
        solverCommand: process.env.SOLVER_COMMAND ?? 'python3 -m solver.cp_sat_model',
        timeoutMs: Number(process.env.SOLVER_TIMEOUT_MS ?? 300_000),
        maxScenarios: Number(process.env.SOLVER_MAX_SCENARIOS ?? 3),
        memoryLimitMb: Number(process.env.SOLVER_MEMORY_LIMIT_MB ?? 4096),
        logger: {
          log: (msg: string) => this.logger.log(msg),
          error: (msg: string) => this.logger.error(msg),
        },
      });
    }
    return this.client;
  }

  async solve(fichierDerive: unknown): Promise<readonly ScenarioSolveur[]> {
    const resultat = fichierDerive as { versionId: string; generationId: string };

    // Relit le contenu DerivedFile depuis le stockage (ecrit par DerivedFileService)
    const { fichier } = await this.derivedFileService.lire(resultat.versionId);

    const client = await this.getClient();
    const scenarios = await client.solve(fichier);
    return scenarios as unknown as readonly ScenarioSolveur[];
  }
}
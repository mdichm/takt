// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { CODES_ERREUR_API, ApiError } from '../../common/http/api-error';
import { AuditService } from '../../audit/audit.service';
import {
  EXPORT_PUBLICATION,
  type IExportPublication,
} from '../../common/di/export-publication.token';
import {
  NOTIFICATION_PUBLICATION,
  type INotificationPublication,
} from '../../common/di/notification-publication.token';
import { type RoleCode, type VersionItem } from '@takt/contracts';
import { versVersionItem } from './version-item';

/**
 * Service de publication d’une version (`valide` → `publie`).
 *
 * Exécute l’intégralité du flux de publication de façon atomique :
 *   1. Garde d’état (404 / 409 si état ≠ `valide`) et de rôle (403 si ≠ `gest`)
 *   2. Mise à jour de la version + création des 3 lignes `Export` en une
 *      seule transaction Prisma (atomicité EX-PRI-02)
 *   3. Enfilement des jobs pg-boss d’export (xlsx, pdf, ics)
 *   4. Notifications in-app + SSE `notification` + SSE `version.published`
 *   5. Écriture du journal d’audit (action `PUBLICATION`, GG-07)
 *
 * Le point d’entrée HTTP reste `POST /versions/:id/transition { action: 'publier' }`
 * (aucun nouvel endpoint, contrat `zVersionItem` inchangé — TAKT-L06-11).
 *
 * Dépend uniquement de `common`, `audit` et des jetons DI `EXPORT_PUBLICATION`
 * / `NOTIFICATION_PUBLICATION` (pas d’import direct de `exports` ni de
 * `notifications` → pas de cycle de dépendances, GG-13).
 */
@Injectable()
export class PublishService {
  private readonly logger = new Logger(PublishService.name);

  // any-justify: PrismaClient est un type, import type-only suffirait mais
  // PrismaClient est aussi utilisé comme valeur dans le constructeur via @Inject(PRISMA)
  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Optional()
    @Inject(EXPORT_PUBLICATION)
    private readonly exportPublication: IExportPublication | null,
    @Optional()
    @Inject(NOTIFICATION_PUBLICATION)
    private readonly notificationPublication: INotificationPublication | null,
  ) {}

  /** Formats d’export déclenchés à chaque publication (canonique L10-01). */
  private readonly FORMATS_EXPORT = ['xlsx', 'pdf', 'ics'] as const;

  /**
   * Passe une version en état `publie` et déclenche tous les effets de bord
   * de la publication.
   *
   * @throws ApiError 404 si la version n’existe pas
   * @throws ApiError 409 si l’état n’est pas `valide` (dont déjà `publie`)
   * @throws ApiError 403 si le rôle n’est pas `gest`
   */
  async publishVersion(
    versionId: string,
    utilisateurId: string,
    role: RoleCode,
  ): Promise<VersionItem> {
    return this.publishVersionImpl(versionId, utilisateurId, role);
  }

  private async publishVersionImpl(
    versionId: string,
    utilisateurId: string,
    role: RoleCode,
  ): Promise<VersionItem> {
    // 1. Garde : version existe
    const version = await this.prisma.version.findUnique({
      where: { id: versionId },
      select: { id: true, etat: true, semestreId: true, anneeId: true },
    });
    if (!version) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Version introuvable');
    }

    // 2. Garde : état doit être `valide` (immuabilité EX-PRI-02)
    if (version.etat !== 'valide') {
      throw new ApiError(
        CODES_ERREUR_API.CONFLICT,
        409,
        `La publication est interdite depuis l'état '${version.etat}' (attendu : 'valide')`,
        {
          versionId,
          etat: version.etat,
          action: 'publier',
          transitionsAutorisees: [],
        },
      );
    }

    // 3. Garde : rôle `gest` uniquement
    if (role !== 'gest') {
      throw new ApiError(
        CODES_ERREUR_API.FORBIDDEN,
        403,
        `Rôle '${role}' non autorisé pour la publication (gest requis)`,
        { versionId, role, action: 'publier' },
      );
    }

    // 4. Transaction atomique : passage en `publie` + création des 3 lignes Export
    const datePublication = new Date();

    const resultat = await this.prisma.$transaction(async (tx) => {
      const miseAJour = await tx.version.update({
        where: { id: versionId },
        data: {
          etat: 'publie',
          datePublication,
          publiePar: utilisateurId,
        },
        select: {
          id: true,
          semestreId: true,
          anneeId: true,
          etat: true,
          snapshotId: true,
          datePublication: true,
          publiePar: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const { exportIds } = await this.exportPublication!.creerDemandesExport(
        tx as unknown as PrismaClient,
        versionId,
        this.FORMATS_EXPORT,
      );

      return { miseAJour, exportIds };
    });

    // 5. Jobs pg-boss d’export (après commit de la transaction)
    const { jobIds } = await this.exportPublication!.enfilerJobsExport(
      resultat.exportIds,
      this.FORMATS_EXPORT,
      versionId,
    );

    // 6. Notifications + SSE
    if (this.notificationPublication) {
      await this.notificationPublication.publier(
        versionId,
        utilisateurId,
        version.semestreId,
        version.anneeId,
        datePublication,
      );
    } else {
      this.logger.warn(
        `NotificationPublication non disponible : notification ignorée pour la version ${versionId}`,
      );
    }

    // 7. Journal d’audit (action PUBLICATION, GG-07)
    await this.auditService.record({
      action: 'PUBLICATION',
      utilisateurId,
      entite: 'Version',
      entiteId: versionId,
      metadonnees: {
        action: 'publier',
        etatSource: 'valide',
        etatCible: 'publie',
        role,
        exportIds: resultat.exportIds,
        jobIds,
        semestreId: version.semestreId,
        anneeId: version.anneeId,
        datePublication: datePublication.toISOString(),
      },
    });

    this.logger.log(
      `Version ${versionId} publiée par ${utilisateurId} (${resultat.exportIds.length} exports, ${jobIds.length} jobs)`,
    );

    return versVersionItem(resultat.miseAJour);
  }
}

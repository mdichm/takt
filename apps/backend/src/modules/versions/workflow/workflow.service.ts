// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { Inject, Injectable, Logger } from '@nestjs/common';
import { PRISMA } from '../../common/di/prisma.token';
import { PrismaClient } from '@takt/db';
import { CODES_ERREUR_API, ApiError } from '../../common/http/api-error';
import { AuditService } from '../../audit/audit.service';
import {
  canTransition,
  type TransitionContexte,
} from './workflow-machine';
import { PublishService } from './publish';
import { type ActionTransition, type CodeErreurApi, type RoleCode, type VersionItem } from '@takt/contracts';
import { GARDE_COUVERTURE, type IGardeCouverture } from '../../common/di/garde-couverture.token';

/**
 * Service de transition d’état de version.
 *
 * Applique la matrice arbitrée (18 transitions), vérifie le rôle et les gardes,
 * met à jour la version et journalise la mutation (GG-07).
 * Les erreurs mappent vers le catalogue HTTP (GG-06) : 400 / 403 / 404 / 409.
 *
 * Garde de couverture (TAKT-L06-09) : la transition `soumettreValidation`
 * est bloquée (400) si la couverture pédagogique de la version n'est pas
 * exactement de 100 %.
 */
@Injectable()
export class WorkflowService {
  private readonly logger = new Logger(WorkflowService.name);

  constructor(
    @Inject(PRISMA) private readonly prisma: PrismaClient,
    @Inject(AuditService) private readonly auditService: AuditService,
    @Inject(GARDE_COUVERTURE) private readonly gardeCouverture: IGardeCouverture,
    @Inject(PublishService) private readonly publishService: PublishService,
  ) {}

  /**
   * Exécute une transition de workflow sur une version.
   *
   * @throws ApiError 404 si la version n’existe pas
   * @throws ApiError 400 si le motif est manquant pour un rejet
   * @throws ApiError 403 si le rôle n’est pas autorisé
   * @throws ApiError 409 si la transition est interdite depuis l’état courant
   */
  async transitionner(
    id: string,
    action: ActionTransition,
    role: RoleCode,
    contexte: TransitionContexte,
    utilisateurId: string,
  ): Promise<VersionItem> {
    const version = await this.prisma.version.findUnique({
      where: { id },
      select: {
        id: true,
        etat: true,
        semestreId: true,
        datePublication: true,
        publiePar: true,
      },
    });
    if (!version) {
      throw new ApiError(CODES_ERREUR_API.NOT_FOUND, 404, 'Version introuvable');
    }

    const resultat = canTransition(version.etat, action, role, contexte);
    if (!resultat.ok) {
      let code: CodeErreurApi = CODES_ERREUR_API.CONFLICT;
      let status = 409;
      if (resultat.raison.includes('non autorisé')) {
        code = CODES_ERREUR_API.FORBIDDEN;
        status = 403;
      } else if (resultat.raison.includes('motif est obligatoire')) {
        code = CODES_ERREUR_API.BAD_REQUEST;
        status = 400;
      }

      throw new ApiError(
        code,
        status,
        resultat.raison,
        {
          versionId: id,
          etat: version.etat,
          action,
          transitionsAutorisees: resultat.transitionsAutorisees?.map((r) => ({
            action: r.action,
            to: r.to,
            garde: r.garde,
          })) ?? [],
        },
      );
    }

    const { regle } = resultat;

    // Délégation : publication complète (exports, notifications, SSE, audit PUBLICATION).
    // L'inline `publier` ci-dessous n'est plus exécuté pour cette action.
    if (action === 'publier') {
      return this.publishService.publishVersion(id, utilisateurId, role);
    }

    // `nouvelleVersionArchive` ne doit PAS muter la version archivée (EX-WKF-06 :
    // l'originale reste consultable). La duplication vers une nouvelle année/semestre
    // se fait via l'endpoint dédié POST /versions/:id/dupliquer, qui reçoit le cible.
    if (action === 'nouvelleVersionArchive') {
      throw new ApiError(
        CODES_ERREUR_API.CONFLICT,
        409,
        "Utilisez POST /versions/:id/dupliquer pour créer une nouvelle version depuis une archive",
        { versionId: id, action },
      );
    }

    // Garde de couverture pédagogique pour la soumission à la validation (TAKT-L06-09).
    // Appelée après canTransition (priorité au 409) et avant toute écriture.
    if (action === 'soumettreValidation') {
      await this.gardeCouverture.verifierSoumission(id);
    }
    // Mise à jour de l’état (la publication est déléguée à PublishService ci-dessus).
    const data: Record<string, unknown> = { etat: regle.to };

    const miseAJour = await this.prisma.version.update({
      where: { id },
      data,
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

    await this.auditService.record({
      action: 'TRANSITION_ETAT',
      utilisateurId,
      entite: 'Version',
      entiteId: id,
      metadonnees: {
        action,
        etatSource: version.etat,
        etatCible: regle.to,
        role,
        motif: contexte.motif ?? null,
        typeMotif: contexte.typeMotif ?? null,
        semestreId: version.semestreId,
      },
    });

    this.logger.log(
      `Transition '${action}' appliquée sur la version ${id} : ${version.etat} -> ${regle.to}`,
    );

    const toIso = (v: Date | string | null | undefined): string | null | undefined => {
      if (v === null || v === undefined) return v;
      if (typeof v === 'string') return v;
      return v.toISOString();
    };

    return {
      id: miseAJour.id,
      semestreId: miseAJour.semestreId,
      anneeId: miseAJour.anneeId,
      etat: miseAJour.etat,
      snapshotId: miseAJour.snapshotId ?? null,
      datePublication: miseAJour.datePublication ? toIso(miseAJour.datePublication) : null,
      publiePar: miseAJour.publiePar ?? null,
      createdAt: toIso(miseAJour.createdAt) as string,
      updatedAt: toIso(miseAJour.updatedAt) as string,
    } as VersionItem;
  }
}

// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { type EmailMessage } from './transport-smtp.token';

/**
 * Types de notification qui donnent lieu à un email institutionnel.
 * Conforme à WORKFLOW_METIER §9 et EX-NOT-01/02/03.
 */
export const TYPE_EMAIL_VERSION_PUBLIEE = 'VERSION_PUBLIEE';
export const TYPE_EMAIL_REVALIDATION_DEMANDEE = 'REVALIDATION_DEMANDEE';
export const TYPE_EMAIL_REVALIDATION_VALIDEE = 'REVALIDATION_VALIDEE';
export const TYPE_EMAIL_REVALIDATION_REJETEE = 'REVALIDATION_REJETEE';
export const TYPE_EMAIL_EXPORT_PRET = 'EXPORT_PRET';

/**
 * Rend un email au format texte simple + HTML à partir du type de notification
 * et des données de contexte.
 *
 * @param type - Type de notification (détermine le template)
 * @param destinataire - Adresse email du destinataire
 * @param donnees - Données de contexte (versionId, semestreId, motif, etc.)
 * @returns Objet EmailMessage prêt à être envoyé par le transport SMTP
 */
export function rendreEmail(
  type: string,
  destinataire: string,
  donnees: Record<string, string | undefined>,
): EmailMessage {
  switch (type) {
    case TYPE_EMAIL_VERSION_PUBLIEE:
      return rendreVersionPubliee(destinataire, donnees);
    case TYPE_EMAIL_REVALIDATION_DEMANDEE:
      return rendreRevalidationDemandee(destinataire, donnees);
    case TYPE_EMAIL_REVALIDATION_VALIDEE:
      return rendreRevalidationValidee(destinataire, donnees);
    case TYPE_EMAIL_REVALIDATION_REJETEE:
      return rendreRevalidationRejetee(destinataire, donnees);
    case TYPE_EMAIL_EXPORT_PRET:
      return rendreExportPret(destinataire, donnees);
    default:
      return rendreEmailGenerique(type, destinataire, donnees);
  }
}

/* ------------------------------------------------------------------ */
/* Templates individuels                                              */
/* ------------------------------------------------------------------ */

function rendreVersionPubliee(
  destinataire: string,
  d: Record<string, string | undefined>,
): EmailMessage {
  const versionId = d.versionId ?? '—';
  const semestreId = d.semestreId ?? '—';
  const sujet = `TAKT — Version ${versionId} publiée`;
  const texte = `
Bonjour,

La version ${versionId} du semestre ${semestreId} a été publiée et est désormais immuable.
Vous pouvez consulter les exports associés (grille EDT, planning, archive) depuis l'application TAKT.

Cordialement,
L'équipe TAKT
  `.trim();
  const html = `
<p>Bonjour,</p>
<p>La version <strong>${versionId}</strong> du semestre <strong>${semestreId}</strong> a été publiée et est désormais immuable.</p>
<p>Vous pouvez consulter les exports associés (grille EDT, planning, archive) depuis l'application TAKT.</p>
<p>Cordialement,<br>L'équipe TAKT</p>
  `.trim();
  return { destinataire, sujet, corpsTexte: texte, corpsHtml: html };
}

function rendreRevalidationDemandee(
  destinataire: string,
  d: Record<string, string | undefined>,
): EmailMessage {
  const versionId = d.versionId ?? '—';
  const sujet = `TAKT — Revalidation requise pour la version ${versionId}`;
  const texte = `
Bonjour,

Une revalidation de votre répartition pédagogique est requise pour la version ${versionId}.
Veuillez vous connecter à TAKT pour examiner et valider les modifications.

Cordialement,
L'équipe TAKT
  `.trim();
  const html = `
<p>Bonjour,</p>
<p>Une revalidation de votre répartition pédagogique est requise pour la version <strong>${versionId}</strong>.</p>
<p>Veuillez vous connecter à TAKT pour examiner et valider les modifications.</p>
<p>Cordialement,<br>L'équipe TAKT</p>
  `.trim();
  return { destinataire, sujet, corpsTexte: texte, corpsHtml: html };
}

function rendreRevalidationValidee(
  destinataire: string,
  d: Record<string, string | undefined>,
): EmailMessage {
  const versionId = d.versionId ?? '—';
  const sujet = `TAKT — Revalidation prise en compte (version ${versionId})`;
  const texte = `
Bonjour,

Votre répartition pédagogique pour la version ${versionId} a été revalidée avec succès.
Elle est à nouveau considérée comme valide.

Cordialement,
L'équipe TAKT
  `.trim();
  const html = `
<p>Bonjour,</p>
<p>Votre répartition pédagogique pour la version <strong>${versionId}</strong> a été revalidée avec succès.</p>
<p>Elle est à nouveau considérée comme valide.</p>
<p>Cordialement,<br>L'équipe TAKT</p>
  `.trim();
  return { destinataire, sujet, corpsTexte: texte, corpsHtml: html };
}

function rendreRevalidationRejetee(
  destinataire: string,
  d: Record<string, string | undefined>,
): EmailMessage {
  const versionId = d.versionId ?? '—';
  const motif = d.motif ?? 'Aucun motif précisé';
  const sujet = `TAKT — Revalidation rejetée (version ${versionId})`;
  const texte = `
Bonjour,

Votre demande de revalidation pour la version ${versionId} a été rejetée.

Motif : ${motif}

Veuillez corriger les points signalés et soumettre à nouveau une demande de revalidation.

Cordialement,
L'équipe TAKT
  `.trim();
  const html = `
<p>Bonjour,</p>
<p>Votre demande de revalidation pour la version <strong>${versionId}</strong> a été rejetée.</p>
<p><strong>Motif :</strong> ${motif}</p>
<p>Veuillez corriger les points signalés et soumettre à nouveau une demande de revalidation.</p>
<p>Cordialement,<br>L'équipe TAKT</p>
  `.trim();
  return { destinataire, sujet, corpsTexte: texte, corpsHtml: html };
}

function rendreExportPret(
  destinataire: string,
  d: Record<string, string | undefined>,
): EmailMessage {
  const versionId = d.versionId ?? '—';
  const format = d.format ?? '—';
  const sujet = `TAKT — Export ${format.toUpperCase()} prêt (version ${versionId})`;
  const texte = `
Bonjour,

Votre demande d'export au format ${format.toUpperCase()} pour la version ${versionId} est prête au téléchargement.

Cordialement,
L'équipe TAKT
  `.trim();
  const html = `
<p>Bonjour,</p>
<p>Votre demande d'export au format <strong>${format.toUpperCase()}</strong> pour la version <strong>${versionId}</strong> est prête au téléchargement.</p>
<p>Cordialement,<br>L'équipe TAKT</p>
  `.trim();
  return { destinataire, sujet, corpsTexte: texte, corpsHtml: html };
}

function rendreEmailGenerique(
  type: string,
  destinataire: string,
  _donnees: Record<string, string | undefined>,
): EmailMessage {
  void _donnees;
  const sujet = `TAKT — Notification ${type}`;
  const texte = `
Bonjour,

Vous avez reçu une nouvelle notification de type ${type} dans TAKT.

Cordialement,
L'équipe TAKT
  `.trim();
  const html = `
<p>Bonjour,</p>
<p>Vous avez reçu une nouvelle notification de type <strong>${type}</strong> dans TAKT.</p>
<p>Cordialement,<br>L'équipe TAKT</p>
  `.trim();
  return { destinataire, sujet, corpsTexte: texte, corpsHtml: html };
}
// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback } from 'react';
import { Icone } from '@/components/atoms/Icone';
import { Badge } from '@/components/atoms/Badge';
import { PropsBase } from '@/components/types';
import { notificationStore } from '@/stores/notificationStore';
import { useNotifications } from '@/stores/useNotifications';

export interface NotificationBellProps extends PropsBase {
  /** Libellé d'accessibilité pour la cloche. */
  readonly ariaLabel?: string;
}

/**
 * Cloche de notifications avec badge de compteur (TAKT-L10-05).
 *
 * Affiche le nombre de notifications non lues via un badge.
 * Au clic, marque toutes les notifications comme lues et réinitialise le compteur.
 * Quatre états gérés : vide, chargé, erreur, succès.
 */
export function NotificationBell({
  ariaLabel = 'Notifications',
  className,
}: NotificationBellProps): JSX.Element {
  const { chargement, erreur, marquerToutesLues, estEnCours } =
    useNotifications();
  const nbNonLues = notificationStore((state) => state.nbNonLues);

  const handleCliquer = useCallback(async () => {
    await marquerToutesLues();
  }, [marquerToutesLues]);

  if (chargement) {
    return (
      <button
        aria-label={ariaLabel}
        aria-expanded={false}
        aria-haspopup="listbox"
        className={className}
        disabled
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 'var(--input-height)',
          height: 'var(--input-height)',
          border: 'none',
          borderRadius: 'var(--radius-lg)',
          background: 'transparent',
          color: 'var(--color-text-primary)',
          cursor: 'not-allowed',
          position: 'relative',
          opacity: 0.6,
        }}
      >
        <Icone
          nom="alerte"
          taille={20}
          aria-label="Icône de notifications"
        />
      </button>
    );
  }

  if (erreur) {
    return (
      <button
        aria-label={ariaLabel}
        aria-expanded={false}
        aria-haspopup="listbox"
        className={className}
        title={erreur}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 'var(--input-height)',
          height: 'var(--input-height)',
          border: 'none',
          borderRadius: 'var(--radius-lg)',
          background: 'transparent',
          color: 'var(--color-text-primary)',
          cursor: 'pointer',
          position: 'relative',
        }}
      >
        <Icone
          nom="alerte"
          taille={20}
          aria-label="Icône de notifications"
        />
      </button>
    );
  }

  return (
    <button
      aria-label={`${ariaLabel} (${nbNonLues} notification${nbNonLues > 1 ? 's' : ''} non lue${nbNonLues > 1 ? 's' : ''})`}
      aria-expanded={nbNonLues > 0}
      aria-haspopup="listbox"
      className={className}
      onClick={handleCliquer}
      disabled={estEnCours}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 'var(--input-height)',
        height: 'var(--input-height)',
        border: 'none',
        borderRadius: 'var(--radius-lg)',
        background: 'transparent',
        color: 'var(--color-text-primary)',
        cursor: estEnCours ? 'not-allowed' : 'pointer',
        position: 'relative',
        opacity: estEnCours ? 0.6 : 1,
      }}
    >
      <Icone nom="alerte" taille={20} aria-label="Icône de notifications" />
      {nbNonLues > 0 && (
        <span
          role="status"
          aria-label={`${nbNonLues} notification${nbNonLues > 1 ? 's' : ''} non lue${nbNonLues > 1 ? 's' : ''}`}
          style={{
            position: 'absolute',
            top: 'var(--space-xxs)',
            right: 'var(--space-xxs)',
          }}
        >
          <Badge variante="erreur" libelle={String(nbNonLues)} />
        </span>
      )}
    </button>
  );
}
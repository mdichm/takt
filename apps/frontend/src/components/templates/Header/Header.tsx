// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { userStore } from '@/stores/userStore';
import { themeStore } from '@/app/theme/themeStore';
import { deconnecterSession } from '@/lib/deconnexion';

interface UtilisateurAffiche {
  prenom: string;
  nom: string;
}

/**
 * En-tête applicatif : utilisateur connecté, switch de thème Normal/Ramadan
 * et déconnexion (purge le cache TanStack Query, GG-17).
 */
export function Header(): JSX.Element {
  const { session, estAuthentifie } = userStore((state) => ({
    session: state.session,
    estAuthentifie: state.estAuthentifie,
  }));
  const { theme, setTheme } = themeStore((state) => ({
    theme: state.theme,
    setTheme: state.setTheme,
  }));
  const navigate = useNavigate();
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);

  const gererDeconnexion = async (): Promise<void> => {
    if (deconnexionEnCours) {
      return;
    }
    setDeconnexionEnCours(true);
    await deconnecterSession();
    navigate('/login', { replace: true });
  };

  return (
    <header data-testid="header">
      <img
        src="/brand/TAKT_logo_compact.svg"
        alt="TAKT"
        width={751}
        height={210}
        style={{ display: 'block', width: 'min(10rem, 100%)', height: 'auto' }}
      />
      {estAuthentifie && session ? (
        <span data-testid="header-utilisateur" className="utilisateur">
          {(session as UtilisateurAffiche).prenom} {(session as UtilisateurAffiche).nom}
        </span>
      ) : null}
      <button
        data-testid="theme-switch"
        onClick={() => setTheme(theme === 'normal' ? 'ramadan' : 'normal')}
      >
        Passer en {theme === 'normal' ? 'Ramadan' : 'Normal'}
      </button>
      {estAuthentifie ? (
        <button
          data-testid="deconnexion"
          onClick={() => void gererDeconnexion()}
          disabled={deconnexionEnCours}
          aria-busy={deconnexionEnCours || undefined}
        >
          Déconnexion
        </button>
      ) : null}
    </header>
  );
}

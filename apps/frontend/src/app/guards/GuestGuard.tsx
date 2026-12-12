// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { userStore } from '@/stores/userStore';
import { REDIRECTION_PAR_DEFAUT } from '../routes';

interface Props {
  children: React.ReactNode;
}

/**
 * GuestGuard : utilisé sur /login. Redirige vers /dashboard si l utilisateur
 * est déjà authentifié (empêche d afficher la connexion à une session ouverte).
 */
export function GuestGuard({ children }: Props): JSX.Element | null {
  const session = userStore((state) => state.session);
  const estAuthentifie = userStore((state) => state.estAuthentifie);
  const navigate = useNavigate();

  useEffect(() => {
    if (estAuthentifie && session) {
      navigate(REDIRECTION_PAR_DEFAUT[session.role], { replace: true });
    }
  }, [estAuthentifie, session, navigate]);

  if (estAuthentifie) {
    return null;
  }
  return <>{children}</>;
}

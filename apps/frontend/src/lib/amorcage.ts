// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { configurerApi, rafraichirJeton, type ConfigurationApi } from './api';
import { userStore } from '../stores/userStore';

/**
 * Initialise le client API et restaure la session au démarrage de l'application.
 *
 * Le refresh token reste dans le cookie HttpOnly. Le nouvel access token est
 * conservé uniquement en mémoire (GG-17). Tant que cette initialisation n'est
 * pas terminée, aucun écran protégé ne rend ses requêtes métier.
 */
export async function amorcerApi(config: Partial<ConfigurationApi>): Promise<void> {
  configurerApi(config);

  if (config.obtenirJeton) {
    userStore.setState({ obtenirJeton: config.obtenirJeton });
  }

  userStore.setState({ etatSession: 'initialisation' });

  const sessionPersistee = userStore.getState().session;
  if (!sessionPersistee) {
    userStore.getState().deconnecter();
    return;
  }

  let accessToken: string | null = null;
  try {
    accessToken = await rafraichirJeton();
  } catch {
    // Un refresh impossible (réseau hors service, réponse invalide) doit mener
    // à l'écran de connexion, sans bloquer le démarrage de l'application.
    accessToken = null;
  }

  if (!accessToken) {
    userStore.getState().deconnecter();
    return;
  }

  userStore.setState({
    session: sessionPersistee,
    jetonAcces: accessToken,
    estAuthentifie: true,
    etatSession: 'authentifie',
  });
}

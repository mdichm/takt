// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { api } from './api';
import { userStore } from '@/stores/userStore';

/**
 * Révoque la session distante puis purge la session locale.
 *
 * Le cookie de rafraîchissement est transmis par le client HTTP avec
 * `credentials: include`. L'option `sansRefresh` empêche une réponse 401 du
 * logout de déclencher une nouvelle rotation de jeton. La purge locale est
 * garantie même si le serveur est indisponible.
 */
export async function deconnecterSession(): Promise<void> {
  try {
    await api.post('/auth/logout', {}, { sansRefresh: true });
  } catch {
    // La révocation distante est impossible : la session locale doit néanmoins
    // être invalidée pour ne pas laisser l'interface dans un état authentifié.
  } finally {
    userStore.getState().deconnecter();
  }
}

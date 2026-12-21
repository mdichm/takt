// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { versionStore } from '@/stores/versionStore';
import { repartitionApi } from '@/lib/repartition.api';
import { contraintesApi } from '@/lib/contraintes.api';
import { api } from '@/lib/api';
import { userStore } from '@/stores/userStore';
import { profilApi } from '@/pages/profile/profil.api';

vi.mock('@/hooks/useContexteRepartition', () => ({
  useContexteRepartition: vi.fn(() => ({
    contexte: null,
    estChargement: false,
    erreur: null,
    recharger: vi.fn(),
  })),
}));

vi.mock('@/lib/repartition.api', () => ({
  repartitionApi: {
    listerAffectations: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 20, total: 0 } }),
    listerMatieresPlanEtudes: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 20, total: 0 } }),
    listerStatutsValidation: vi.fn().mockResolvedValue([]),
    validerRepartition: vi.fn().mockResolvedValue({}),
    annulerRepartition: vi.fn().mockResolvedValue({}),
    listerPlansEtudes: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 50, total: 0 } }),
    resoudrePlansEtudes: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 50, total: 0 } }),
    listerEnseignants: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 50, total: 0 } }),
    listerGroupes: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 50, total: 0 } }),
    listerTypesEnseignement: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 50, total: 0 } }),
    listerMatieres: vi.fn().mockResolvedValue({ items: [], meta: { page: 1, pageSize: 50, total: 0 } }),
    listerDepartements: vi.fn().mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 20, total: 0, requestId: 'test', timestamp: new Date().toISOString() },
    }),
  },
  }));

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn().mockResolvedValue({
      data: { items: [], meta: { page: 1, pageSize: 20, total: 0 } },
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    }),
    post: vi.fn().mockResolvedValue({
      data: {},
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    }),
  },
}));

vi.mock('@/lib/versions.api', () => ({
  versionsApi: {
    transitionner: vi.fn().mockResolvedValue({}),
    obtenirVersion: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/lib/contraintes.api', () => ({
  contraintesApi: {
    lister: vi.fn().mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 50, total: 0, requestId: 'test', timestamp: new Date().toISOString() },
    }),
    supprimer: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('@/app/useCanalEvenements', () => ({
  useCanalEvenements: vi.fn(() => ({
    notifications: [],
    evenementsGeneration: [],
    fermer: vi.fn(),
  })),
}));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 0 },
  },
});

const renderWithQuery = (component: React.ReactElement) =>
  render(
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>{component}</QueryClientProvider>
    </BrowserRouter>,
  );
import EC_COM_01 from './EC-COM-01';
import EC_COM_02 from './EC-COM-02';
import EC_COM_03 from './EC-COM-03';
import EC_ADM_01 from './EC-ADM-01';
import EC_ADM_02 from './EC-ADM-02';
import EC_ADM_03 from './EC-ADM-03';
import EC_ADM_04 from './EC-ADM-04';
import EC_GES_01 from './EC-GES-01';
import EC_GES_02 from './EC-GES-02';
import EC_GES_03 from './EC-GES-03';
import EC_GES_04 from './EC-GES-04';
import EC_GES_09 from './EC-GES-09';
import EC_GES_10 from './EC-GES-10';
import EC_GES_11 from './EC-GES-11';

import EC_RDEP_03 from './EC-RDEP-03';
import EC_RDEP_04 from './EC-RDEP-04';
import EC_RDEP_05 from './EC-RDEP-05';
import EC_DIR_01 from './EC-DIR-01';
import EC_DIR_02 from './EC-DIR-02';
import EC_DIR_03 from './EC-DIR-03';
import EC_DIR_04 from './EC-DIR-04';
import EC_DIR_05 from './EC-DIR-05';
import EC_RDEP_01 from './EC-RDEP-01';
import EC_RDEP_02 from './EC-RDEP-02';

/**
 * EC-COM-01 est une page réelle (lot L09-01) qui délègue à LoginPage.
 * Ce test vérifie qu’elle se charge dans un router et rend le formulaire de connexion.
 */
describe('page EC-COM-01 (réelle, lot L09-01)', () => {
  afterEach(() => {
    cleanup();
  });

  it('EC-COM-01 se charge et rend le formulaire de connexion', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <EC_COM_01 />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText(/adresse e-mail/i, { selector: 'input' })).toBeInTheDocument();
    expect(screen.getByLabelText(/mot de passe/i, { selector: 'input' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /se connecter/i })).toBeInTheDocument();
  });
});

/**
 * EC-RDEP-01 et EC-RDEP-02 sont des pages réelles (lot L05-06).
 * Ce test vérifie qu'elles se chargent sans erreur et affichent leur en-tête.
 */
describe('pages EC-RDEP-01 / EC-RDEP-02 (réelles, lot L05-06)', () => {
  beforeEach(() => {
    versionStore.setState({
      contexteRepartition: {
        versionId: 'v-test',
        semestreId: 's-test',
        anneeId: 'a-test',
        departementId: 'd-test',
        libelleDepartement: 'Informatique',
        etatVersion: 'rep_pedag',
      },
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    versionStore.setState({ contexteRepartition: null });
  });

  it('EC-RDEP-01 se charge et affiche le titre de la page', async () => {
    renderWithQuery(<EC_RDEP_01 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Informatique');
    cleanup();
  });

  it('EC-RDEP-02 se charge et affiche le titre de la page', async () => {
    renderWithQuery(<EC_RDEP_02 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Informatique');
    cleanup();
  });

  it('EC-RDEP-02 : bouton Annuler désactivé quand le département n’est pas validé', async () => {
    versionStore.setState({
      contexteRepartition: {
        versionId: 'v-test',
        semestreId: 's-test',
        anneeId: 'a-test',
        departementId: 'd-test',
        etatVersion: 'rep_pedag',
      },
    });
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'EN_COURS', revision: 1 },
    ]);
    renderWithQuery(<EC_RDEP_02 />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Annuler la répartition' }),
      ).toBeDisabled(),
    );
    cleanup();
  });

  it('EC-RDEP-02 : bouton Annuler activé quand le département est validé', async () => {
    versionStore.setState({
      contexteRepartition: {
        versionId: 'v-test',
        semestreId: 's-test',
        anneeId: 'a-test',
        departementId: 'd-test',
        etatVersion: 'rep_pedag',
      },
    });
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'VALIDE', revision: 1 },
    ]);
    renderWithQuery(<EC_RDEP_02 />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Annuler la répartition' }),
      ).toBeEnabled(),
    );
    cleanup();
  });

  it('EC-RDEP-02 : cliquer sur Annuler appelle l’API et affiche le succès', async () => {
    versionStore.setState({
      contexteRepartition: {
        versionId: 'v-test',
        semestreId: 's-test',
        anneeId: 'a-test',
        departementId: 'd-test',
        etatVersion: 'rep_pedag',
      },
    });
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'VALIDE', revision: 1 },
    ]);
    renderWithQuery(<EC_RDEP_02 />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Annuler la répartition' }),
      ).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Annuler la répartition' }));
    await waitFor(() =>
      expect(repartitionApi.annulerRepartition).toHaveBeenCalledWith({
        versionId: 'v-test',
        departementId: 'd-test',
      }),
    );
    await waitFor(() =>
      expect(screen.getByText(/Répartition annulée/)).toBeInTheDocument(),
    );
    cleanup();
  });
});

/**
 * EC-RDEP-03 / EC-RDEP-04 / EC-RDEP-05 sont des pages réelles (lot L09-12).
 * Ce test vérifie qu'elles se chargent sans erreur et affichent leur en-tête.
 */
describe('pages EC-RDEP-03 / EC-RDEP-04 / EC-RDEP-05 (réelles, lot L09-12)', () => {
  beforeEach(() => {
    versionStore.setState({
      contexteRepartition: {
        versionId: 'v-test',
        semestreId: 's-test',
        anneeId: 'a-test',
        departementId: 'd-test',
        libelleDepartement: 'Informatique',
        etatVersion: 'valid_pedag',
      },
    });
  });

  afterEach(() => {
    cleanup();
    queryClient.clear();
    versionStore.setState({ contexteRepartition: null });
  });

  it('EC-RDEP-03 se charge et affiche le titre de validation', async () => {
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'VALIDE', revision: 1 },
    ]);
    renderWithQuery(<EC_RDEP_03 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Informatique');
    cleanup();
  });

  it('EC-RDEP-03 expose une hiérarchie de titres continue', async () => {
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'VALIDE', revision: 1 },
    ]);
    renderWithQuery(<EC_RDEP_03 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());
    const niveaux = screen
      .getAllByRole('heading')
      .map((titre) => Number(titre.getAttribute('aria-level') ?? titre.tagName.substring(1)));
    expect(niveaux).toEqual([1, 2, 2, 3]);
    cleanup();
  });

  it('EC-RDEP-03 : bouton Valider désactivé si département non validé', async () => {
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'EN_COURS', revision: 1 },
    ]);
    renderWithQuery(<EC_RDEP_03 />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Valider et transmettre/ }),
      ).toBeDisabled(),
    );
    cleanup();
  });

  it('EC-RDEP-03 : bouton Rejeter désactivé si motif vide', async () => {
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'VALIDE', revision: 1 },
    ]);
    renderWithQuery(<EC_RDEP_03 />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Rejeter/ })).toBeDisabled(),
    );
    cleanup();
  });

  it('EC-RDEP-04 se charge et affiche le titre de revalidation', async () => {
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'REVALIDATION_REQUISE', revision: 1, motif: 'Rejet pédagogique' },
    ]);
    renderWithQuery(<EC_RDEP_04 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Informatique');
    cleanup();
  });

  it('EC-RDEP-04 expose une hiérarchie de titres continue', async () => {
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'REVALIDATION_REQUISE', revision: 1, motif: 'Rejet pédagogique' },
    ]);
    renderWithQuery(<EC_RDEP_04 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());
    const niveaux = screen
      .getAllByRole('heading')
      .map((titre) => Number(titre.getAttribute('aria-level') ?? titre.tagName.substring(1)));
    expect(niveaux).toEqual([1, 2, 2]);
    cleanup();
  });

  it('EC-RDEP-04 : bouton Revalider désactivé si aucun REVALIDATION_REQUISE', async () => {
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([
      { departementId: 'd-test', etat: 'VALIDE', revision: 1 },
    ]);
    renderWithQuery(<EC_RDEP_04 />);
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Revalider mon périmètre/ }),
      ).toBeDisabled(),
    );
    cleanup();
  });

  it('EC-RDEP-05 se charge et affiche le titre de consultation', async () => {
    vi.mocked(repartitionApi.listerStatutsValidation).mockResolvedValue([]);
    vi.mocked(repartitionApi.listerDepartements).mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 20, total: 0, requestId: 'test', timestamp: new Date().toISOString() },
    });
    renderWithQuery(<EC_RDEP_05 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    cleanup();
  });
});

describe('page EC-COM-02 (réelle, lot L09-02)', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-COM-02 se charge et affiche le titre du tableau de bord', async () => {
    renderWithQuery(<EC_COM_02 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByText(/Tableau de bord/i)).toBeInTheDocument();
    cleanup();
  });

  it('EC-COM-02 affiche l’état vide quand aucune version', async () => {
    renderWithQuery(<EC_COM_02 />);
    await waitFor(() =>
      expect(screen.getByText(/Aucune version disponible/i)).toBeInTheDocument(),
    );
    cleanup();
  });


/**
 * EC-COM-03 est une page réale (lot L09-03) qui délègue à ProfilePage.
 * Ce test vérifie qu'elle se charge dans un router et rend le titre du profil.
 */
describe('page EC-COM-03 (réelle, lot L09-03)', () => {
  beforeEach(() => {
    userStore.setState({
      etatSession: 'authentifie',
      estAuthentifie: true,
      session: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'admin@takt.test',
        nom: 'Admin',
        prenom: 'Système',
        role: 'admin',
        departementIds: [],
      },
    });
    vi.mocked(api.get).mockResolvedValue({
      data: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'admin@takt.test',
        nom: 'Admin',
        prenom: 'Système',
        role: 'admin',
        departementId: null,
        departementCode: null,
        notificationsEmail: true,
        notificationsInApp: true,
        createdAt: '2026-12-06T00:00:00.000Z',
        updatedAt: '2026-12-06T00:00:00.000Z',
      },
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });
    vi.spyOn(profilApi, 'listerDepartements').mockResolvedValue([]);
  });

  afterEach(() => {
    userStore.setState({ etatSession: 'anonyme', estAuthentifie: false, session: null });
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-COM-03 se charge et affiche le titre du profil utilisateur', async () => {
    renderWithQuery(<EC_COM_03 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByText(/Profil utilisateur/i)).toBeInTheDocument();
    cleanup();
  });

  it('EC-COM-03 expose une hiérarchie de titres continue à partir du h1', async () => {
    renderWithQuery(<EC_COM_03 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());

    expect(screen.queryAllByRole('heading', { level: 3 })).toHaveLength(0);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(4);
    cleanup();
  });

  it('EC-COM-03 ne rend pas de landmark main imbriqué', async () => {
    renderWithQuery(<EC_COM_03 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());
    expect(screen.queryAllByRole('main')).toHaveLength(0);
    cleanup();
  });

  it('EC-COM-03 révoque la session serveur lors de la déconnexion', async () => {
    renderWithQuery(<EC_COM_03 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /déconnexion/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/auth/logout', {}, { sansRefresh: true });
    });
    await waitFor(() => {
      expect(userStore.getState().estAuthentifie).toBe(false);
      expect(userStore.getState().session).toBeNull();
    });
    cleanup();
  });
});

/** EC-GES-01 est une page réelle (lot L13-01) qui intègre le formulaire d'initialisation et l'assistant d'import. */
describe('page EC-GES-01 (réelle, lot L13-01)', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-GES-01 se charge et affiche le titre dinitialisation', async () => {
    renderWithQuery(<EC_GES_01 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByText(/Initialiser un nouveau semestre/i)).toBeInTheDocument();
    cleanup();
  });

  it('EC-GES-01 rend lassistant dimport (section import du wireframe)', async () => {
    renderWithQuery(<EC_GES_01 />);
    expect(screen.getByText(/Import CSV des référentiels/i)).toBeInTheDocument();
    cleanup();
  });

  it('EC-GES-01 ne rend ni code technique ni landmark main imbriqué', async () => {
    renderWithQuery(<EC_GES_01 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());
    expect(screen.queryByText('EC-GES-01')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('main')).toHaveLength(0);
    cleanup();
  });
});

/** EC-ADM-01 est une page réelle (lot L09-04) qui délègue à UsersAdminPage. */
describe('page EC-ADM-01 (réelle, lot L09-04)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: [],
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-ADM-01 se charge et affiche le titre Utilisateurs', async () => {
    renderWithQuery(<EC_ADM_01 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getAllByText(/Utilisateurs/i).length).toBeGreaterThan(0);
    cleanup();
  });

  it('EC-ADM-01 affiche les codes de rôle et de département au lieu des identifiants', async () => {
    const roleId = '22222222-2222-4222-8222-222222222222';
    const departementId = '33333333-3333-4333-8333-333333333333';
    vi.mocked(api.get).mockResolvedValue({
      data: [
        {
          id: '11111111-1111-4111-8111-111111111111',
          email: 'alice@example.fr',
          nom: 'Dupont',
          prenom: 'Alice',
          roleId,
          roleCode: 'admin',
          departementId,
          departementCode: 'INFO',
          estActif: true,
        },
        {
          id: '44444444-4444-4444-8444-444444444444',
          email: 'bob@example.fr',
          nom: 'Martin',
          prenom: 'Bob',
          roleId: '55555555-5555-4555-8555-555555555555',
          roleCode: 'rdep',
          departementId: null,
          departementCode: null,
          estActif: true,
        },
      ],
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });

    renderWithQuery(<EC_ADM_01 />);

    await waitFor(() => expect(screen.getByText('alice@example.fr')).toBeInTheDocument());
    expect(screen.getByText('admin')).toBeInTheDocument();
    expect(screen.getByText('INFO')).toBeInTheDocument();
    expect(screen.getByText('rdep')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.queryByText(roleId)).not.toBeInTheDocument();
    expect(screen.queryByText(departementId)).not.toBeInTheDocument();
    cleanup();
  });
});

/** EC-ADM-02 est une page réelle (lot L09-04) qui délègue à ReferentielsAdminPage. */
describe('page EC-ADM-02 (réelle, lot L09-04)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: [],
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-ADM-02 se charge et affiche le titre Référentiels', async () => {
    renderWithQuery(<EC_ADM_02 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getAllByText(/Référentiels/i).length).toBeGreaterThan(0);
    cleanup();
  });
});

/** EC-ADM-03 est une page réelle (lot L09-04) qui délègue à ParametresAdminPage. */
describe('page EC-ADM-03 (réelle, lot L09-04)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: [],
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-ADM-03 se charge et affiche le titre Paramètres système', async () => {
    renderWithQuery(<EC_ADM_03 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getAllByText(/Paramètres système/i).length).toBeGreaterThan(0);
    cleanup();
  });
});

/** EC-ADM-04 est une page réelle (lot L09-04) qui délègue à AuditAdminPage. */
describe('page EC-ADM-04 (réelle, lot L09-04)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: [],
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-ADM-04 se charge et affiche le titre Journal d’audit', async () => {
    renderWithQuery(<EC_ADM_04 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getAllByText(/Journal d’audit/i).length).toBeGreaterThan(0);
    cleanup();
  });
});

/** EC-GES-02 est une page réelle (lot L09-06) qui délègue à PlanEtudesPage. */
describe('page EC-GES-02 (réelle, lot L09-06)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: [],
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });
    vi.mocked(contraintesApi.lister).mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 50, total: 0, requestId: 'test', timestamp: new Date().toISOString() },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-GES-02 se charge et affiche le titre Plan d’études', async () => {
    renderWithQuery(<EC_GES_02 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getAllByText(/Plan d.études/i).length).toBeGreaterThan(0);
    cleanup();
  });

  it('EC-GES-02 ne rend ni code technique ni landmark main imbriqué', async () => {
    renderWithQuery(<EC_GES_02 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());
    expect(screen.queryByText('EC-GES-02')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('main')).toHaveLength(0);
    cleanup();
  });
});

/** EC-GES-03 est une page réelle (lot L09-06) qui délègue à ContraintesPage. */
describe('page EC-GES-03 (réelle, lot L09-06)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: [],
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });
    vi.mocked(contraintesApi.lister).mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 50, total: 0, requestId: 'test', timestamp: new Date().toISOString() },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-GES-03 se charge et affiche le titre Contraintes', async () => {
    renderWithQuery(<EC_GES_03 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getAllByText(/Contraintes/i).length).toBeGreaterThan(0);
    cleanup();
  });

  it('EC-GES-03 ne rend ni code technique ni landmark main imbriqué', async () => {
    renderWithQuery(<EC_GES_03 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());
    expect(screen.queryByText('EC-GES-03')).not.toBeInTheDocument();
    expect(screen.queryAllByRole('main')).toHaveLength(0);
    cleanup();
  });
});

/** EC-GES-04 est une page réelle (lot L10-01) qui délègue à GenerationPage. */
describe('page EC-GES-04 (réelle, lot L10-01)', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockResolvedValue({
      data: [],
      meta: { requestId: 'test', timestamp: new Date().toISOString() },
    });
    vi.mocked(contraintesApi.lister).mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 50, total: 0, requestId: 'test', timestamp: new Date().toISOString() },
    });
  });
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-GES-04 se charge et affiche le titre Génération de scénarios', async () => {
    renderWithQuery(<EC_GES_04 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getAllByText(/Génération de scénarios/i).length).toBeGreaterThan(0);
    cleanup();
  });
});

/*───── Tests EC-GES-09 / EC-GES-10 / EC-GES-11 (lot L09-11) ─────*/

vi.mock('@/lib/publication.api', () => ({
  publicationApi: {
    listerVersions: vi.fn().mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 100, total: 0 },
    }),
    obtenirVersion: vi.fn().mockResolvedValue(null as any), // eslint-disable-line @typescript-eslint/no-explicit-any -- any-justify: mock de test, retour null pour simplifier
    transitionnerVersion: vi.fn().mockResolvedValue(null as any), // eslint-disable-line @typescript-eslint/no-explicit-any -- any-justify: mock de test, retour null pour simplifier
    dupliquerVersionArchivee: vi.fn().mockResolvedValue(null as any), // eslint-disable-line @typescript-eslint/no-explicit-any -- any-justify: mock de test, retour null pour simplifier
    preparerExport: vi.fn().mockResolvedValue({
      exportId: 'e-test',
      url: 'http://test.local/export.xlsx',
      expiresAt: new Date().toISOString(),
    }),
    listerExports: vi.fn().mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 50, total: 0 },
    }),
  },
}));

describe('pages EC-GES-09 / EC-GES-10 / EC-GES-11 (lot L09-11)', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('EC-GES-09 se charge et affiche le titre Publication', async () => {
    renderWithQuery(<EC_GES_09 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Publication/i,
    );
    cleanup();
  });

  it('EC-GES-10 se charge et affiche le titre Archivage', async () => {
    renderWithQuery(<EC_GES_10 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Archivage/i,
    );
    cleanup();
  });

  it('EC-GES-11 se charge et affiche le titre Exports', async () => {
    renderWithQuery(<EC_GES_11 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      /Exports/i,
    );
    cleanup();
  });
});


vi.mock('@/lib/direction.api', () => ({
  directionApi: {
    listerVersions: vi.fn().mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 20, total: 0 },
    }),
    listerStatutsValidation: vi.fn().mockResolvedValue([]),
    transitionnerVersion: vi.fn().mockResolvedValue({}),
    dupliquerVersionArchivee: vi.fn().mockResolvedValue({}),
    preparerExport: vi.fn().mockResolvedValue({
      exportId: 'e-test',
      url: 'http://test.local/export.xlsx',
      expiresAt: new Date().toISOString(),
    }),
    listerExports: vi.fn().mockResolvedValue({
      items: [],
      meta: { page: 1, pageSize: 50, total: 0 },
    }),
  },
}));

/**
 * EC-DIR-01 à EC-DIR-05 sont des pages réelles (lot L09-13).
 * Ce test vérifie qu'elles se chargent sans erreur et affichent leur en-tête.
 */
describe('pages EC-DIR-01 à EC-DIR-05 (réelles, lot L09-13)', () => {
  afterEach(() => {
    cleanup();
    queryClient.clear();
    versionStore.setState({ contexteRepartition: null });
  });

  it('EC-DIR-01 se charge et affiche le titre des scénarios', async () => {
    renderWithQuery(<EC_DIR_01 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    cleanup();
  });

  it('EC-DIR-02 se charge et affiche le titre de validation', async () => {
    renderWithQuery(<EC_DIR_02 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    cleanup();
  });

  it('EC-DIR-03 se charge et affiche le titre de rejet', async () => {
    renderWithQuery(<EC_DIR_03 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    cleanup();
  });

  it('EC-DIR-04 se charge et affiche le titre d’archivage', async () => {
    renderWithQuery(<EC_DIR_04 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    cleanup();
  });

  it('EC-DIR-04 expose une hiérarchie de titres continue', async () => {
    renderWithQuery(<EC_DIR_04 />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument());
    const niveaux = screen
      .getAllByRole('heading')
      .map((titre) => Number(titre.getAttribute('aria-level') ?? titre.tagName.substring(1)));
    expect(niveaux).toEqual([1, 2, 2]);
    cleanup();
  });

  it('EC-DIR-05 se charge et affiche le titre des exports', async () => {
    renderWithQuery(<EC_DIR_05 />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument(),
    );
    cleanup();
  });
});

});

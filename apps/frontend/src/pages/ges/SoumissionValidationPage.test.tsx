// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SoumissionValidationPage } from './SoumissionValidationPage';

const UUID_VERSION = '11111111-1111-4111-8111-111111111111';

vi.mock('@/lib/couverture.api', () => ({
  couvertureApi: { lireCouverture: vi.fn() },
}));
vi.mock('@/lib/planning.api', () => ({
  planningApi: { listerVerrous: vi.fn() },
}));
vi.mock('@/lib/versions.api', () => ({
  versionsApi: { transitionner: vi.fn() },
}));
let capturerSurSelection: ((id: string) => void) | null = null;
vi.mock('@/pages/SelecteurVersion', () => ({
  SelecteurVersion: vi.fn(({ surSelection }: { surSelection: (id: string) => void }) => {
    capturerSurSelection = surSelection;
    return null;
  }),
}));

import { couvertureApi } from '@/lib/couverture.api';
import { planningApi } from '@/lib/planning.api';
import { versionsApi } from '@/lib/versions.api';

const mockLireCouverture = vi.mocked(couvertureApi.lireCouverture);
const mockListerVerrous = vi.mocked(planningApi.listerVerrous);
const mockTransitionner = vi.mocked(versionsApi.transitionner);

function rendrePage() {
  return render(
    <MemoryRouter initialEntries={['/ges/soumission-validation']}>
      <SoumissionValidationPage />
    </MemoryRouter>,
  );
}

async function rendreEtSelectionner() {
  // Premier act : monte le composant, capturerSurSelection est fixé
  await act(async () => {
    rendrePage();
  });
  // Deuxième act : déclenche la sélection de version
  await act(async () => {
    capturerSurSelection?.(UUID_VERSION);
  });
}

beforeEach(() => {
  mockLireCouverture.mockClear();
  mockListerVerrous.mockClear();
  mockTransitionner.mockClear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('SoumissionValidationPage (EC-GES-08, TAKT-L13-02)', () => {
  it('affiche le taux de couverture quand une version est sélectionnée', async () => {
    mockLireCouverture.mockResolvedValue({
      parAffectation: [],
      parDepartement: [],
      tauxGlobal: 100,
      estConforme: true,
      seancesOrphelines: [],
    });
    mockListerVerrous.mockResolvedValue({ items: [], meta: { page: 1, pageSize: 100, total: 0 } });

    await rendreEtSelectionner();
    await waitFor(() => {
      expect(mockLireCouverture).toHaveBeenCalledWith(UUID_VERSION);
    });
    expect(screen.getByText(/Couverture pédagogique/)).toBeInTheDocument();
    expect(screen.getByText(/Taux de couverture global/)).toBeInTheDocument();
  });

  it('désactive le bouton de soumission quand la couverture n’est pas conforme', async () => {
    mockLireCouverture.mockResolvedValue({
      parAffectation: [],
      parDepartement: [],
      tauxGlobal: 75,
      estConforme: false,
      seancesOrphelines: ['s-1'],
    });
    mockListerVerrous.mockResolvedValue({ items: [], meta: { page: 1, pageSize: 100, total: 0 } });

    await rendreEtSelectionner();
    await waitFor(() => {
      expect(screen.getByText(/75 %/)).toBeInTheDocument();
    });
    const bouton = screen.getByRole('button', { name: /Couverture incomplète/i });
    expect(bouton).toBeDisabled();
  });

  it('affiche un message de succès après soumission', async () => {
    mockLireCouverture.mockResolvedValue({
      parAffectation: [],
      parDepartement: [],
      tauxGlobal: 100,
      estConforme: true,
      seancesOrphelines: [],
    });
    mockListerVerrous.mockResolvedValue({ items: [], meta: { page: 1, pageSize: 100, total: 0 } });
    mockTransitionner.mockResolvedValue({
      id: UUID_VERSION,
      semestreId: 's-1',
      anneeId: 'a-1',
      etat: 'brouillon',
      snapshotId: null,
      datePublication: null,
      publiePar: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });

    await rendreEtSelectionner();
    await waitFor(() => {
      const b = screen.getByRole('button', { name: /soumet.*département/i });
      expect(b).not.toBeDisabled();
    });
    const bouton = screen.getByRole('button', { name: /soumet.*département/i });
    await act(async () => {
      bouton.click();
    });
    expect(mockTransitionner).toHaveBeenCalledWith(UUID_VERSION, {
      action: 'soumettreValidation',
    });
    await waitFor(() => {
      expect(screen.getByText(/soumise pour validation Département avec succès/i)).toBeInTheDocument();
    });
  });
});
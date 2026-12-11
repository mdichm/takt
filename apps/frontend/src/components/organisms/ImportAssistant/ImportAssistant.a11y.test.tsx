// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { expectAccessible } from '@/test/a11y';
import ImportAssistant from './ImportAssistant';

describe('ImportAssistant — accessibilité', () => {
  it('ne produit aucune violation axe', async () => {
    const { container } = render(<ImportAssistant />);
    await expectAccessible(container.firstElementChild as HTMLElement | null);
  });

  it('associe un nom accessible au sélecteur de type CSV', () => {
    render(<ImportAssistant />);
    expect(screen.getByLabelText('Type de référentiel')).toBeInTheDocument();
  });

  it('associe un nom accessible au sélecteur d’année source', () => {
    render(<ImportAssistant />);
    fireEvent.click(screen.getByRole('button', { name: 'Année clôturée' }));
    expect(screen.getByLabelText('Année source (clôturée)')).toBeInTheDocument();
  });
});

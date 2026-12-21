// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { userStore } from '@/stores/userStore';
import { deconnecterSession } from '@/lib/deconnexion';
import { Bouton } from '@/components/atoms/Bouton';
import { EtatChargement } from '@/components/molecules/EtatChargement';
import { EtatErreur } from '@/components/molecules/EtatErreur';
import { DICTIONNAIRE_FR, resoudre } from '@/i18n/fr';
import { useProfil, useDepartements } from './useProfil';
import { ThemeSelector } from './ThemeSelector';
import { PreferencesNotifications } from './PreferencesNotifications';
import { ChangementMotDePasse } from './ChangementMotDePasse';
import { ProfilFormulaire } from './ProfilFormulaire';

const DICT = DICTIONNAIRE_FR.profil;

function t(cle: string): string {
  return resoudre(DICT, cle);
}

export default function ProfilePage(): JSX.Element {
  const navigate = useNavigate();
  const { session } = userStore((state) => ({
    session: state.session,
  }));

  const { profil, estChargement: estChargementProfil, erreur: erreurProfil, recharger: rechargerProfil } = useProfil();
  const {
    departements,
    estChargement: estChargementDepartements,
    erreur: erreurDepartements,
    recharger: rechargerDepartements,
  } = useDepartements();

  const optionsDepartement = useMemo(
    () => departements.map((d) => ({ valeur: d.id, libelle: d.libelle })),
    [departements]
  );
  const estChargement = estChargementProfil || estChargementDepartements;
  const erreur = erreurProfil ?? erreurDepartements;
  const recharger = () => {
    rechargerProfil();
    rechargerDepartements();
  };
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);

  const gererDeconnexion = useCallback(async (): Promise<void> => {
    if (deconnexionEnCours) {
      return;
    }
    setDeconnexionEnCours(true);
    await deconnecterSession();
    navigate('/login', { replace: true });
  }, [deconnexionEnCours, navigate]);

  if (estChargement) {
    return <EtatChargement libelle={t('chargement')} />;
  }

  if (erreur) {
    return (
      <EtatErreur
        message={t('erreurChargement')}
        onReessayer={recharger}
      />
    );
  }

  if (!profil) {
    return <EtatErreur message={t('profilIntrouvable')} />;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-l)', padding: 'var(--space-l)' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-m)' }}>
        <div>
          <h1 style={{ fontSize: 'var(--font-size-h1)', margin: 0, color: 'var(--color-text-primary)' }}>
            {t('titre')}
          </h1>
          <p style={{ fontSize: 'var(--font-size-body)', color: 'var(--color-text-secondary)', margin: 'var(--space-xxs) 0 0 0' }}>
            {t('sousTitre')}
          </p>
        </div>
        <Bouton
          libelle={t('bouton.deconnexion')}
          variante="danger"
          taille="petite"
          onClick={() => void gererDeconnexion()}
          chargement={deconnexionEnCours}
        />
      </header>

      <section style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 'var(--space-l)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-l)' }}>
          <ProfilFormulaire
            profil={profil}
            optionsDepartement={optionsDepartement}
          />
          <ChangementMotDePasse />
        </div>

        <aside style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-l)' }}>
          <ThemeSelector />
          <PreferencesNotifications />
        </aside>
      </section>

      <footer
        style={
          {
            marginTop: 'var(--space-m)',
            paddingTop: 'var(--space-s)',
            borderTop: `var(--border-width) solid var(--color-border)`,
            fontSize: 'var(--font-size-caption)',
            color: 'var(--color-text-secondary)',
          }
        }
      >
        {t('role')} {session?.email}
      </footer>
    </div>
  );
}

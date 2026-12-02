// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bouton } from '@/components/atoms/Bouton';
import { Alerte } from '@/components/atoms/Alerte';
import { EtatChargement } from '@/components/molecules/EtatChargement';
import { EtatErreur } from '@/components/molecules/EtatErreur';
import { SelecteurVersion } from '@/pages/SelecteurVersion';
import { couvertureApi } from '@/lib/couverture.api';
import { planningApi } from '@/lib/planning.api';
import { versionsApi } from '@/lib/versions.api';
import { DICTIONNAIRE_FR } from '@/i18n/fr';
import { type Couverture, type Lock } from '@takt/contracts';

const DICO = DICTIONNAIRE_FR.ges.soumission as Record<string, string>;

function t(cle: string): string {
  return DICO[cle] ?? cle;
}

/**
 * EC-GES-08 — Soumission pour validation Département (TAKT-L13-02).
 * Affichage :
 *  - sélecteur de version,
 *  - taux de couverture global (doit être exactement 100 %),
 *  - séances orphelines,
 *  - verrous de séance (résolus / non résolus),
 *  - garde-fou : bouton de soumission désactivé si couverture incomplète ou conflits durs.
 * Action : POST /versions/:id/transition avec action 'soumettreValidation'.
 */
export function SoumissionValidationPage(): JSX.Element {
  const navigate = useNavigate();
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [succes, setSucces] = useState(false);
  const [versionId, setVersionId] = useState<string>('');
  const [couverture, setCouverture] = useState<Couverture | null>(null);
  const [verrous, setVerrous] = useState<Lock[]>([]);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  const chargerDonnees = useCallback(async (): Promise<void> => {
    if (!versionId) {
      setCouverture(null);
      setVerrous([]);
      setChargement(false);
      return;
    }
    setChargement(true);
    setErreur(null);
    try {
      const [reponseCouverture, reponseVerrous] = await Promise.all([
        couvertureApi.lireCouverture(versionId),
        planningApi.listerVerrous({
          versionId,
          page: 1,
          pageSize: 100,
        }),
      ]);
      setCouverture(reponseCouverture);
      setVerrous(reponseVerrous.items);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : 'Impossible de charger les données de soumission.');
    } finally {
      setChargement(false);
    }
  }, [versionId]);

  useEffect(() => {
    chargerDonnees();
  }, [chargerDonnees]);

  // Un verrou présent dans la liste est actif (non résolu). Il n'existe pas
  // de champ de statut "resolu" sur le modèle Lock : tout verrou listé est un conflit dur.
  const verrousNonResolus = verrous;

  const couvertureComplete =
    couverture !== null && couverture.estConforme && couverture.tauxGlobal === 100;

  const conflitsDurs = verrousNonResolus.length > 0;

  const peutSoumettre = couvertureComplete && !conflitsDurs && versionId !== '';

  const soumettre = useCallback(async (): Promise<void> => {
    if (!versionId || !peutSoumettre) return;
    setEnvoiEnCours(true);
    setErreur(null);
    try {
      await versionsApi.transitionner(versionId, {
        action: 'soumettreValidation',
      });
      setSucces(true);
      setChargement(false);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t('erreur');
      setErreur(
        err instanceof Error && err.message.includes('transition interdite')
          ? t('erreurTransitionInterdite')
          : message,
      );
    } finally {
      setEnvoiEnCours(false);
    }
  }, [versionId, peutSoumettre]);

  const tx = couverture?.tauxGlobal ?? 0;
  const isConforme = couverture?.estConforme ?? false;

  return (
    <section style={{ padding: 'var(--space-xl)' }}>
      <h1 style={{ marginBottom: 'var(--space-xs)' }}>{t('titre')}</h1>
      <p style={{ color: 'var(--color-text-secondary)', marginBottom: 'var(--space-xl)' }}>
        {t('sousTitre')}
      </p>

      <SelecteurVersion
        versionIdSelectionnee={versionId || null}
        surSelection={(id) => {
          setVersionId(id);
          setSucces(false);
          setErreur(null);
        }}
      />

      {chargement && <EtatChargement libelle={t('chargement')} />}

      {erreur && !succes && (
        <EtatErreur
          titre={t('erreur')}
          message={erreur}
          onReessayer={() => setChargement(true)}
        />
      )}

      {succes && (
        <div style={{ padding: 'var(--space-xl)', textAlign: 'center' }}>
          <Alerte variante='succès' message={t('succes')} />
          <Bouton
            variante='secondaire'
            libelle={t('boutonRetour')}
            onClick={() => setSucces(false)}
          />
        </div>
      )}

      {!versionId || !couverture ? (
        <div style={{ marginTop: 'var(--space-xl)', textAlign: 'center' }}>
          <p>{t('vide')}</p>
        </div>
      ) : (
        <>
          <div style={{ marginTop: 'var(--space-xl)', marginBottom: 'var(--space-xl)' }}>
            <h2>{t('couverture')}</h2>
            <dl style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-m)' }}>
              <dt>{t('tauxGlobal')}</dt>
              <dd>
                {tx.toFixed(0)} %
                {' '}
                {isConforme ? t('estConforme') : t('nonConforme')}
              </dd>
              <dt>{t('seancesOrphelines')}</dt>
              <dd>{couverture.seancesOrphelines.length}</dd>
              <dt>{t('verrousResolus')}</dt>
              <dd>0</dd>
              <dt>{t('verrousNonResolus')}</dt>
              <dd>{verrousNonResolus.length}</dd>
            </dl>
            <p
              style={{
                marginTop: 'var(--space-s)',
                color: conflitsDurs ? 'var(--color-error)' : 'var(--color-text-primary)',
              }}
            >
              {t('messageGarde')}
            </p>
          </div>

          <div style={{ display: 'flex', gap: 'var(--space-m)' }}>
            <Bouton
              variante={peutSoumettre ? 'primaire' : 'secondaire'}
              disabled={!peutSoumettre || envoiEnCours}
              chargement={envoiEnCours}
              libelle={peutSoumettre ? t('boutonSoumettre') : t('boutonSoumettreDesactive')}
              onClick={soumettre}
            />
            <Bouton variante='secondaire' libelle={t('boutonRetour')} onClick={() => navigate('/accueil')} />
          </div>
        </>
      )}
    </section>
  );
}
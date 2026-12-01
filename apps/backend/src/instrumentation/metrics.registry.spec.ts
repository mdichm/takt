// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
// ============================================================================
// TAKT — Tests unitaires du registre de métriques
// Fichier : apps/backend/src/instrumentation/metrics.registry.spec.ts
// Ticket : TAKT-L11-02
// ============================================================================

import { describe, expect, it } from 'vitest';
import { MetricsRegistry } from './metrics.registry';

const METTRIQUES_ATTENDUES = [
  // Infra
  'http_request_duration_seconds',
  'http_requests_total',
  // Métier
  'takt_generations_started_total',
  'takt_generations_completed_total',
  'takt_generations_failed_total',
  'takt_generation_duration_seconds',
  'takt_scenarios_generated',
  'takt_coverage_ratio',
  'takt_versions_stuck_24h',
  'takt_workflow_transitions_total',
  'takt_workflow_rejected_dir_total',
  'takt_workflow_submitted_dir_total',
  'takt_exports_generated_total',
  'takt_exports_failed_total',
  'takt_active_edition_locks',
  'takt_incompatible_locks_detected_total',
  // Solver
  'takt_solver_solve_duration_seconds',
  'takt_solver_queue_depth',
  'takt_solver_queue_wait_seconds',
  'takt_solver_status',
  'takt_solver_memory_bytes',
];

describe('MetricsRegistry', () => {
  it('déclare les 21 métriques attendues', async () => {
    const registre = new MetricsRegistry();
    const texte = await registre.metrics();
    for (const nom of METTRIQUES_ATTENDUES) {
      expect(texte).toContain(nom);
    }
  });

  it('n’expose pas de métrique en doublon', async () => {
    const registre = new MetricsRegistry();
    const texte = await registre.metrics();
    for (const nom of METTRIQUES_ATTENDUES) {
      const occurrences = (texte.match(new RegExp(`^# HELP ${nom}\\b`, 'm')) ?? []).length;
      expect(occurrences).toBe(1);
    }
  });

  it('définit les buckets de l’histogramme http_request_duration_seconds', async () => {
    const registre = new MetricsRegistry();
    registre.httpRequestDuration.observe({ method: 'GET', route: '/', status: '200' }, 0.1);
    const texte = await registre.metrics();
    const bucketLignes = texte.match(/http_request_duration_seconds_bucket\{[^}]*le="([^"]+)"/g) ?? [];
    const bornes = bucketLignes
      .map((ligne) => {
        const m = ligne.match(/le="([^"]+)"/);
        return m?.[1];
      })
      .filter((b): b is string => b !== undefined && b !== '+Inf');
    expect(bornes).toEqual(['0.05', '0.1', '0.25', '0.5', '1', '2.5', '5', '10']);
  });

  it('définit les buckets de l’histogramme takt_generation_duration_seconds', async () => {
    const registre = new MetricsRegistry();
    registre.generationDurationSeconds.observe({ generationId: 'global' }, 42);
    const texte = await registre.metrics();
    const bucketLignes = texte.match(/takt_generation_duration_seconds_bucket\{[^}]*le="([^"]+)"/g) ?? [];
    const bornes = bucketLignes
      .map((ligne) => {
        const m = ligne.match(/le="([^"]+)"/);
        return m?.[1];
      })
      .filter((b): b is string => b !== undefined && b !== '+Inf');
    expect(bornes).toEqual(['1', '10', '30', '60', '120', '300', '600']);
  });

  it('applique le label par défaut app=takt-backend', async () => {
    const registre = new MetricsRegistry();
    const texte = await registre.metrics();
    expect(texte).toContain('app="takt-backend"');
  });

  it('reset() vide le registre', async () => {
    const registre = new MetricsRegistry();
    let texte = await registre.metrics();
    expect(texte).toContain('http_requests_total');
    registre.reset();
    texte = await registre.metrics();
    expect(texte).not.toContain('http_requests_total');
  });
});

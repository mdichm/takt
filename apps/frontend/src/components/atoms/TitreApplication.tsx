// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Logo et titre principal de l'application.
 *
 * Le SVG est décoratif pour la mise en page, mais son nom accessible permet
 * aux lecteurs d'écran d'identifier l'application.
 */
export function TitreApplication(): JSX.Element {
  return (
    <h1 style={{ margin: 0 }}>
      <img
        src="/brand/TAKT_logo_master_color.svg"
        alt="TAKT"
        width={466}
        height={210}
        style={{ display: 'block', width: 'min(14rem, 100%)', height: 'auto' }}
      />
    </h1>
  );
}

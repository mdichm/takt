// Copyright (C) 2026 TAKT
// SPDX-License-Identifier: AGPL-3.0-only
/// <reference types="vite/client" />

// Déclaration pour les imports de fichiers CSS (side-effect imports) - requis pour TS 7
declare module '*.css' {
  const content: string;
  export default content;
}
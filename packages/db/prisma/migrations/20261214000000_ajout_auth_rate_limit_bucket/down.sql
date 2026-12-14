-- TAKT-L03-03 — Rollback : supprime les compteurs de limitation d'authentification

DROP INDEX IF EXISTS "AuthRateLimitBucket_categorie_fenetreDebut_idx";
DROP INDEX IF EXISTS "AuthRateLimitBucket_expireLe_idx";
DROP INDEX IF EXISTS "AuthRateLimitBucket_cle_key";
DROP TABLE IF EXISTS "AuthRateLimitBucket";

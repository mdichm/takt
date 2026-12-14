-- TAKT-L03-03 — Compteurs de limitation d'authentification partagés entre instances
-- Les clés sont des HMAC : aucune adresse IP ni identifiant utilisateur n'est stocké en clair.

CREATE TABLE "AuthRateLimitBucket" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cle" TEXT NOT NULL,
    "categorie" TEXT NOT NULL,
    "compteur" INTEGER NOT NULL DEFAULT 0,
    "fenetreDebut" TIMESTAMP(3) NOT NULL,
    "expireLe" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuthRateLimitBucket_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthRateLimitBucket_cle_key" ON "AuthRateLimitBucket"("cle");
CREATE INDEX "AuthRateLimitBucket_expireLe_idx" ON "AuthRateLimitBucket"("expireLe");
CREATE INDEX "AuthRateLimitBucket_categorie_fenetreDebut_idx" ON "AuthRateLimitBucket"("categorie", "fenetreDebut");

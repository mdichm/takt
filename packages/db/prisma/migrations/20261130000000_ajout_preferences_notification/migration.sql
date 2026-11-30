-- Migration TAKT-L10-05 : préférences de notification utilisateur + champs Notification
-- Ajout des colonnes notificationsEmail / notificationsInApp sur Utilisateur
-- Ajout des colonnes luAt / payload sur Notification

-- Préférences utilisateur (valeur par défaut true = notifié)
ALTER TABLE "Utilisateur"
  ADD COLUMN "notificationsEmail" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "notificationsInApp" BOOLEAN NOT NULL DEFAULT true;

-- Date de lecture et payload JSON sur Notification
ALTER TABLE "Notification"
  ADD COLUMN "luAt" TIMESTAMP WITH TIME ZONE,
  ADD COLUMN "payload" JSON;
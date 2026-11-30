-- Rollback TAKT-L10-05 : suppression des colonnes ajoutées

ALTER TABLE "Notification"
  DROP COLUMN "payload",
  DROP COLUMN "luAt";

ALTER TABLE "Utilisateur"
  DROP COLUMN "notificationsInApp",
  DROP COLUMN "notificationsEmail";
# Runbook — DiskSpaceLow

## Alerte
`(node_filesystem_avail_bytes / node_filesystem_size_bytes) * 100 < 15` pendant 5 min.
Criticité : critique.

## Action immédiate
1. Identifier le volume presque plein : `df -h` sur l’hôte.
2. Nettoyer les logs anciens et les exports expirés.
3. Augmenter le volume disque si nécessaire.

## Escalade
DevOps.

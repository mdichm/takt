# Runbook — HighLatency

## Alerte
`histogram_quantile(0.95, rate(http_request_duration_seconds_bucket{job="backend"}[5m])) > 0.5` pendant 5 min.
Criticité : avertissement.

## Action immédiate
1. Identifier l’endpoint lent dans Grafana (panel Latency Heatmap).
2. Vérifier la charge DB et les requêtes lentes (pg_stat_activity).
3. Vérifier les ressources CPU/mémoire du conteneur backend.
4. Redémarrer le backend si la latence persiste.

## Escalade
DevOps.

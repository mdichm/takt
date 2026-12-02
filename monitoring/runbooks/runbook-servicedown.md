# Runbook — ServiceDown

## Alerte
`up{job=~"backend|frontend|postgres|prometheus|grafana"} == 0` pendant 1 min.
Criticité : critique.

## Action immédiate
1. Vérifier le statut du conteneur : `docker ps | grep <job>`
2. Consulter les logs : `docker logs <conteneur>`
3. Redémarrer le service si nécessaire : `docker restart <conteneur>`
4. Vérifier la santé de l’endpoint : `curl -i http://<instance>/health` (backend) ou `/` (frontend)

## Escalade
Si récurrent : DevOps → Architecte.

## Liens
- Prometheus : http://localhost:9090
- Grafana : http://localhost:3001 (dashboard Takt — Infrastructure)

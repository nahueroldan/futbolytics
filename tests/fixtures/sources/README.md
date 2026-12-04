# Capturas de fuentes

- `espn-scoreboard-2026.json`, `espn-scoreboard-details-2026.json`, `espn-standings-apertura-2026.json`: capturas reales de ESPN (scoreboard y standings de la LPF 2026).
- `espn-scoreboard-penales-duplicado.json`: recorte de `espn-scoreboard-2026.json` con 3 eventos. El `401871430` (`STATUS_FINAL_PEN`, 2-2 con `shootoutScore` 4 y 3) y el `401871437` (`STATUS_FINAL_AET`) son reales. El `401871999` es SINTETICO: copia del `401871437` con id nuevo, fecha anterior y `STATUS_POSTPONED` en 0-0, para reproducir el postergado que ESPN deja publicado cuando reprograma un partido con id nuevo. No se capturo un caso real; la forma replica el payload de ESPN.
- `promiedos-*.json`: capturas o sinteticos de Promiedos (ver el nombre).

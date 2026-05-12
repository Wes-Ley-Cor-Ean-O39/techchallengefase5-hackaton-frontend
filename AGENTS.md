# AGENTS.md · Frontend Hackaton Fase 5

## Objetivo
Interface web estatica para demonstrar o fluxo ponta a ponta do hackaton:
cadastro/login, upload via presign, acompanhamento de processamento e leitura de relatorio Markdown.

## Padroes
- Front sem build step: HTML, CSS e JavaScript puro.
- Configuracoes de URLs ficam no proprio app e sao persistidas em `localStorage`.
- Nao armazenar credenciais AWS no navegador.
- A consulta de relatorio deve passar pelo Gatekeeper, que gera/proxy links seguros.

## Contratos consumidos
- Auth API: `POST /auth`
- Gatekeeper: `POST /uploads/presign`
- Gatekeeper: `GET /uploads/status/{uploadId}`
- Gatekeeper: `GET /uploads/reports/{uploadId}`
- Gatekeeper: `GET /uploads/reports/{uploadId}/markdown`

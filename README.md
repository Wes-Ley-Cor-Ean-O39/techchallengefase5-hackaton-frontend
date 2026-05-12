# Hackaton Fase 5 · Frontend

Interface estatica para demonstrar o fluxo completo:

- cadastro/login via Lambda Auth
- upload de imagem/PDF via presign do Gatekeeper
- consulta de status por `uploadId`
- leitura do `report.md` gerado pelo Mimir

## Como abrir

Para olhar layout localmente:

```bash
python3 -m http.server 5173
```

Depois acesse `http://localhost:5173`.

Para testar o fluxo real no navegador, prefira publicar na AWS. Abrir direto com `file://` deixa a origem como `null` e costuma quebrar CORS em API Gateway/S3.

## Configuracao

O app ja abre com URLs default. Use o botao **Ambiente** apenas se precisar trocar:

- Auth URL: endpoint `/auth`
- Gatekeeper URL: base publica que responde `/uploads`

As configuracoes ficam em `localStorage`.

O usuario nao cola URL de presign. O front chama `POST /uploads/presign`, envia o arquivo para o S3 com a URL retornada e acompanha o relatorio pelo `uploadId`.

## Publicacao na AWS

O caminho mais simples para demo e hospedar estes arquivos em um bucket S3 de site estatico.

No CloudShell ou em uma maquina com credenciais AWS validas:

```bash
cd techchallengefase5-hackaton-frontend
./deploy-s3.sh
```

Tambem existe a esteira **🚀 Deploy Frontend**, acionada em push na `main` ou manualmente pelo GitHub Actions. Secrets esperadas:

- `AWS_ACCESS_KEY_ID`
- `AWS_SECRET_ACCESS_KEY`
- `AWS_SESSION_TOKEN`

O script:

- cria/atualiza o bucket `techchallenge-fase5-hackaton-frontend-<account>`
- habilita website estatico
- publica `index.html`, `styles.css` e `app.js`
- configura CORS no bucket raw `techchallenge-fase5-raw` para permitir `PUT` do navegador a partir do site publicado e de `http://localhost:5173`

Para usar HTTPS com CloudFront, a API do Gatekeeper tambem deve estar em HTTPS, preferencialmente via API Gateway/CloudFront. Se o front estiver em HTTPS e o Gatekeeper continuar em HTTP direto no NLB, o navegador pode bloquear por mixed content.

## Observacao

O browser nao recebe credenciais AWS. Upload usa URL pre-assinada e relatórios sao lidos via Gatekeeper.

# Deploy no Render.com (custo mínimo com Keycloak)

Este guia sobe o **Agenda** completo no Render usando [render.yaml](../render.yaml):

| Serviço | Plano | Custo/mês | Observação |
| --- | --- | :---: | --- |
| `agenda-web` | Static Site | $0 | SPA com rewrite `/* → /index.html` |
| `agenda-api` | Web Service (Free) | $0 | Dorme após 15 min de inatividade |
| `agenda-keycloak` | Web Service Docker (Free) | $0 | Build otimizado + heap reduzido (`256m`) + schema `keycloak` |
| `agenda-db` | Postgres 17 (`basic-256mb`) | ~$6 | Compartilhado entre API (`public`) e Keycloak (`keycloak`) |

---

## 1. Criar o Blueprint no Render

1. No painel do Render, clique em **New → Blueprint**.
2. Conecte o repositório `fabiohbfreitas/agenda` e escolha a branch `main`.
3. O Render lerá `render.yaml` e criará os 4 recursos (`agenda-db`, `agenda-keycloak`, `agenda-api`, `agenda-web`).
4. No primeiro deploy, anote as URLs HTTPS geradas para os três serviços:
   - Keycloak: `https://<seu-keycloak>.onrender.com`
   - API: `https://<sua-api>.onrender.com`
   - Web: `https://<seu-web>.onrender.com`

---

## 2. Variáveis/credenciais para configurar no Render

### `agenda-keycloak`
| Variável | Valor |
| --- | --- |
| `DATABASE_URL` | Preenchida automaticamente pelo Blueprint (`agenda-db`) |
| `KC_DB_SCHEMA` | `keycloak` (já definida no Blueprint) |
| `KC_HOSTNAME` | URL pública do Keycloak (ex.: `https://agenda-keycloak.onrender.com`) |
| `KC_BOOTSTRAP_ADMIN_USERNAME` | Usuário admin do console do Keycloak |
| `KC_BOOTSTRAP_ADMIN_PASSWORD` | Gerada automaticamente pelo Render (salve em um gerenciador de senhas) |

### `agenda-api`
| Variável | Valor |
| --- | --- |
| `DATABASE_URL` | Preenchida automaticamente pelo Blueprint (`agenda-db`) |
| `WEB_ORIGIN` | URL pública do frontend (ex.: `https://agenda-web.onrender.com`) |
| `KEYCLOAK_ISSUER` | `https://<seu-keycloak>.onrender.com/realms/agenda` |
| `KEYCLOAK_CLIENT_ID` | `agenda-web` (já definida) |
| `SMTP_HOST` | Host SMTP do provedor gratuito (ex.: `smtp.resend.com` ou `smtp-relay.brevo.com`) |
| `SMTP_PORT` | `587` (já definida) |
| `SMTP_USER` | Usuário/login SMTP do provedor |
| `SMTP_PASS` | API key / senha SMTP do provedor |
| `SMTP_FROM` | Remetente verificado (ex.: `Agenda <noreply@seudominio.com>`) |
| `SENTRY_DSN` | *(opcional)* DSN do projeto backend no Sentry |
| `APP_RELEASE` | *(opcional)* Tag/SHA da release para o Sentry |

### `agenda-web`
| Variável | Valor |
| --- | --- |
| `VITE_API_URL` | URL pública da API (ex.: `https://agenda-api.onrender.com`) |
| `VITE_OIDC_AUTHORITY` | `https://<seu-keycloak>.onrender.com/realms/agenda` |
| `VITE_OIDC_CLIENT_ID` | `agenda-web` (já definida) |
| `VITE_SENTRY_DSN` | *(opcional)* DSN do projeto frontend no Sentry |

> [!NOTE]
> Como variáveis `VITE_*` são embutidas no bundle no momento do build, dispare um novo **Manual Deploy → Clear build cache & deploy** em `agenda-web` depois de preenchê-las.

---

## 3. Credenciais e deploy automático no GitHub / GitHub Actions

### Opção mais simples (recomendada): deploy automático nativo do Render
- Ao conectar o repositório GitHub no Render Blueprint, o Render habilita **`autoDeploy: true`** automaticamente na branch `main`.
- **Nenhuma secret nova é necessária no GitHub Actions** — todo merge em `main` dispara o deploy dos serviços alterados automaticamente.
- O `GITHUB_TOKEN` padrão do GitHub Actions continua bastando para `ci.yml` (`gitleaks`, `verify`, `verify:full`) e `storybook.yml`.

### Opção avançada: só fazer deploy depois do CI passar
Se preferir travar o deploy até `CI/verify` e `CI/e2e` ficarem verdes:
1. Em cada serviço no Render (**Settings → Build & Deploy**), desligue **Auto-Deploy** e copie a **Deploy Hook URL**.
2. No GitHub (**Settings → Secrets and variables → Actions**), adicione:
   - `RENDER_KEYCLOAK_DEPLOY_HOOK`
   - `RENDER_API_DEPLOY_HOOK`
   - `RENDER_WEB_DEPLOY_HOOK`
3. Dispare um `curl -fsS -X POST "$HOOK_URL"` em um job `deploy` após `needs: [verify, e2e]` em `main`.

---

## 4. Checklist pós-deploy

1. **Keycloak Admin Console** (`https://<seu-keycloak>.onrender.com/admin`):
   - Se a URL gerada para `agenda-web` for diferente de `https://agenda-web.onrender.com`, abra o realm **`agenda`** → **Clients** → **`agenda-web`** e atualize:
     - **Root URL**
     - **Valid redirect URIs** (`https://<seu-web>.onrender.com/*`)
     - **Valid post logout redirect URIs** (`https://<seu-web>.onrender.com/*`)
     - **Web origins** (`https://<seu-web>.onrender.com`)
2. **Criar seu usuário:** acesse o app em produção e use **Register** na tela de login do Keycloak (o `realm.prod.json` não cria usuário `demo` com senha fixa).
3. **Validar endpoints:**
   - API health: `https://<sua-api>.onrender.com/health`
   - OpenAPI Scalar: `https://<sua-api>.onrender.com/docs`
   - Keycloak health: `https://<seu-keycloak>.onrender.com/health/ready`
4. **Atenção ao Free Tier:**
   - O workspace Free soma **750 h/mês** entre todos os Web Services Free (`agenda-api` + `agenda-keycloak`). Evite configurar ping *keep-alive* 24/7 nos dois ao mesmo tempo.
   - Se o `agenda-keycloak` sofrer OOM em picos (limite de 512 MB), suba apenas o serviço dele para Starter (`+$7/mês`) ou mova o Keycloak para uma VM gratuita com mais RAM.

# Agenda

Sistema de agendamento no estilo Cal.com onde cada profissional define sua disponibilidade, exceções e feriados, e compartilha um link público (`/{username}`) para visitantes reservarem horários no próprio fuso horário com atualização em tempo real.

- **Aplicação:** https://agenda-web-sczq.onrender.com
- **API Docs (Scalar / OpenAPI):** https://agenda-api-rua9.onrender.com/docs
- **Storybook (Design System):** https://fabiohbfreitas.github.io/agenda/
- **Licença:** [Unlicense](LICENSE)

---

## Capturas de tela

|          Página pública de reserva (`/:username`)          |             Modal de confirmação de reserva             |
| :--------------------------------------------------------: | :-----------------------------------------------------: |
| ![Página pública de reserva](docs/images/booking-page.png) | ![Modal de confirmação](docs/images/booking-dialog.png) |

---

## O que a plataforma resolve

- **Reserve sem conflitos de horário:** mesmo quando duas pessoas clicam no mesmo horário ao mesmo tempo, apenas uma confirmação é aceita — sem double-booking e sem reservas órfãs (transações serializadas no PostgreSQL com garantia de unicidade).
- **Fique sabendo na hora se o horário mudou:** se alguém reservar ou bloquear um horário enquanto você ainda está preenchendo o formulário, o modal avisa imediatamente via SSE e bloqueia o envio antes de você perder tempo.
- **Horários sempre corretos em qualquer fuso:** quem acessa a página pública vê os horários convertidos automaticamente para o próprio fuso (incluindo horário de verão e virada de dia), podendo trocar de timezone a qualquer momento.
- **Idioma adaptado a quem usa (`EN` e `PT-BR`):** detecção automática pelo navegador com seletor no topo (`i18next`), traduzindo interface, datas, calendário, e-mails e convites `.ics` no idioma escolhido.
- **Convite pronto no calendário:** confirmação e cancelamento chegam por e-mail para ambos os lados com arquivo `.ics` anexado. O envio faz parte da operação de reserva, evitando agendamentos confirmados sem notificação.
- **Remarque ou cancele sem criar conta:** cada agendamento gera um link próprio (`/booking/:token`) para o visitante reagendar ou cancelar em poucos cliques, com confirmação em modal.
- **Controle real da rotina:** o profissional ativa ou pausa dias da semana, cria múltiplos intervalos, bloqueia datas específicas ou define horários especiais (`/app/overrides`) — incluindo bloqueio opcional de **feriados nacionais do Brasil** (fixos e móveis).
- **Gestão centralizada de agendamentos:** o painel (`/app`) separa agendamentos em _Upcoming_, _Past_ e _Cancelled_, permite copiar o link público com um clique e cancelar reservas pelo menu de ações.
- **Regras flexíveis por perfil:** em `/app/settings`, o profissional ajusta fuso horário, duração, intervalo entre agendamentos, antecedência mínima e janela máxima, além de poder restaurar padrões ou excluir a conta.
- **Acesso seguro e sem senhas no banco da app:** login via OIDC (Keycloak) com PKCE, já provisionando o perfil e uma disponibilidade inicial no primeiro acesso.
- **Interface consistente e acessível:** componentes próprios em `@agenda/ui` (Radix UI + Tailwind v4) documentados no Storybook e verificados com `axe` nos fluxos principais.
- **Erros padronizados e API autodocumentada:** todas as respostas de erro seguem RFC 9457 (`application/problem+json` com `type`, `title`, `status`, `detail` e `issues` para validação). A documentação interativa OpenAPI fica disponível em `/docs` (Scalar) com o schema JSON em `/openapi.json`.
- **Erros detectados cedo:** observabilidade com Sentry integrada no frontend e no backend (ativada automaticamente quando há DSN configurado).

---

## Visão geral da arquitetura

```mermaid
flowchart LR
  V[Visitante] --> WEB["apps/web<br/>React 19 + TanStack"]
  P[Profissional] --> WEB
  WEB -->|REST + SSE| API["apps/api<br/>NestJS + Prisma"]
  P -->|OIDC / PKCE| KC[Keycloak]
  API -->|valida tokens| KC
  API --> DB[(PostgreSQL)]
  API --> MAIL["SMTP / Mailpit"]
  WEB -.->|erros, traces| S[Sentry]
  API -.->|erros, traces| S
```

### Estrutura do monorepo

```text
apps/
  web/       Aplicação web (React 19, TanStack Router/Query/Form, Tailwind v4)
  api/       API REST e stream SSE (NestJS, Prisma, Nodemailer, ics)
  e2e/       Testes ponta a ponta e acessibilidade (Playwright + axe)
packages/
  ui/             Design system compartilhado (Radix UI + Tailwind v4) e Storybook
  contracts/      Validações compartilhadas (Zod), feriados BR e cálculo de horários
  observability/  Configuração compartilhada do Sentry
infra/       Docker Compose (dev e stack isolada de testes) e realm do Keycloak
scripts/     Automação da verificação completa e scanner de segredos
```

---

## Como rodar localmente

### Pré-requisitos

- Node.js 24 (`.nvmrc`)
- pnpm
- Docker (Postgres, Keycloak, Mailpit, `gitleaks` e testes E2E)

### Passo a passo

```bash
pnpm install                                      # instala dependências e ativa git hooks
cp apps/api/.env.example apps/api/.env            # variáveis locais da API
docker compose -f infra/docker-compose.yml up -d  # sobe Postgres, Keycloak e Mailpit
pnpm vp run dev                                   # sobe web (5173) e API (3001)
pnpm vp run storybook                             # sobe o Storybook (6006)
```

- **App web:** `http://localhost:5173`
- **Página pública demo:** `http://localhost:5173/demo` (criada no primeiro login)
- **Mailpit (e-mails enviados):** `http://localhost:8025`
- **Keycloak:** `http://localhost:8080`
- **Usuário de demonstração:** `demo` / `demo123`

---

## Qualidade e validação automatizada

| Comando                   | Docker? | O que garante                                                                                        |
| ------------------------- | :-----: | ---------------------------------------------------------------------------------------------------- |
| `pnpm vp check`           |   Não   | Formatação, lint e tipos consistentes em todo o monorepo                                             |
| `pnpm vp run verify`      |   Não   | Feedback rápido: builds, checagens estáticas e testes unitários/API sem precisar subir containers    |
| `pnpm vp run verify:full` |   Sim   | Confiança ponta a ponta: sobe stack isolada, roda migrations, testes Playwright, axe e limpa ao sair |
| `pnpm vp run smoke`       |   Não   | Verifica os fluxos críticos (`@smoke`) contra uma URL já publicada (`BASE_URL=...`)                  |

O CI no GitHub Actions executa os mesmos checks, além de varredura de segredos (`gitleaks`) e publicação automática do Storybook no GitHub Pages.

---

## Variáveis de ambiente e deploy

O Blueprint [render.yaml](render.yaml) sobe os 4 recursos no Render (`agenda-db` Postgres 17 compartilhado, `agenda-keycloak` no schema `keycloak`, `agenda-api` e `agenda-web` Static Site).

### `agenda-keycloak`

| Variável                      | Descrição                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------- |
| `DATABASE_URL`                | Preenchida automaticamente pelo `agenda-db` (convertida para JDBC no `entrypoint.sh`) |
| `KC_DB_SCHEMA`                | `keycloak` (criado automaticamente na inicialização)                                  |
| `KC_HOSTNAME`                 | URL pública do Keycloak (ex.: `https://agenda-keycloak.onrender.com`)                 |
| `KC_BOOTSTRAP_ADMIN_USERNAME` | Usuário admin inicial do console                                                      |
| `KC_BOOTSTRAP_ADMIN_PASSWORD` | Senha admin inicial (gerada automaticamente pelo Render)                              |

### `agenda-api`

| Variável                                              | Descrição                                                                                                                                    |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                        | String de conexão do PostgreSQL (preenchida automaticamente pelo `agenda-db`)                                                                |
| `WEB_ORIGIN`                                          | URL pública do frontend (ex.: `https://agenda-web-sczq.onrender.com`)                                                                        |
| `KEYCLOAK_ISSUER`                                     | URL do realm OIDC (ex.: `https://agenda-keycloak.onrender.com/realms/agenda`)                                                                |
| `KEYCLOAK_CLIENT_ID`                                  | `agenda-web`                                                                                                                                 |
| `BREVO_API_KEY`                                       | Chave API do Brevo (`xkeysib-...`) para envio HTTPS na porta `443` _(recomendado no Render Free, que bloqueia portas SMTP `25`/`465`/`587`)_ |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Usados quando `BREVO_API_KEY` não está definida (ex.: Mailpit local)                                                                         |
| `SMTP_FROM`                                           | Remetente verificado (ex.: `Agenda <noreply@seudominio.com>`)                                                                                |
| `SENTRY_DSN` / `APP_RELEASE`                          | _(Opcionais)_ Observabilidade no Sentry                                                                                                      |

### `agenda-web`

| Variável              | Descrição                                                                     |
| --------------------- | ----------------------------------------------------------------------------- |
| `VITE_API_URL`        | URL pública da API (ex.: `https://agenda-api-rua9.onrender.com`)              |
| `VITE_OIDC_AUTHORITY` | URL do realm OIDC (ex.: `https://agenda-keycloak.onrender.com/realms/agenda`) |
| `VITE_OIDC_CLIENT_ID` | `agenda-web`                                                                  |
| `VITE_SENTRY_DSN`     | _(Opcional)_ Observabilidade no Sentry                                        |

> Variáveis `VITE_*` entram no build: sempre dispare um novo build ao alterá-las. No primeiro deploy do Keycloak, confira se o client `agenda-web` contém a URL real do frontend em _Root URL_, _Redirect URIs_, _Post logout redirect URIs_ e _Web origins_.

### Deploy automático condicionado ao CI

O deploy no Render usa `autoDeploy: false` e é disparado pelo job `deploy` em `.github/workflows/ci.yml` apenas quando `verify` e `e2e` passam na branch `main`. Configure no GitHub (**Settings → Secrets and variables → Actions**):

- `RENDER_KEYCLOAK_DEPLOY_HOOK`
- `RENDER_API_DEPLOY_HOOK`
- `RENDER_WEB_DEPLOY_HOOK`

---

## Próximos passos

- [ ] Integração com Google Calendar (`free/busy`, somente leitura)
- [ ] Observabilidade ativa em produção (Sentry DSNs)

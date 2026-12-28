# Projeto 1 — Agendamento (estilo Cal.com) · Especificação

## Princípios
1. **Incremental sempre** — cada etapa é uma fatia vertical pequena (UI → API → DB) que termina com `vp run verify:full` verde, CI verde e deploy funcionando. Nada de "integrar no final".
2. **Observabilidade é setup, não feature** — Sentry (front e back) entra na etapa 0, antes da primeira funcionalidade.
3. **Validação sem intervenção** — um comando diz se o projeto está saudável; o CI executa exatamente os mesmos comandos.

## Decisões
| Tema | Decisão |
|---|---|
| Toolchain | **Vite+** (`vp`) — dev/build, `vp check` (Oxlint + Oxfmt + typecheck), `vp test` (Vitest), `vp run` (tarefas do monorepo com cache, substitui Turborepo/ESLint/Prettier) |
| CI/CD | **GitHub Actions** |
| Modelo de usuários | Multi-usuário: cada profissional tem conta e página pública (`/{username}`) |
| Autenticação | Keycloak (OIDC, Authorization Code + PKCE) self-hosted via Docker |
| Observabilidade | Sentry no web (erros, performance, replay) e na API (erros, tracing), com trace distribuído front → back |
| Deploy | Render: API (web service Docker) + Postgres + front (static site). Migração do front para S3 + CloudFront em etapa dedicada posterior |
| Storybook | Publicado no GitHub Pages via Actions |
| Sentry | Dois projetos (`agenda-web`, `agenda-api`), ambientes `development`/`production` |
| Estilo | Tailwind v4 + tokens em CSS variables + Radix primitives |
| Tipos de evento | Fora do MVP — uma configuração de duração por usuário |

## Convenções do repositório
| Tema | Decisão |
|---|---|
| Runtime | Node 24 LTS + pnpm (via `vp install`), versões fixadas em `.nvmrc` e `packageManager` |
| Ferramentas | vite-plus como devDependency (sem instalação global); gitleaks via imagem Docker oficial com versão fixa |
| Idioma | Código e commits em inglês; documentação/README em pt-BR |
| Commits | Conventional Commits concisos; cada commit pequeno e revisável isoladamente |
| Branches | Trunk-based: branch curta por etapa (`stage/0-foundation`), integrada na `main` via **rebase merge** |
| Hooks | Nativos do Vite+ (`vp hooks` + `.vite-hooks/`): pre-commit (`vp staged` + gitleaks), commit-msg (commitlint), pre-push (`vp run verify`) |
| Remoto | GitHub público, criado pelo autor |
| Licença | Unlicense |
| Execução | Cada etapa é executada por inteiro e revisada ao final |

## Escopo do MVP
1. **Disponibilidade semanal + exceções** — intervalos por dia da semana, fuso do profissional, folgas/horários especiais.
2. **Página pública de reserva** — calendário → slots no fuso do visitante → formulário.
3. **E-mail de confirmação com .ics** — com links de cancelar/remarcar.
4. **Cancelar/remarcar via link** — token assinado, sem login.
5. **Slots em tempo real (SSE)**.
6. **Integração Google Calendar** — free/busy, somente leitura.
7. **Dashboard de reservas**.

**Fora (v2):** múltiplos tipos de evento, equipes, pagamentos, escrita no Google Calendar, lembretes, i18n.

## Arquitetura
```mermaid
flowchart LR
  V[Visitante] --> CF["CloudFront + S3 (apps/web)"]
  P[Profissional] --> CF
  CF -->|REST + SSE| API[NestJS API]
  P -->|OIDC| KC[Keycloak]
  API -->|valida JWT| KC
  API --> DB[(PostgreSQL)]
  API --> GC[Google Calendar API]
  API --> MAIL["SMTP / Resend (Mailpit local)"]
  CF -.->|erros, traces| S[Sentry]
  API -.->|erros, traces| S
```

## Monorepo (pnpm workspaces + Vite+)
```
apps/
  web/              React + TS (Vite+)
  api/              NestJS (REST + SSE)
  e2e/              Playwright
packages/
  ui/               Design system + Storybook
  contracts/        Schemas Zod compartilhados
  observability/    Init do Sentry compartilhado (tags, release, ambiente)
infra/
  docker-compose.yml        postgres, keycloak, mailpit
  docker-compose.test.yml   stack efêmera para E2E
  keycloak/realm.json       realm + usuário de demonstração
scripts/
  verify-full.sh            sobe a stack → espera healthchecks → E2E → derruba
.github/workflows/
  ci.yml   deploy.yml
vite.config.ts              config raiz (lint, fmt, test, tasks)
```

## Stack
**Front:** React 19, TS strict, TanStack Router + Query, React Hook Form + Zod, `react-oidc-context`, date-fns-tz, Tailwind + Radix UI (em `@ui`), `@sentry/react`.

**Back:** NestJS, Prisma + PostgreSQL, `passport-jwt` + JWKS do Keycloak, SSE (`@Sse`), `googleapis`, `ics`, Nodemailer/Resend, Pino, `@nestjs/swagger`, `@sentry/nestjs`, `@nestjs/terminus` (healthcheck).

**Qualidade:** Vite+ (`vp check`, `vp test`), Supertest, Playwright + axe, Storybook, gitleaks, SonarCloud, git hooks com `vp check --fix` nos arquivos staged.

## Observabilidade (etapa 0)
- **Web:** `Sentry.init` com `browserTracingIntegration` (ligado ao TanStack Router), `replayIntegration` (somente em erros), Error Boundary global com tela de fallback.
- **API:** `@sentry/nestjs` com filtro global de exceções e tracing de HTTP + Prisma.
- **Trace distribuído:** `tracePropagationTargets` apontando para a API, para ver o caminho completo front → back numa reserva.
- **Release:** `release = git SHA`; o CI faz upload de sourcemaps (`@sentry/vite-plugin`) e marca o deploy.
- **Contexto:** `userId` (nunca e-mail) e tag `username` da página pública.
- **Logs:** Pino em JSON com `requestId`/`traceId`.
- **Validação:** rota de teste `/debug/sentry` (apenas fora de produção) + teste de integração garantindo que o filtro de exceção chama o Sentry (mockado).
- Sem DSN configurado (ex.: em CI e testes), o Sentry fica desabilitado sem quebrar nada.

## Processo de validação automatizada
| Comando | O que faz | Precisa de Docker? | Quando |
|---|---|---|---|
| `vp check` | Formatação + lint + typecheck | Não | Pre-commit (arquivos staged) |
| `vp run verify` | `vp check` → `vp test` (unit + integração com dependências em memória/mock: repositórios fake, JWKS local, Supertest) → build de todos os pacotes | **Não** | Pre-push e CI |
| `vp run verify:full` | `verify` + `scripts/verify-full.sh`: sobe `docker-compose.test.yml`, aguarda healthchecks (API `/health`, Keycloak, Postgres), roda migrations + seed, executa testes de integração com Postgres real (`vp run test:db`) e Playwright (fluxos + axe), derruba tudo, mesmo se falhar | Sim | Antes de fechar cada etapa e no CI |
| _(evolução)_ | Na etapa 0a, `verify:full` sobe API e web como processos locais (Playwright `webServer`); Docker entra no `verify:full` quando houver Postgres | — | — |
| `vp run smoke -- --url=<ambiente>` | Playwright reduzido contra um ambiente já deployado | Não | Após o deploy (CI) |

Regras:
- Idempotente e não interativo: nenhum prompt, portas e dados isolados, `trap` garantindo o teardown.
- Saída clara: código de saída ≠ 0 em qualquer falha, relatório HTML do Playwright e traces salvos em `artifacts/`.
- O cache do `vp run` pula pacotes que não mudaram.
- **O CI roda os mesmos comandos que rodam localmente**, sem lógica escondida no YAML.

### GitHub Actions
- **`ci.yml`** (PR e push): job `verify` (setup Vite+, cache pnpm, gitleaks, `vp run verify`, cobertura → SonarCloud) → job `e2e` (`vp run verify:full`, publica o relatório do Playwright como artifact).
- **`deploy.yml`** (push na `main` após CI verde): build web → S3 + invalidação CloudFront; imagem da API → registry → deploy; release no Sentry com sourcemaps; `vp run smoke` contra produção.
- Branch protection: merge só com `verify` + `e2e` verdes.

## Modelo de dados (Prisma, resumo)
```
User             id, keycloakId, username (único), name, email, timezone,
                 slotDurationMin, bufferMin, minNoticeHours, maxDaysAhead
AvailabilityRule id, userId, weekday(0-6), startTime, endTime
DateOverride     id, userId, date, isBlocked, startTime?, endTime?
Booking          id, userId, startUtc, endUtc, guestName, guestEmail, notes,
                 status (CONFIRMED|CANCELLED), manageToken, createdAt
                 UNIQUE (userId, startUtc) WHERE status = CONFIRMED
GoogleConnection userId, refreshToken (criptografado), calendarIds[]
```

## API (REST)
| Método | Rota | Auth | Descrição |
|---|---|---|---|
| GET | `/health` | — | Healthcheck (DB, Keycloak) |
| GET · PATCH | `/me` | JWT | Perfil e configurações |
| GET · PUT | `/me/availability` | JWT | Regras semanais |
| CRUD | `/me/overrides` | JWT | Exceções |
| GET | `/me/bookings?scope=upcoming\|past` | JWT | Dashboard |
| POST | `/me/bookings/:id/cancel` | JWT | Cancelar |
| GET | `/me/google/connect` · `/callback` | JWT | OAuth Google |
| GET | `/public/:username` | — | Perfil público |
| GET | `/public/:username/slots?from&to` | — | Slots livres (UTC) |
| GET | `/public/:username/slots/stream` | — | SSE |
| POST | `/public/:username/bookings` | — | Criar reserva (409 em conflito) |
| GET · POST | `/bookings/manage/:token` | token | Cancelar/remarcar |

## Algoritmo de slots (TDD, função pura em `packages/contracts` ou `api/domain`)
1. Para cada dia, no fuso do profissional: aplicar `DateOverride` ou `AvailabilityRule`.
2. Fatiar em slots de `slotDurationMin`.
3. Remover: passado + `minNoticeHours`, além de `maxDaysAhead`, bookings (± buffer), eventos ocupados do Google.
4. Retornar em UTC.
> Testes obrigatórios: horário de verão, visitante em outro dia, intervalos sobrepostos.

## Roadmap incremental
Cada etapa termina com: `vp run verify:full` verde → PR → CI verde → deploy → `smoke` verde.

| # | Etapa | Entregável visível | Validação adicionada |
|---|---|---|---|
| 0a | **Fundação local** | Monorepo Vite+; web (TanStack Router + Query + Tailwind) com home; API NestJS `/health`; `@ui` com tokens + Button no Storybook; Sentry integrado (desligado sem DSN) | `verify`, `verify:full` (E2E abre a home e checa `/health`), hooks, gitleaks, CI no GitHub Actions |
| 0b | **Deploy + contas** | Render (API, Postgres, static site), Sentry recebendo erro do front e do back com trace ligado, Storybook no GitHub Pages | `deploy.yml`, `smoke` |
| 1 | **Auth** | Login/logout via Keycloak; `/me` provisiona o usuário | Guard JWT (Supertest), E2E de login, usuário no contexto do Sentry |
| 2 | **Expandir design system** | Input, Toast, Dialog, Calendar no `@ui` | Testes RTL, axe no Storybook |
| 3 | **Disponibilidade semanal** | Tela para editar regras | Unit + integração + E2E |
| 4 | **Página pública (somente leitura)** | `/:username` mostra slots no fuso do visitante | Algoritmo em TDD (casos de fuso), E2E |
| 5 | **Reserva** | Reservar um slot com tratamento de conflito | Teste de concorrência (2 requisições em paralelo → 1 recebe 409) |
| 6 | **E-mail + .ics** | Confirmação no Mailpit | E2E lê o Mailpit via API |
| 7 | **Gerenciar via link** | Cancelar/remarcar | E2E completo do link |
| 8 | **Exceções/folgas** | Bloquear datas | Unit + E2E |
| 9 | **Dashboard** | Lista de reservas e cancelamento | E2E |
| 10 | **SSE** | Slot some em tempo real | E2E com dois contextos de navegador |
| 11 | **Google Calendar** | Conflitos do Google removidos | Cliente Google mockado nos testes |
| 12 | **Polimento** | README, GIF, ADRs, painel de Web Vitals no Sentry | Cobertura ≥ 80% no domínio |

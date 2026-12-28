# Agenda

Sistema de agendamento no estilo Cal.com: cada profissional define sua disponibilidade semanal, exceções e feriados, e compartilha uma página pública (`/{username}`) para visitantes reservarem horários no próprio fuso horário com atualização em tempo real.

- **Storybook (Design System):** https://fabiohbfreitas.github.io/agenda/
- **Especificação técnica:** [docs/SPEC.md](docs/SPEC.md)
- **Licença:** [Unlicense](LICENSE)

---

## Capturas de tela

|          Página pública de reserva (`/:username`)          |             Modal de confirmação de reserva             |
| :--------------------------------------------------------: | :-----------------------------------------------------: |
| ![Página pública de reserva](docs/images/booking-page.png) | ![Modal de confirmação](docs/images/booking-dialog.png) |

---

## Funcionalidades

- **Autenticação OIDC (Keycloak)** com Authorization Code + PKCE e provisionamento automático do usuário no primeiro login (já com disponibilidade padrão seg–sex `09:00–17:00`).
- **Disponibilidade semanal (`/app/availability`)** com toggle por dia, múltiplos intervalos, validação contra sobreposição e `startTime >= endTime`.
- **Exceções e feriados nacionais (`/app/overrides`)**: bloqueio de dia inteiro, horários especiais por data e toggle de **feriados nacionais do Brasil** (fixos e móveis: Carnaval, Sexta-feira Santa, Corpus Christi, Consciência Negra, etc.).
- **Página pública (`/:username`)**: calendário acessível (`react-day-picker`), detecção/troca de fuso horário do visitante e reserva em modal (`Dialog`) com TanStack Form + Zod.
- **Proteção contra double-booking**: transação com lock pessimista (`SELECT ... FOR UPDATE`) + índice único parcial no Postgres (`409 Conflict` em corrida).
- **Atualizações em tempo real (SSE)**: eventos `slot.taken`, `slot.released` e `availability.changed` removem slots da lista e **avisam imediatamente dentro do modal aberto**, desabilitando os inputs caso o horário seja reservado ou bloqueado.
- **E-mail com convite `.ics` (RFC 5545)**: confirmação e cancelamento enviados para visitante e profissional dentro da transação (se o SMTP falhar, a reserva sofre rollback).
- **Gerenciamento via link (`/booking/:token`)**: remarcar e cancelar sem login, com modal de confirmação.
- **Dashboard (`/app`)**: abas _Upcoming / Past / Cancelled_, botão de copiar link público e cancelamento como profissional.
- **Configurações (`/app/settings`)**: edição de perfil/regras de agendamento (`timezone`, duração, buffer, antecedência mínima, janela máxima), reset para padrões e exclusão de conta.
- **Observabilidade (Sentry)** integrada no front e no back (desabilitada automaticamente sem DSN).

---

## Arquitetura

```mermaid
flowchart LR
  V[Visitante] --> WEB["apps/web<br/>React 19 + TanStack"]
  P[Profissional] --> WEB
  WEB -->|REST + SSE| API["apps/api<br/>NestJS + Prisma"]
  P -->|OIDC / PKCE| KC[Keycloak]
  API -->|valida JWKS| KC
  API --> DB[(PostgreSQL)]
  API --> MAIL["SMTP / Mailpit"]
  WEB -.->|erros, traces| S[Sentry]
  API -.->|erros, traces| S
```

### Estrutura do monorepo

```text
apps/
  web/              React 19, TanStack Router/Query/Form, Tailwind v4, Sentry
  api/              NestJS, Prisma 6, jose (JWKS), Nodemailer, ics, SSE (@Sse), Sentry
  e2e/              Playwright + @axe-core/playwright
packages/
  ui/               Design system (Radix UI + Tailwind v4 + lucide-react) + Storybook
  contracts/        Schemas Zod compartilhados, feriados BR e algoritmo puro de slots
  observability/    Configuração compartilhada do Sentry
infra/
  docker-compose.yml        Postgres 17, Keycloak 26, Mailpit (dev)
  docker-compose.test.yml   Stack efêmera isolada (tmpfs) para verify:full
  keycloak/realm.json       Realm importado automaticamente com usuário demo
scripts/
  verify-full.sh            Orquestra stack de teste → migrations → build → E2E → teardown
  gitleaks.sh               Scanner de segredos via imagem Docker oficial
.github/workflows/
  ci.yml                    gitleaks, vp run verify, vp run verify:full
  storybook.yml             Deploy do Storybook no GitHub Pages
```

---

## Decisões arquiteturais

1. **Vite+ (`vp`) como toolchain única:** unifica dev/build, formatação (Oxfmt), lint + typecheck (Oxlint/tsrs), testes (Vitest 5) e orquestração de tarefas com cache (Vite Task). Também substitui Husky/lint-staged pelos hooks nativos em `.vite-hooks/`.
2. **Keycloak (OIDC + PKCE) + `jose`:** autenticação padrão de mercado (sem senhas no banco da aplicação). No backend, `jose` valida assinatura e `issuer` via JWKS em vez de acoplar a `passport-jwt`, facilitando testes sem Docker com um par RSA/JWKS gerado em memória.
3. **Algoritmo de slots puro em `@agenda/contracts`:** utiliza `date-fns` + `date-fns-tz` para fatiar intervalos no fuso do profissional (respeitando DST) e agrupar no fuso do visitante (incluindo virada de dia). Um `DateOverride` explícito sempre tem precedência sobre o bloqueio de feriado nacional.
4. **Concorrência com `SELECT ... FOR UPDATE` + índice único parcial:** a reserva e a remarcação travam a linha do profissional dentro da transação Prisma para serializar tentativas simultâneas; o índice único parcial `(user_id, start_utc) WHERE status = 'CONFIRMED'` atua como defesa em profundidade.
5. **E-mail transacional com `.ics`:** o envio via Nodemailer ocorre antes do commit da transação — se o SMTP estiver indisponível, não ficam reservas órfãs.
6. **SSE em tempo real (`SlotEventsService`):** `Subject` em memória do RxJS filtrado por `username`. Ideal para instância única e suficiente para invalidar o cache do TanStack Query e avisar usuários com o modal aberto sobre `slot.taken`, `slot.released` e `availability.changed`.
7. **Design system `@agenda/ui` com `@source "./";`:** garante que o Tailwind v4 gere exatamente as mesmas classes tanto no Storybook quanto nos apps consumidores do monorepo.
8. **Isolamento do `verify` vs `verify:full`:** o `verify` não depende de Docker (repositórios in-memory + JWKS local), permitindo feedback rápido no `pre-push`. O `verify:full` sobe uma stack isolada em portas próprias (`3002`, `5174`, `5433`, `8081`, `1026`, `8026`) para rodar em paralelo com o `pnpm vp run dev`.

---

## Como rodar localmente

### Pré-requisitos

- Node.js 24 (`.nvmrc`)
- pnpm (versão fixada em `packageManager`)
- Docker (Postgres, Keycloak, Mailpit, `gitleaks` e `verify:full`)

### Passo a passo

```bash
pnpm install                                      # instala dependências e ativa git hooks
cp apps/api/.env.example apps/api/.env            # variáveis locais da API
docker compose -f infra/docker-compose.yml up -d  # sobe Postgres, Keycloak e Mailpit
pnpm vp run dev                                   # compila, aplica migrations e sobe web (5173) + API (3001)
pnpm vp run storybook                             # sobe o Storybook (6006)
```

- **App web:** `http://localhost:5173`
- **Página pública demo:** `http://localhost:5173/demo` (criada no primeiro login)
- **Mailpit (e-mails enviados):** `http://localhost:8025`
- **Keycloak:** `http://localhost:8080`
- **Usuário de demonstração:** `demo` / `demo123`

---

## Validação automatizada e testes

| Comando                   | Docker? | O que executa                                                                                                                                            |
| ------------------------- | :-----: | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm vp check`           |   Não   | Formatação (Oxfmt), lint (Oxlint) e checagem de tipos (tsrs)                                                                                             |
| `pnpm vp run verify`      |   Não   | Builds de todos os pacotes + `vp check` + testes unitários e Supertest (JWKS RSA em memória)                                                             |
| `pnpm vp run verify:full` |   Sim   | `verify` + stack efêmera (Postgres, Keycloak, Mailpit) + migrations + build web + Playwright E2E (incl. `axe` e concorrência real) + teardown automático |
| `pnpm vp run smoke`       |   Não   | Subset `@smoke` do Playwright contra uma URL já publicada (`BASE_URL=...`)                                                                               |

### Resumo da suíte atual

- **`@agenda/contracts`:** validação Zod de disponibilidade/reservas/overrides, feriados nacionais (Páscoa + móveis) e algoritmo de slots (DST, virada de dia, buffer, overrides/feriados).
- **`@agenda/observability`:** normalização e desabilitação segura do Sentry sem DSN.
- **`@agenda/ui`:** testes RTL de interação + stories com `@storybook/addon-a11y` configurado como erro.
- **`@agenda/api` (Supertest):** `/health`, `/me` (auto-provisionamento, reset e exclusão), `/me/availability`, `/me/overrides`, `/me/bookings`, `/public/:username` + `/slots`, `/public/:username/bookings` (corrida simultânea `[201, 409]`), `/bookings/manage/:token`, gerador `.ics` (RFC 5545) e `SlotEventsService`.
- **`@agenda/web` (RTL):** renderização inicial e estados de disponibilidade da API.
- **`@agenda/e2e` (Playwright — 11 testes):**
  - `home.spec.ts` (`@smoke` + `axe`)
  - `auth.spec.ts` (login OIDC real no Keycloak)
  - `availability.spec.ts` (edição e persistência no Postgres)
  - `overrides.spec.ts` (bloqueio de data + feriados nacionais)
  - `settings.spec.ts` (alteração e persistência de duração)
  - `public-slots.spec.ts` (página pública + troca de fuso)
  - `booking.spec.ts` (`axe` na página e no modal + screenshots + e-mail `invite.ics` no Mailpit + corrida real `[201, 409]` no Postgres)
  - `manage-booking.spec.ts` (remarcar + cancelar via modal + e-mail `Cancelled:` no Mailpit)
  - `dashboard.spec.ts` (listar, cancelar via modal e mover para _Cancelled_)
  - `sse.spec.ts` (dois contextos: aviso e desabilitação de inputs no modal aberto + remoção em tempo real)

---

## Roadmap restante

- [ ] Integração Google Calendar (`free/busy`, somente leitura)
- [ ] Deploy em produção (`render.yaml` Blueprint + DSNs reais do Sentry)

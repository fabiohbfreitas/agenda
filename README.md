# Agenda

Sistema de agendamento no estilo Cal.com: cada profissional define sua disponibilidade e compartilha uma página pública de reservas.

> Projeto de portfólio em desenvolvimento incremental. A especificação completa está em [docs/SPEC.md](docs/SPEC.md).

## Requisitos

- Node.js 24 (`.nvmrc`)
- pnpm (versão fixada em `packageManager`)
- Docker (para o gitleaks no pre-commit e para o `verify:full` nas próximas etapas)

## Primeiros passos

```bash
pnpm install                                  # instala dependências e ativa os git hooks
cp apps/api/.env.example apps/api/.env        # configura DATABASE_URL e Keycloak local
docker compose -f infra/docker-compose.yml up -d  # sobe Postgres e Keycloak
pnpm --filter @agenda/api exec prisma migrate deploy
pnpm vp run dev                               # sobe web (localhost:5173) e API (localhost:3001)
pnpm vp run storybook                         # sobe o Storybook (localhost:6006)
```

Usuário de demonstração no Keycloak local: `demo` / `demo123`.

## Validação

| Comando                   | O que faz                                                 |
| ------------------------- | --------------------------------------------------------- |
| `pnpm vp check`           | Formatação, lint e checagem de tipos                      |
| `pnpm vp run verify`      | `check` + testes + build de todos os pacotes (sem Docker) |
| `pnpm vp run verify:full` | `verify` + testes E2E com Playwright                      |

## Licença

[Unlicense](LICENSE) — domínio público.

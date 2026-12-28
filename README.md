# Agenda

Sistema de agendamento no estilo Cal.com: cada profissional define sua disponibilidade e compartilha uma página pública de reservas.

> Projeto de portfólio em desenvolvimento incremental. A especificação completa está em [docs/SPEC.md](docs/SPEC.md).

## Requisitos

- Node.js 24 (`.nvmrc`)
- pnpm (versão fixada em `packageManager`)
- Docker (para o gitleaks no pre-commit e para o `verify:full` nas próximas etapas)

## Primeiros passos

```bash
pnpm install        # instala dependências e ativa os git hooks
pnpm vp run dev     # sobe web e API em modo desenvolvimento
```

## Validação

| Comando                   | O que faz                                                 |
| ------------------------- | --------------------------------------------------------- |
| `pnpm vp check`           | Formatação, lint e checagem de tipos                      |
| `pnpm vp run verify`      | `check` + testes + build de todos os pacotes (sem Docker) |
| `pnpm vp run verify:full` | `verify` + testes E2E com Playwright                      |

## Licença

[Unlicense](LICENSE) — domínio público.

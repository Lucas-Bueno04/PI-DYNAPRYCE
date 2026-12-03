# DynaPrice

Precificação dinâmica orientada a esforço para serviços profissionais recorrentes. O piloto é um escritório contábil que cobra por contrato.

## A ideia

Escritórios costumam cobrar honorário fixo, por tabela ou por costume. O preço não acompanha o esforço real de atender cada cliente, e parte da carteira dá prejuízo enquanto outra parte paga a mais.

O DynaPrice mede o esforço de cada empresa, calcula um preço-alvo por **contrato** e propõe reajustes todo mês. **Uma pessoa sempre decide** antes de qualquer mudança de preço.

O preço-alvo vem da política:

```
P* = κ · max(π_r, τ · H_pad)
```

| Símbolo | Significado |
|---|---|
| `π_r` | piso do regime tributário (MEI, Simples Nacional, Lucro Presumido, Lucro Real) |
| `H_pad` | horas-padrão de esforço por departamento, estimadas pelas equações de tempo |
| `τ` | tarifa por hora |
| `κ` | multiplicador de complexidade, limitado por um teto |

Pontos principais:

- **Explicável:** cada preço mostra o piso, as horas por departamento, a tarifa, o κ e o nível de informação, e pode ser refeito a partir das entradas gravadas.
- **Recalibração mensal** com transição limitada (θ), gatilho de revisão (δ) e aprovação humana.
- **Cliente novo, sem histórico:** o preço é o piso do regime. Com histórico parcial, entra um peso de credibilidade.
- **Política versionada e imutável.** A estimação anual gera um rascunho, e a publicação exige aprovação.

O método segue o artigo *Precificação Dinâmica*, de Lucas Bueno.

## Funcionalidades

- Painel da carteira, ficha de cada cliente e risco de churn.
- Cadastro de cliente, negociação de reajustes e histórico de preços.
- Laboratório de estimação e simulação de políticas pela linha de comando.
- Importação por planilha e conectores somente leitura para o Domínio (ODBC), o Omie (API) e o índice de inflação do BCB.
- Vínculo entre empresas e contratos, com pendências visíveis.
- Recomendações de reajuste, decisão, exportação por arquivo e conciliação com o cobrado.
- Cotação de cliente novo.
- Autenticação própria com MFA, vários inquilinos isolados no banco e trilha de auditoria encadeada por hash.

## Autores

| Autor | Contribuição principal |
|---|---|
| Lucas Bueno ([@Lucas-Bueno04](https://github.com/Lucas-Bueno04)) | artigo, núcleo de preço, estimação e casos de uso |
| Murillo ([@MurilloGambi14](https://github.com/MurilloGambi14)) | persistência, fila de jobs e segurança |
| Pablo Henrique de Sousa Evangelista | API, interface web e implantação |

## Arquitetura

Cliente-servidor com mesma origem. O backend é um monólito modular em Clean Architecture, com uma imagem e três entradas (`api`, `worker` e `cli`). O PostgreSQL é o único estado.

```
SPA React ──HTTPS + JWT──> borda (nginx) ──/api/v1──> API (FastAPI) ──> PostgreSQL
                                                          │
                                          worker (fila no Postgres) ──> Domínio · Omie · planilha
                                          CLI (migrações, carga, laboratório)
```

O backend tem quatro anéis, e a dependência aponta sempre para dentro. O `import-linter` valida a regra nos testes.

| Anel | Pacote | Conteúdo |
|---|---|---|
| 1 | `dominio` | modelos, núcleo de preço e estimação, sem I/O |
| 2 | `aplicacao` | casos de uso e portas |
| 3 | `adaptadores` | API, CLI, worker, banco, conectores e segurança |
| 4 | `principal` | composição das dependências |

Decisões de projeto:

- A regra de preço existe só no backend. O frontend apresenta e não calcula.
- O contrato OpenAPI do backend gera os tipos do frontend, então uma mudança incompatível quebra o build do cliente.
- Isolamento entre inquilinos por *Row-Level Security* forçada no PostgreSQL.
- Fila de jobs no próprio banco (`SKIP LOCKED` e `LISTEN/NOTIFY`), sem broker externo.
- Autenticação com JWT ES256 de curta duração em memória, refresh opaco em cookie `HttpOnly` com rotação e detecção de reuso, senhas com Argon2id e TOTP para aprovar e administrar.

## Tecnologias

| Bloco | Tecnologias |
|---|---|
| Backend | Python 3.14, FastAPI, Pydantic, SQLAlchemy e Alembic (migrações), psycopg, Typer, structlog |
| Estimação | numpy, statsmodels (Huber e Ridge), openpyxl |
| Segurança | PyJWT (ES256), argon2-cffi, pyotp, cryptography |
| Frontend | React 19, TypeScript, Vite, Mantine, ECharts, TanStack Query, React Router, React Hook Form e Zod |
| Banco | PostgreSQL 18 |
| Infraestrutura | Docker Compose, nginx como borda, scripts de backup |
| Qualidade | pytest, hypothesis, testcontainers, ruff, mypy, import-linter, Vitest, Testing Library, ESLint |

## Estrutura do repositório

```
backend/    API, worker e CLI em Python (domínio, aplicação, adaptadores, principal)
frontend/   SPA em React e TypeScript
deploy/     compose, bootstrap de papéis do banco e backup
Makefile    atalhos de instalação, execução e qualidade
```

## Pré-requisitos

Linux ou macOS com `bash`. No Windows, use o WSL2.

| Ferramenta | Versão | Para quê |
|---|---|---|
| [git](https://git-scm.com/) | qualquer recente | clonar o repositório |
| [make](https://www.gnu.org/software/make/) | qualquer | atalhos do projeto |
| [uv](https://docs.astral.sh/uv/) | recente | instala o Python 3.14 e as dependências do backend |
| [Node.js](https://nodejs.org/) e npm | Node 24.15 ou superior | frontend |
| [Docker](https://docs.docker.com/get-docker/) com o plugin Compose | recente | PostgreSQL e imagens |
| openssl | qualquer | segredos e certificado de desenvolvimento |

O conector do Domínio por ODBC precisa do `unixodbc` instalado no sistema. Para rodar o projeto sem esse conector, ele não é necessário.

`make check-tools` confere se tudo está instalado.

## Como instalar e rodar

1. **Clone o repositório**

   ```bash
   git clone https://github.com/Lucas-Bueno04/PI-DYNAPRYCE.git
   cd PI-DYNAPRYCE
   ```

2. **Prepare o ambiente.** Confere as ferramentas, instala as dependências do backend e do frontend e gera segredos descartáveis de desenvolvimento em `deploy/compose/segredos/`, que o git ignora.

   ```bash
   make setup
   ```

3. **Crie o banco**, uma única vez. O contêiner do PostgreSQL fica ligado e volta sozinho quando a máquina reinicia (o Docker precisa iniciar com o sistema).

   ```bash
   make db
   ```

   Depois, **suba o sistema** sempre que for usar. Roda a API, o worker e o Vite, ligados a esse banco.

   ```bash
   make dev
   ```

   A interface fica em <http://localhost:5173>. `Ctrl+C` encerra a aplicação e o banco continua ligado. Para pará-lo, use `make db-stop`.

4. **Crie o primeiro administrador**, em outro terminal:

   ```bash
   make criar-admin INQUILINO="Meu Escritório" EMAIL=voce@exemplo.com SENHA='uma-senha-forte'
   ```

   O comando só funciona enquanto o banco não tem nenhum administrador. Depois, entre na interface com esse e-mail e senha. As ações de aprovar e administrar exigem MFA (TOTP).

### Testes e qualidade

```bash
make test        # todos os testes (os de integração usam Docker)
make lint        # ruff, import-linter e ESLint
make typecheck   # mypy e tsc
make check       # tudo o que o CI cobra
```

### Laboratório

O laboratório roda pela CLI, sem banco. Ele gera uma carteira sintética e produz o relatório de diagnóstico e o rascunho de política:

```bash
cd backend
uv run dynaprice lab --help
```

### Execução com imagens (parecida com produção)

```bash
make build        # constrói as imagens do backend e da web
make prod-check   # confere segredos, TLS e a configuração
make prod-up      # sobe banco, migra, API, worker e borda
```

A borda atende em <https://localhost:8443>. O navegador pede para aceitar o certificado autoassinado de desenvolvimento. Em produção, use segredos e certificado reais, como descrito em `deploy/compose/README.md`. O procedimento de backup está em `deploy/backup/README.md`.

Para ver todos os alvos: `make help`.

## Problemas comuns

- **`falta: <ferramenta>`:** instale o item indicado por `make check-tools`.
- **Porta ocupada:** grave as portas em `config.local.mk`, na raiz (por exemplo `DYNAPRICE_PG_PORTA = 5433`), e rode `make db`. `API_PORTA` e `WEB_PORTA` também podem ser trocadas ali.
- **Apagar o banco de desenvolvimento:** `make db-reset`. É destrutivo e pede confirmação.

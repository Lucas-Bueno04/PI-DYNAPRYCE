# `make` lista os comandos.

SHELL := /bin/bash
.DEFAULT_GOAL := help

# Configuração: troque na linha de comando ou em config.local.mk (ignorado pelo git)
-include config.local.mk
DYNAPRICE_VERSAO  ?= dev
DYNAPRICE_ORIGEM  ?= https://localhost:8443
DYNAPRICE_PG_PORTA ?= 5432
API_PORTA         ?= 8000
WEB_PORTA         ?= 5173
# "host" evita falha de DNS no build das imagens
BUILD_NETWORK     ?= host
# Arquivos compose extras: COMPOSE_EXTRA="-f meu.yaml"
COMPOSE_EXTRA     ?=

BACKEND  := backend
FRONTEND := frontend
COMPOSE_DIR := deploy/compose
SEGREDOS := $(COMPOSE_DIR)/segredos
SEGREDOS_DEV := $(SEGREDOS)/dev
COMPOSE := DYNAPRICE_VERSAO=$(DYNAPRICE_VERSAO) DYNAPRICE_ORIGEM=$(DYNAPRICE_ORIGEM) \
           DYNAPRICE_PG_PORTA=$(DYNAPRICE_PG_PORTA) docker compose -f $(COMPOSE_DIR)/compose.yaml
COMPOSE_DEV := $(COMPOSE) -f $(COMPOSE_DIR)/compose.dev.yaml $(COMPOSE_EXTRA)
COMPOSE_PROD := $(COMPOSE) $(COMPOSE_EXTRA)

# Variáveis da API e do worker no modo dev
ENV_DEV := DYNAPRICE_DB_URL_FILE=$(abspath $(SEGREDOS_DEV))/db_url_app \
  DYNAPRICE_CHAVES_MESTRAS_FILE=$(abspath $(SEGREDOS))/chaves_mestras \
  DYNAPRICE_CHAVE_ES256_FILE=$(abspath $(SEGREDOS))/chave_es256 \
  DYNAPRICE_CHAVE_PSEUDONIMO_FILE=$(abspath $(SEGREDOS))/chave_pseudonimo \
  DYNAPRICE_ORIGEM=http://localhost:$(WEB_PORTA)

.PHONY: help
help: ## Lista os alvos
	@awk 'BEGIN{FS=":.*## "} /^[a-zA-Z0-9_.-]+:.*## /{printf "  \033[36m%-18s\033[0m %s\n",$$1,$$2}' $(MAKEFILE_LIST)

# Setup e instalação
.PHONY: setup check-tools install install-backend install-frontend secrets
setup: check-tools install secrets ## Primeira vez: confere ferramentas, instala dependências, gera segredos de DEV
	@echo "Pronto. Rode 'make db' e depois 'make dev'."

check-tools: ## Confere uv, node, npm, docker e openssl
	@for t in uv node npm docker openssl; do \
	  command -v $$t >/dev/null || { echo "falta: $$t"; exit 1; }; done
	@node -e 'process.exit(parseInt(process.versions.node)>=24?0:1)' || { echo "Node >= 24.15 é exigido (package.json)"; exit 1; }
	@docker compose version >/dev/null || { echo "falta o plugin docker compose"; exit 1; }

install: install-backend install-frontend ## Instala dependências do backend (uv, travadas) e do frontend (npm ci)

install-backend: ## Dependências do backend
	cd $(BACKEND) && uv sync --locked

install-frontend: ## Dependências do frontend
	cd $(FRONTEND) && npm ci

secrets: ## Gera segredos DESCARTÁVEIS de dev e certificado autoassinado (nunca usar em produção)
	@./$(COMPOSE_DIR)/gerar-segredos-dev.sh
	@mkdir -p $(SEGREDOS_DEV)
	@sed 's/@pg:5432/@127.0.0.1:$(DYNAPRICE_PG_PORTA)/' $(SEGREDOS)/db_url_app > $(SEGREDOS_DEV)/db_url_app
	@sed 's/@pg:5432/@127.0.0.1:$(DYNAPRICE_PG_PORTA)/' $(SEGREDOS)/db_url_migrador > $(SEGREDOS_DEV)/db_url_migrador
	@echo "Segredos de dev em $(SEGREDOS)/ (ignorado pelo git)."

# Banco de desenvolvimento: um contêiner que religa junto com a máquina
.PHONY: db db-migrar db-stop db-reset
db: secrets ## Cria (ou recria) o contêiner do banco e aplica as migrações
	$(COMPOSE_DEV) up -d --wait pg
	@$(MAKE) --no-print-directory db-migrar

db-migrar: $(SEGREDOS_DEV)/db_url_app
	cd $(BACKEND) && DYNAPRICE_DB_URL_FILE=$(abspath $(SEGREDOS_DEV))/db_url_migrador uv run dynaprice banco migrar

db-stop: ## Para o banco (mantém os dados; volta com make db)
	$(COMPOSE_DEV) stop pg

db-reset: ## Apaga o contêiner e os dados do banco. DESTRUTIVO
	@read -p "Apagar TODOS os dados de dev? [s/N] " r && [ "$$r" = s ]
	$(COMPOSE_DEV) down -v

$(SEGREDOS_DEV)/db_url_app:
	@$(MAKE) --no-print-directory secrets

# Aplicação: API, worker e front na máquina, ligados ao banco já criado
.PHONY: dev dev-api dev-worker dev-web
dev: ## Sobe API, worker e front em http://localhost:5173 (Ctrl+C encerra)
	@$(COMPOSE_DEV) exec -T pg pg_isready -q || { echo "banco fora do ar: rode 'make db'"; exit 1; }
	@$(MAKE) --no-print-directory db-migrar
	@$(MAKE) -j3 --no-print-directory dev-api dev-web dev-worker

dev-api: ## Só a API, com recarga
	cd $(BACKEND) && $(ENV_DEV) uv run uvicorn --factory dynaprice.principal:criar_api \
	  --reload --host 127.0.0.1 --port $(API_PORTA)

dev-worker: ## Só o worker de jobs
	cd $(BACKEND) && $(ENV_DEV) uv run dynaprice worker

dev-web: ## Só o front
	cd $(FRONTEND) && npm run dev -- --port $(WEB_PORTA)

.PHONY: criar-admin
criar-admin: ## Primeiro admin (dev): make criar-admin INQUILINO="Escritório" EMAIL=a@b.c SENHA=...
	@test -n "$(INQUILINO)" -a -n "$(EMAIL)" -a -n "$(SENHA)" || { echo "informe INQUILINO, EMAIL e SENHA"; exit 1; }
	cd $(BACKEND) && $(ENV_DEV) DYNAPRICE_SENHA_ADMIN='$(SENHA)' \
	  uv run dynaprice criar-admin --inquilino "$(INQUILINO)" --email "$(EMAIL)"

# Testes e qualidade
.PHONY: test lint typecheck check test-backend test-frontend
test: test-backend test-frontend ## Todos os testes
test-backend: ## Testes do backend (precisa do Docker)
	cd $(BACKEND) && uv run pytest
test-frontend: ## Testes do frontend
	cd $(FRONTEND) && npm test
lint: ## ruff + import-linter + eslint
	cd $(BACKEND) && uv run ruff check . && uv run ruff format --check . && uv run lint-imports
	cd $(FRONTEND) && npm run lint
typecheck: ## mypy strict + tsc
	cd $(BACKEND) && uv run mypy
	cd $(FRONTEND) && npm run typecheck
check: lint typecheck test ## Tudo que o CI cobra

# Build e produção
.PHONY: build prod-check prod-up prod-down prod-ps prod-logs prod-migrar prod-admin
build: ## Constrói as imagens dynaprice-backend e dynaprice-web com DYNAPRICE_VERSAO
	docker build --network=$(BUILD_NETWORK) -t dynaprice-backend:$(DYNAPRICE_VERSAO) $(BACKEND)
	docker build --network=$(BUILD_NETWORK) -t dynaprice-web:$(DYNAPRICE_VERSAO) $(FRONTEND)

prod-check: ## Confere segredos, TLS e a configuração do compose
	@for f in pg_superusuario pg_migrador pg_app db_url_migrador db_url_app chaves_mestras chave_es256 chave_pseudonimo tls/tls.crt tls/tls.key; do \
	  test -s $(SEGREDOS)/$$f || { echo "falta segredo: $(SEGREDOS)/$$f"; exit 1; }; done
	@test "$(DYNAPRICE_VERSAO)" != dev || echo "aviso: DYNAPRICE_VERSAO=dev; defina a versão (ex.: DYNAPRICE_VERSAO=1.0.0)"
	@case "$(DYNAPRICE_ORIGEM)" in https://*) ;; *) echo "DYNAPRICE_ORIGEM deve ser https://"; exit 1;; esac
	$(COMPOSE_PROD) config -q

prod-up: prod-check build ## Backup antes de migrar (deploy/backup/README.md); sobe pg, migra, api, worker e borda
	$(COMPOSE_PROD) up -d --wait
	@echo "Saúde: curl -k $(DYNAPRICE_ORIGEM)/api/v1/saude"

prod-down: ## Para a stack (mantém o volume do banco)
	$(COMPOSE_PROD) down

prod-ps: ## Estado dos contêineres
	$(COMPOSE_PROD) ps

prod-logs: ## Logs: make prod-logs S=api
	$(COMPOSE_PROD) logs -f --tail=200 $(S)

prod-migrar: ## Aplica as migrações pendentes
	$(COMPOSE_PROD) run --rm migrar

prod-admin: ## Primeiro admin: make prod-admin INQUILINO="..." EMAIL=... (a senha é pedida e não vai ao histórico)
	@test -n "$(INQUILINO)" -a -n "$(EMAIL)" || { echo "informe INQUILINO e EMAIL"; exit 1; }
	@read -s -p "Senha do admin: " s; echo; \
	  $(COMPOSE_PROD) run --rm -e DYNAPRICE_SENHA_ADMIN="$$s" api cli criar-admin --inquilino "$(INQUILINO)" --email "$(EMAIL)"

# Limpeza
.PHONY: clean
clean: ## Remove caches e builds locais (não toca em dados nem segredos)
	rm -rf $(BACKEND)/{.pytest_cache,.mypy_cache,.ruff_cache,.hypothesis,.import_linter_cache,build} $(FRONTEND)/dist

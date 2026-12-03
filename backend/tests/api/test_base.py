import json
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from dynaprice.adaptadores.entrada.api.logs import limpar_evento


def test_404_em_problem_details(cliente: TestClient) -> None:
    resposta = cliente.get("/api/v1/nao-existe")
    assert resposta.status_code == 404
    assert resposta.headers["content-type"].startswith("application/problem+json")
    corpo = resposta.json()
    assert corpo["status"] == 404
    assert {"type", "title", "status"} <= set(corpo)


def test_erro_inesperado_nao_expoe_detalhe(cliente: TestClient) -> None:
    from dynaprice.adaptadores.entrada.api.erros import resposta_de_erro_inesperado

    corpo = json.loads(bytes(resposta_de_erro_inesperado().body))
    assert corpo["status"] == 500
    assert "detail" not in corpo


@pytest.mark.parametrize(
    "campos",
    [
        {"email": "fulano@exemplo.com"},
        {"senha": "s3cr3t-valor"},
        {"token": "abc.def.ghi"},
        {"refresh": "valor-opaco"},
        {"cpf": "123.456.789-09"},
        {"cnpj": "12.345.678/0001-95"},
        {"mensagem": "falha para fulano@exemplo.com"},
        {"mensagem": "documento 123.456.789-09"},
        {"mensagem": "documento 12.345.678/0001-95"},
        {"mensagem": "Authorization: Bearer abc.def.ghi"},
        {"aninhado": {"senha": "s3cr3t-valor"}},
        {"lista": ["fulano@exemplo.com"]},
    ],
)
def test_logs_nao_contem_campos_proibidos(campos: dict[str, object]) -> None:
    limpo = json.dumps(limpar_evento(None, "info", dict(campos)))
    for proibido in (
        "fulano@exemplo.com",
        "s3cr3t-valor",
        "abc.def.ghi",
        "valor-opaco",
        "123.456.789-09",
        "12.345.678/0001-95",
    ):
        assert proibido not in limpo


def test_log_comum_passa_inalterado() -> None:
    assert limpar_evento(None, "info", {"evento": "job", "tentativas": 2}) == {
        "evento": "job",
        "tentativas": 2,
    }


def test_resposta_de_auth_nao_fica_em_cache(cliente: TestClient) -> None:
    resposta = cliente.post("/api/v1/auth/entrar", json={"email": "a@b.c", "senha": "x"})
    assert resposta.headers["cache-control"] == "no-store"


def test_token_de_redefinicao_nao_fica_em_cache(cliente: TestClient) -> None:
    resposta = cliente.post(f"/api/v1/usuarios/{uuid4()}/redefinicao")
    assert resposta.headers["cache-control"] == "no-store"

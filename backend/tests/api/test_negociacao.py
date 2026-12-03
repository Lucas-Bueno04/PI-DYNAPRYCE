from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from dynaprice.dominio.modelos.autenticacao import Papel, Principal
from tests.aplicacao.preco_apoio import CenarioDePreco

NOVO = {
    "contrato_id": "N1",
    "empresa_id": "EMP-N1",
    "regime": "SN",
    "preco": "350.00",
    "mes_reajuste": 3,
    "desde": "2027-01",
}


def _cabecalho(cliente: TestClient, tenant: UUID, papel: Papel) -> dict[str, str]:
    principal = Principal(uuid4(), tenant, frozenset({papel}), mfa_verificado=True)
    emissor = cliente.app.state.servicos.auth.emissor  # type: ignore[attr-defined]
    return {"Authorization": f"Bearer {emissor.emitir(principal)}"}


def test_cadastra_negocia_e_mostra_o_historico(cliente: TestClient, preco: CenarioDePreco) -> None:
    analista = _cabecalho(cliente, preco.tenant, Papel.ANALISAR)
    aprovador = _cabecalho(cliente, preco.tenant, Papel.APROVAR)
    assert cliente.post("/api/v1/contratos", json=NOVO, headers=analista).status_code == 204
    assert cliente.post("/api/v1/contratos", json=NOVO, headers=analista).status_code == 409

    tentativa = {"preco_proposto": "420.00", "observacao": "achou caro"}
    url = "/api/v1/contratos/N1"
    assert cliente.post(f"{url}/tentativas", json=tentativa, headers=analista).status_code == 204
    novo_preco = {"preco": "385.00", "motivo": "meio-termo"}
    assert cliente.post(f"{url}/preco", json=novo_preco, headers=analista).status_code == 403
    assert cliente.post(f"{url}/preco", json=novo_preco, headers=aprovador).status_code == 204

    ficha = cliente.get(
        "/api/v1/clientes/N1", params={"competencia": "2027-01"}, headers=analista
    ).json()
    assert ficha["cliente"]["preco_vigente"] == "385.00"
    historico = [(m["tipo"], m["preco_novo"], m["variacao_pct"]) for m in ficha["movimentacoes"]]
    assert sorted(historico) == [
        ("alteracao", "385.00", "10.0"),
        ("cadastro", "350.00", None),
        ("tentativa", "420.00", "20.0"),
    ]
    painel = cliente.get("/api/v1/paineis/negociacao", headers=analista).json()
    assert len(painel["movimentacoes"]) == 3


def test_codigo_que_parece_documento_ou_nome_e_recusado(
    cliente: TestClient, preco: CenarioDePreco
) -> None:
    analista = _cabecalho(cliente, preco.tenant, Papel.ANALISAR)
    for empresa in ("12345678000195", "Padaria do João"):
        corpo = {**NOVO, "empresa_id": empresa}
        assert cliente.post("/api/v1/contratos", json=corpo, headers=analista).status_code == 422

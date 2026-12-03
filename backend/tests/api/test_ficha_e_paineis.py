from uuid import UUID, uuid4

from fastapi.testclient import TestClient

from dynaprice.aplicacao.casos_de_uso.recalibrar import Recalibrar
from dynaprice.dominio.modelos.autenticacao import Papel, Principal
from tests.aplicacao.preco_apoio import REFERENCIA, CenarioDePreco

COMPETENCIA = {"competencia": "2027-01"}


def _cabecalho(cliente: TestClient, tenant: UUID) -> dict[str, str]:
    principal = Principal(uuid4(), tenant, frozenset({Papel.ANALISAR}), False)
    emissor = cliente.app.state.servicos.auth.emissor  # type: ignore[attr-defined]
    return {"Authorization": f"Bearer {emissor.emitir(principal)}"}


def _carteira(preco: CenarioDePreco) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("C1", vigente="437")
    preco.contrato_tabela_7("C2", vigente="900")
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)


def test_ficha_do_cliente(cliente: TestClient, preco: CenarioDePreco) -> None:
    _carteira(preco)
    resposta = cliente.get(
        "/api/v1/clientes/C1", params=COMPETENCIA, headers=_cabecalho(cliente, preco.tenant)
    )
    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["cliente"]["contrato_id"] == "C1"
    assert corpo["empresas"] == [
        {"id": "E-C1", "regime": "LP", "principal": True, "desde": "2020-01"}
    ]
    assert corpo["horas_por_departamento"]["fiscal"] == "2.785"
    assert corpo["meses"] == 12
    assert corpo["historico"][-1] == {
        "competencia": "2027-01",
        "preco_alvo": "614.27",
        "cobrado": None,
    }
    assert [r["estado"] for r in corpo["recomendacoes"]] == ["pendente"]


def test_ficha_de_contrato_inexistente_e_404(cliente: TestClient, preco: CenarioDePreco) -> None:
    resposta = cliente.get(
        "/api/v1/clientes/NADA", params=COMPETENCIA, headers=_cabecalho(cliente, preco.tenant)
    )
    assert resposta.status_code == 404


def test_painel_de_churn(cliente: TestClient, preco: CenarioDePreco) -> None:
    _carteira(preco)
    resposta = cliente.get(
        "/api/v1/paineis/churn", params=COMPETENCIA, headers=_cabecalho(cliente, preco.tenant)
    )
    assert resposta.status_code == 200
    corpo = resposta.json()
    assert corpo["contratos"] == [
        {
            "contrato_id": "C2",
            "regime": "LP",
            "preco_vigente": "900.00",
            "preco_alvo": "614.27",
            "excesso_pct": "46.5",
            "excesso_anual": "3428.76",
            "anos_ate_o_alvo": None,
        }
    ]
    assert (corpo["receita_em_risco"], corpo["participacao_pct"]) == ("900.00", "67.3")
    assert corpo["cobranca_interrompida"] == []

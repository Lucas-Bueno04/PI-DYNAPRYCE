from decimal import Decimal
from uuid import UUID

import pytest

from dynaprice.aplicacao.casos_de_uso.decidir import Aprovar, DecidirRecomendacao, Rejeitar
from dynaprice.aplicacao.casos_de_uso.negociacao import ConsultarPainelDeNegociacao, ganho_mensal
from dynaprice.aplicacao.casos_de_uso.recalibrar import Recalibrar
from dynaprice.aplicacao.erros import AcessoNegado
from dynaprice.dominio.modelos.autenticacao import Principal
from tests.aplicacao.preco_apoio import REFERENCIA, CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco


@pytest.fixture
def painel(preco: CenarioDePreco) -> ConsultarPainelDeNegociacao:
    return ConsultarPainelDeNegociacao(preco.fabrica)


def _recomendacoes(preco: CenarioDePreco, *contratos: str) -> dict[str, UUID]:
    preco.publicar_politica()
    for contrato in contratos:
        preco.contrato_tabela_7(contrato)
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)
    linhas = preco.consulta(
        "SELECT contrato_id, id FROM core.recomendacao WHERE tenant_id=%s", preco.tenant
    )
    return dict(linhas)


def test_etapas_taxa_de_aceite_e_motivos(
    preco: CenarioDePreco, painel: ConsultarPainelDeNegociacao
) -> None:
    ids = _recomendacoes(preco, "C1", "C2", "C3")
    decidir = DecidirRecomendacao(preco.fabrica, preco.relogio)
    decidir.executar(preco.aprovador, ids["C1"], 1, Aprovar())
    decidir.executar(preco.aprovador, ids["C2"], 1, Rejeitar("cliente pediu prazo"))

    resultado = painel.executar(preco.aprovador)

    etapas = {e.estado: e for e in resultado.etapas}
    assert (etapas["pendente"].contratos, etapas["aprovada"].contratos) == (1, 1)
    assert etapas["rejeitada"].contratos == 1
    assert etapas["pendente"].ganho_mensal > 0
    assert resultado.taxa_de_aceite == Decimal("0.5")
    assert [(m.motivo, m.vezes) for m in resultado.motivos_de_recusa] == [
        ("cliente pediu prazo", 1)
    ]


def test_fila_e_calendario_so_com_o_que_esta_em_aberto(
    preco: CenarioDePreco, painel: ConsultarPainelDeNegociacao
) -> None:
    ids = _recomendacoes(preco, "C1", "C2")
    DecidirRecomendacao(preco.fabrica, preco.relogio).executar(
        preco.aprovador, ids["C2"], 1, Rejeitar("fora do momento")
    )

    resultado = painel.executar(preco.aprovador)

    (item,) = resultado.fila
    assert item.contrato_id == "C1"
    (mes,) = resultado.calendario
    assert (mes.efeito, mes.contratos) == (str(item.efeito), 1)
    assert mes.ganho_mensal == ganho_mensal(item)


def test_sem_decisao_nao_ha_taxa_de_aceite(
    preco: CenarioDePreco, painel: ConsultarPainelDeNegociacao
) -> None:
    resultado = painel.executar(preco.aprovador)
    assert resultado.taxa_de_aceite is None
    assert resultado.fila == ()
    assert all(e.contratos == 0 for e in resultado.etapas)


def test_sem_papel_nao_ve_o_painel(
    preco: CenarioDePreco, painel: ConsultarPainelDeNegociacao
) -> None:
    sem_papel = Principal(preco.aprovador.usuario_id, preco.tenant, frozenset(), False)
    with pytest.raises(AcessoNegado):
        painel.executar(sem_papel)

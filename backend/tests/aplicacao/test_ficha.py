from decimal import Decimal

import pytest

from dynaprice.aplicacao.casos_de_uso.ficha import ConsultarFicha
from dynaprice.aplicacao.casos_de_uso.recalibrar import Recalibrar
from dynaprice.dominio.modelos import Competencia, Dinheiro, Empresa, Honorario, Regime, Vinculo
from tests.aplicacao.preco_apoio import REFERENCIA, CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco


@pytest.fixture
def ficha(preco: CenarioDePreco) -> ConsultarFicha:
    return ConsultarFicha(preco.fabrica)


def test_mostra_empresas_esforco_historico_e_recomendacoes(
    preco: CenarioDePreco, ficha: ConsultarFicha
) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("C1")
    with preco.fabrica.para_tenant(preco.tenant) as uow:
        uow.empresas.salvar(Empresa("FILIAL", Regime.SN))
        uow.vinculos.salvar(Vinculo("FILIAL", "C1", REFERENCIA.proxima()))
        uow.fatos.gravar_honorario(Honorario("C1", REFERENCIA, Dinheiro.de("437")))
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)

    resultado = ficha.executar(preco.aprovador, "C1", REFERENCIA)

    assert resultado.cliente.contrato_id == "C1"
    assert [(e.id, e.regime, e.principal) for e in resultado.empresas] == [("E-C1", "LP", True)]
    assert resultado.horas_por_departamento["fiscal"] == Decimal("2.785")
    assert resultado.meses == 12
    assert len(resultado.historico) == 12
    atual = resultado.historico[-1]
    assert atual.competencia == "2027-01"
    assert atual.preco_alvo == Decimal("614.27")
    assert atual.cobrado == Decimal("437.00")
    assert resultado.historico[0].preco_alvo is None
    (recomendacao,) = resultado.recomendacoes
    assert recomendacao.preco_vigente == Dinheiro.de("437")


def test_contrato_sem_recalculo_tem_ficha_sem_esforco(
    preco: CenarioDePreco, ficha: ConsultarFicha
) -> None:
    preco.contrato_tabela_7("C1")
    resultado = ficha.executar(preco.aprovador, "C1", Competencia(2027, 1))
    assert resultado.horas_por_departamento == {}
    assert resultado.meses is None
    assert resultado.recomendacoes == ()

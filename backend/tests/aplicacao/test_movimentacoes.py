from decimal import Decimal
from uuid import uuid4

import pytest

from dynaprice.aplicacao.casos_de_uso.decidir import Aprovar, DecidirRecomendacao, Rejeitar
from dynaprice.aplicacao.casos_de_uso.movimentacoes import (
    AlterarPreco,
    CadastrarContrato,
    NovoContrato,
    RegistrarTentativa,
)
from dynaprice.aplicacao.casos_de_uso.recalibrar import Recalibrar
from dynaprice.aplicacao.erros import AcessoNegado, Conflito, NaoEncontrado
from dynaprice.dominio.modelos import Competencia, Dinheiro, Regime
from dynaprice.dominio.modelos.autenticacao import Papel, Principal
from dynaprice.dominio.modelos.movimentacao import MovimentacaoDePreco
from tests.aplicacao.preco_apoio import REFERENCIA, CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco


def _analista(preco: CenarioDePreco) -> Principal:
    return Principal(uuid4(), preco.tenant, frozenset({Papel.ANALISAR}), False)


def _novo(contrato_id: str = "N1", empresa_id: str = "EMP-N1") -> NovoContrato:
    return NovoContrato(contrato_id, Decimal("350"), 3, empresa_id, Regime.SN, Competencia(2027, 1))


def _historico(preco: CenarioDePreco, contrato_id: str) -> list[MovimentacaoDePreco]:
    with preco.fabrica.para_tenant(preco.tenant) as uow:
        return list(uow.movimentacoes.do_contrato(contrato_id))


def _preco_vigente(preco: CenarioDePreco, contrato_id: str) -> Dinheiro:
    with preco.fabrica.para_tenant(preco.tenant) as uow:
        contrato = uow.contratos.obter(contrato_id)
    assert contrato is not None
    return contrato.preco_vigente


def test_cliente_novo_entra_provisorio_com_a_empresa_principal(preco: CenarioDePreco) -> None:
    CadastrarContrato(preco.fabrica, preco.relogio).executar(_analista(preco), _novo())
    with preco.fabrica.para_tenant(preco.tenant) as uow:
        contrato = uow.contratos.obter("N1")
        (vinculo,) = uow.vinculos.listar()
    assert contrato is not None and contrato.provisorio
    assert (vinculo.empresa_id, vinculo.principal) == ("EMP-N1", True)
    (movimentacao,) = _historico(preco, "N1")
    assert (movimentacao.tipo.value, movimentacao.preco_novo) == ("cadastro", Dinheiro.de("350"))


def test_cadastro_nao_repete_contrato_nem_toma_empresa_de_outro(preco: CenarioDePreco) -> None:
    cadastrar = CadastrarContrato(preco.fabrica, preco.relogio)
    cadastrar.executar(_analista(preco), _novo())
    with pytest.raises(Conflito):
        cadastrar.executar(_analista(preco), _novo(empresa_id="OUTRA"))
    with pytest.raises(Conflito):
        cadastrar.executar(_analista(preco), _novo(contrato_id="N2"))


def test_alterar_preco_expira_a_recomendacao_e_guarda_o_historico(preco: CenarioDePreco) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("C1")
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)

    AlterarPreco(preco.fabrica, preco.relogio).executar(
        preco.aprovador, "C1", Decimal("480"), "acordo na reunião"
    )

    assert _preco_vigente(preco, "C1") == Dinheiro.de("480")
    estados = preco.consulta(
        "SELECT estado FROM core.recomendacao WHERE tenant_id=%s", preco.tenant
    )
    assert estados == [("expirada",)]
    (movimentacao,) = _historico(preco, "C1")
    assert movimentacao.preco_anterior == Dinheiro.de("437")
    assert movimentacao.observacao == "acordo na reunião"


def test_alterar_preco_exige_aprovador_e_contrato_existente(preco: CenarioDePreco) -> None:
    alterar = AlterarPreco(preco.fabrica, preco.relogio)
    with pytest.raises(AcessoNegado):
        alterar.executar(_analista(preco), "C1", Decimal("480"), "motivo")
    with pytest.raises(NaoEncontrado):
        alterar.executar(preco.aprovador, "NADA", Decimal("480"), "motivo")


def test_tentativa_nao_muda_o_preco(preco: CenarioDePreco) -> None:
    preco.contrato_tabela_7("C1")
    RegistrarTentativa(preco.fabrica, preco.relogio).executar(
        _analista(preco), "C1", Decimal("500"), "achou caro"
    )
    assert _preco_vigente(preco, "C1") == Dinheiro.de("437")
    (movimentacao,) = _historico(preco, "C1")
    assert (movimentacao.tipo.value, movimentacao.preco_novo) == ("tentativa", Dinheiro.de("500"))


def test_rejeitar_recomendacao_vira_tentativa_no_historico(preco: CenarioDePreco) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("C1")
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)
    ((identificador,),) = preco.consulta(
        "SELECT id FROM core.recomendacao WHERE tenant_id=%s", preco.tenant
    )
    DecidirRecomendacao(preco.fabrica, preco.relogio).executar(
        preco.aprovador, identificador, 1, Rejeitar("cliente recusou")
    )
    (movimentacao,) = _historico(preco, "C1")
    assert (movimentacao.tipo.value, movimentacao.observacao) == ("tentativa", "cliente recusou")


def test_nao_altera_preco_com_reajuste_aprovado_a_exportar(preco: CenarioDePreco) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("C1")
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)
    ((identificador,),) = preco.consulta(
        "SELECT id FROM core.recomendacao WHERE tenant_id=%s", preco.tenant
    )
    DecidirRecomendacao(preco.fabrica, preco.relogio).executar(
        preco.aprovador, identificador, 1, Aprovar()
    )
    with pytest.raises(Conflito):
        AlterarPreco(preco.fabrica, preco.relogio).executar(
            preco.aprovador, "C1", Decimal("480"), "acordo"
        )


def test_cliente_sem_dados_de_esforco_nao_derruba_o_recalculo(preco: CenarioDePreco) -> None:
    preco.publicar_politica()
    CadastrarContrato(preco.fabrica, preco.relogio).executar(_analista(preco), _novo())
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)
    assert _preco_vigente(preco, "N1") == Dinheiro.de("350")

from decimal import Decimal

import psycopg
import pytest

from dynaprice.aplicacao.casos_de_uso.recalibrar import Recalibrar
from dynaprice.aplicacao.casos_de_uso.risco import Agrupamento, ConsultarPainelDeChurn
from dynaprice.dominio.modelos import Competencia, Contrato, Dinheiro, Honorario
from tests.aplicacao.preco_apoio import REFERENCIA, CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco


@pytest.fixture
def painel(preco: CenarioDePreco) -> ConsultarPainelDeChurn:
    return ConsultarPainelDeChurn(preco.fabrica)


def _recalibrar(preco: CenarioDePreco) -> None:
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)


def _cobrar(preco: CenarioDePreco, competencia: Competencia, *contratos: str) -> None:
    with preco.fabrica.para_tenant(preco.tenant) as uow:
        for contrato in contratos:
            uow.fatos.gravar_honorario(Honorario(contrato, competencia, Dinheiro.de("100")))


def test_receita_em_risco_e_so_de_quem_passa_do_gatilho(
    preco: CenarioDePreco, painel: ConsultarPainelDeChurn
) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("C1", vigente="437")
    preco.contrato_tabela_7("C2", vigente="900")
    preco.contrato_tabela_7("C3", vigente="700")  # 14% acima de 614,27: dentro da zona morta
    _recalibrar(preco)

    resultado = painel.executar(preco.aprovador, REFERENCIA)

    assert [c.contrato_id for c in resultado.contratos] == ["C2"]
    assert resultado.receita_mensal == Decimal("2037.00")
    assert resultado.receita_em_risco == Decimal("900.00")
    assert resultado.excesso_anual == Decimal("3428.76")
    assert [g.contratos for g in resultado.faixas] == [0, 1, 0, 0]
    assert resultado.por_regime == (Agrupamento("LP", 1, Decimal("900.00")),)


def test_provisorio_fica_de_fora_porque_sera_revisto_nos_dois_sentidos(
    preco: CenarioDePreco, painel: ConsultarPainelDeChurn
) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("P1", meses=6, provisorio=True, vigente="900")
    _recalibrar(preco)
    assert painel.executar(preco.aprovador, REFERENCIA).contratos == ()


def test_anos_ate_o_alvo_usam_a_inflacao_dos_ultimos_doze_meses(
    preco: CenarioDePreco, painel: ConsultarPainelDeChurn
) -> None:
    competencia = Competencia(2041, 6)
    with psycopg.connect(preco.banco.superusuario, autocommit=True) as s:
        for i in range(12):
            mes = competencia.somar(-i)
            s.execute(
                "INSERT INTO core.indice_inflacao VALUES (%s, 'IPCA', 0.004, 'teste') "
                "ON CONFLICT DO NOTHING",
                (f"{mes.ano:04d}-{mes.mes:02d}-01",),
            )
    versao = preco.publicar_politica()
    with preco.fabrica.para_tenant(preco.tenant) as uow:
        uow.contratos.salvar(Contrato("C9", Dinheiro.de("150")))
        uow.precos_alvo.gravar("C9", competencia, versao, 2, Decimal(1), {}, Decimal(100))
    (item,) = painel.executar(preco.aprovador, competencia).contratos
    assert item.anos_ate_o_alvo == 9  # ⌈ln 1,5 / ln 1,004¹²⌉ com 4,9% ao ano


def test_sem_politica_publicada_nao_ha_risco_de_preco(
    preco: CenarioDePreco, painel: ConsultarPainelDeChurn
) -> None:
    preco.contrato_tabela_7("C2", vigente="900")
    resultado = painel.executar(preco.aprovador, REFERENCIA)
    assert resultado.contratos == ()
    assert resultado.receita_em_risco == 0


def test_cobranca_interrompida_e_quem_foi_cobrado_no_mes_anterior_e_nao_neste(
    preco: CenarioDePreco, painel: ConsultarPainelDeChurn
) -> None:
    for contrato in ("C1", "C2", "C3"):
        preco.contrato_tabela_7(contrato)
    _cobrar(preco, REFERENCIA.somar(-1), "C1", "C2")
    _cobrar(preco, REFERENCIA, "C2", "C3")
    assert painel.executar(preco.aprovador, REFERENCIA).cobranca_interrompida == ("C1",)


def test_mes_ainda_nao_faturado_nao_acusa_interrupcao(
    preco: CenarioDePreco, painel: ConsultarPainelDeChurn
) -> None:
    preco.contrato_tabela_7("C1")
    _cobrar(preco, REFERENCIA.somar(-1), "C1")
    assert painel.executar(preco.aprovador, REFERENCIA).cobranca_interrompida == ()

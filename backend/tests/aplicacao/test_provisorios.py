import pytest

from dynaprice.aplicacao.casos_de_uso.provisorios import ProvisoriosAbaixoDoEsforco
from dynaprice.aplicacao.casos_de_uso.recalibrar import Recalibrar
from tests.aplicacao.preco_apoio import REFERENCIA, CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco


@pytest.fixture
def relatorio(preco: CenarioDePreco) -> ProvisoriosAbaixoDoEsforco:
    return ProvisoriosAbaixoDoEsforco(preco.fabrica)


def _recalibrar(preco: CenarioDePreco) -> None:
    Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, REFERENCIA)


def test_ignora_definitivos_e_provisorios_que_ja_cobrem_o_esforco(
    preco: CenarioDePreco, relatorio: ProvisoriosAbaixoDoEsforco
) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("DEF", meses=12, provisorio=False, vigente="437")
    preco.contrato_tabela_7("ALTO", meses=6, provisorio=True, vigente="700")
    _recalibrar(preco)
    assert relatorio.executar(preco.aprovador, REFERENCIA) == ()


def test_ordena_pela_maior_diferenca(
    preco: CenarioDePreco, relatorio: ProvisoriosAbaixoDoEsforco
) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7("A", meses=6, provisorio=True, vigente="500")
    preco.contrato_tabela_7("B", meses=6, provisorio=True, vigente="300")
    _recalibrar(preco)
    assert [i.contrato_id for i in relatorio.executar(preco.aprovador, REFERENCIA)] == ["B", "A"]

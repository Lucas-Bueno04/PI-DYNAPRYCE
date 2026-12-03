import pytest

from dynaprice.aplicacao.casos_de_uso.recalibrar import Recalibrar
from dynaprice.aplicacao.portas import ErroPermanente
from dynaprice.dominio.modelos import Competencia
from tests.aplicacao.preco_apoio import REFERENCIA, CenarioDePreco
from tests.aplicacao.preco_apoio import preco as preco


def _recalibrar(preco: CenarioDePreco, competencia: Competencia = REFERENCIA):  # type: ignore[no-untyped-def]
    return Recalibrar(preco.fabrica, preco.relogio).executar(preco.tenant, competencia)


def _recomendacoes(preco: CenarioDePreco) -> list[tuple[object, ...]]:
    return preco.consulta(
        """SELECT contrato_id, estado, preco_vigente, preco_proposto, data_efeito, politica_versao
           FROM core.recomendacao WHERE tenant_id = %s ORDER BY contrato_id, competencia""",
        preco.tenant,
    )


def test_repetir_nao_duplica(preco: CenarioDePreco) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7()
    _recalibrar(preco)
    assert _recalibrar(preco).recomendacoes == 0
    assert len(_recomendacoes(preco)) == 1
    assert (
        len(preco.consulta("SELECT 1 FROM core.preco_alvo WHERE tenant_id=%s", preco.tenant)) == 1
    )


def test_sem_politica_publicada_e_erro_permanente(preco: CenarioDePreco) -> None:
    preco.contrato_tabela_7()
    with pytest.raises(ErroPermanente):
        _recalibrar(preco)


class TestSimulacaoForaDaJanela:
    def test_tres_passos(self, preco: CenarioDePreco) -> None:
        preco.publicar_politica()
        preco.contrato_tabela_7("A", mes_reajuste=3)
        preco.contrato_tabela_7("B", mes_reajuste=7)
        resumo = _recalibrar(preco, Competencia(2027, 1))
        assert [linha[0] for linha in _recomendacoes(preco)] == ["A"]
        assert resumo.recomendacoes == 1
        assert resumo.monitorados == 1
        alvos = preco.consulta(
            "SELECT contrato_id FROM core.preco_alvo WHERE tenant_id = %s ORDER BY 1", preco.tenant
        )
        assert alvos == [("A",), ("B",)]


def test_sem_mes_de_reajuste_fica_pendente_de_cadastro(preco: CenarioDePreco) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7(mes_reajuste=None)
    resumo = _recalibrar(preco)
    assert resumo.recomendacoes == 0
    assert resumo.sem_mes_de_reajuste == ("C1",)


def test_pendente_antiga_expira_na_seguinte(preco: CenarioDePreco) -> None:
    preco.publicar_politica()
    preco.contrato_tabela_7()
    _recalibrar(preco, Competencia(2027, 1))
    resumo = _recalibrar(preco, Competencia(2027, 2))
    assert resumo.expiradas == 1
    assert [linha[1] for linha in _recomendacoes(preco)] == ["expirada"]

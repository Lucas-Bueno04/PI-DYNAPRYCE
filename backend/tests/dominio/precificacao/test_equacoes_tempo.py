"""Horas-padrão por departamento (Eq. 36; Tabela 7; seções 6.3 e 6.6)."""

from decimal import Decimal

import pytest
from hypothesis import given
from hypothesis import strategies as st

from dynaprice.dominio.modelos import (
    Competencia,
    Direcionadores,
    Empresa,
    PoliticaVersao,
    Regime,
    ValorInvalido,
    fabricar_politica,
)
from dynaprice.dominio.precificacao import EquacoesDeTempo, media_dos_direcionadores
from tests.dominio.modelos.documentos import documento_tabela_7

TABELA_7 = {
    "notas_entrada": Decimal(30),
    "lancamentos_manuais": Decimal(40),
    "empregados": Decimal(2),
}


@pytest.fixture
def politica() -> PoliticaVersao:
    return fabricar_politica(documento_tabela_7())


def test_departamento_atendido_sem_equacao() -> None:
    documento = documento_tabela_7()
    documento["equacoes_de_tempo"].pop()  # sem folha
    with pytest.raises(ValorInvalido):
        EquacoesDeTempo(fabricar_politica(documento)).horas_padrao(
            Empresa("e", Regime.LP), TABELA_7
        )


contagens = st.dictionaries(
    st.sampled_from(["notas_entrada", "lancamentos_manuais", "empregados"]),
    st.integers(min_value=0, max_value=5000).map(Decimal),
)


@given(contagens)
def test_horas_padrao_nunca_abaixo_da_soma_dos_beta0(valores: dict[str, Decimal]) -> None:
    politica = fabricar_politica(documento_tabela_7())
    hpad = EquacoesDeTempo(politica).horas_padrao(Empresa("e", Regime.SN), valores)
    assert hpad.total.valor >= Decimal("1.75")


@given(st.lists(contagens, min_size=1, max_size=12))
def test_equacao_da_media_e_a_media_das_equacoes(meses: list[dict[str, Decimal]]) -> None:
    """Seção 6.3: equações afins => t(x̄) = média dos t(x_t)."""
    politica = fabricar_politica(documento_tabela_7())
    equacoes = EquacoesDeTempo(politica)
    empresa = Empresa("e", Regime.SN)
    registros = [
        Direcionadores("e", Competencia(2025, 1).somar(i), valores)
        for i, valores in enumerate(meses)
    ]
    da_media = equacoes.horas_padrao(empresa, media_dos_direcionadores(registros)).total.valor
    mensais = [equacoes.horas_padrao(empresa, m).total.valor for m in meses]
    assert da_media == pytest.approx(sum(mensais) / len(mensais), abs=Decimal("1e-20"))


def test_media_sem_meses() -> None:
    with pytest.raises(ValorInvalido):
        media_dos_direcionadores([])

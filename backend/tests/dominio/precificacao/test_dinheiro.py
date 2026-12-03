from decimal import Decimal

import pytest
from hypothesis import given
from hypothesis import strategies as st

from dynaprice.dominio.modelos import Dinheiro, ValorInvalido, fabricar_politica
from dynaprice.dominio.precificacao import (
    ArredondamentoAoCentavo,
    ArredondamentoComercial,
    arredondamento_da_politica,
)
from tests.dominio.modelos.documentos import documento_tabela_7

valores = st.decimals(min_value=Decimal(0), max_value=Decimal(10**6), places=6)


def test_comercial_recusa_multiplo_nao_positivo() -> None:
    with pytest.raises(ValorInvalido):
        ArredondamentoComercial(Decimal(0))


@given(valores)
def test_centavo_erra_no_maximo_meio_centavo(valor: Decimal) -> None:
    assert abs(ArredondamentoAoCentavo().arredondar(valor).valor - valor) <= Decimal("0.005")


@given(valores, st.sampled_from([Decimal(5), Decimal(10)]))
def test_comercial_e_multiplo_e_proximo(valor: Decimal, multiplo: Decimal) -> None:
    arredondado = ArredondamentoComercial(multiplo).arredondar(valor).valor
    assert arredondado % multiplo == 0
    assert abs(arredondado - valor) <= multiplo / 2


def test_politica_com_arredondamento_comercial() -> None:
    documento = documento_tabela_7() | {"arredondamento": {"multiplo": "5"}}
    politica = fabricar_politica(documento)
    assert politica.arredondamento_multiplo == Decimal(5)
    r = arredondamento_da_politica(politica)
    assert r.arredondar(Decimal("502.55")) == Dinheiro.de("505")

from decimal import Decimal

import pytest
from hypothesis import given
from hypothesis import strategies as st

from dynaprice.dominio.modelos import (
    DescontoNegociado,
    Dinheiro,
    Horas,
    Kappa,
    ValorInvalido,
)


class TestDinheiro:
    def test_recusa_negativo(self) -> None:
        with pytest.raises(ValorInvalido):
            Dinheiro.de("-1")

    def test_soma_e_ordem(self) -> None:
        assert Dinheiro.de("1.10") + Dinheiro.de("2.20") == Dinheiro.de("3.30")
        assert Dinheiro.de("1") < Dinheiro.de("2")


class TestHorasETarifa:
    def test_horas_nao_negativas(self) -> None:
        assert Horas.de("5.935").valor == Decimal("5.935")
        with pytest.raises(ValorInvalido):
            Horas.de("-0.1")


class TestKappa:
    @given(st.decimals(min_value=Decimal("1.0"), max_value=Decimal("1.2"), places=3))
    def test_aceita_faixa_d12(self, valor: Decimal) -> None:
        assert Kappa.de(valor).valor == valor

    @given(
        st.one_of(
            st.decimals(max_value=Decimal("0.999"), allow_nan=False, allow_infinity=False),
            st.decimals(min_value=Decimal("1.201"), allow_nan=False, allow_infinity=False),
        )
    )
    def test_rejeita_fora_da_faixa(self, valor: Decimal) -> None:
        # Eq. (59): 1 <= κ <= κ̄; κ < 1 quebraria A1/A2
        with pytest.raises(ValorInvalido):
            Kappa.de(valor)

    def test_teto_menor_da_politica(self) -> None:
        with pytest.raises(ValorInvalido):
            Kappa.de("1.15", maximo=Decimal("1.1"))


class TestDescontoNegociado:
    def test_acima_de_cinco_por_cento_exige_justificativa(self) -> None:
        with pytest.raises(ValorInvalido):
            DescontoNegociado.de("0.06")
        d = DescontoNegociado.de("0.06", justificativa="cliente estratégico")
        assert d.justificativa == "cliente estratégico"

    def test_faixa(self) -> None:
        for invalido in ("-0.01", "1"):
            with pytest.raises(ValorInvalido):
                DescontoNegociado.de(invalido, justificativa="x")

    def test_aplicar_fica_fora_da_regra_de_preco(self) -> None:
        assert DescontoNegociado.de("0.10", justificativa="x").aplicar(
            Dinheiro.de("100")
        ) == Dinheiro.de("90")
        assert DescontoNegociado.nenhum().aplicar(Dinheiro.de("100")) == Dinheiro.de("100")

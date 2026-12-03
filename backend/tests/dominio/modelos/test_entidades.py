import pytest

from dynaprice.dominio.modelos import (
    Competencia,
    Contrato,
    Departamento,
    Dinheiro,
    Empresa,
    Regime,
    ValorInvalido,
    Vinculo,
)


def test_empresa_tem_regime_obrigatorio() -> None:
    assert Empresa("e1", Regime.LP).regime is Regime.LP
    with pytest.raises(ValorInvalido):
        Empresa("", Regime.LP)


def test_empresa_so_de_folha_e_sem_departamento() -> None:
    folha = Empresa("e2", Regime.SN, frozenset({Departamento.FOLHA}))
    assert folha.atende(Departamento.FOLHA)
    assert not folha.atende(Departamento.FISCAL)
    with pytest.raises(ValorInvalido):
        Empresa("e3", Regime.SN, frozenset())


class TestVinculo:
    def test_fim_antes_do_inicio(self) -> None:
        with pytest.raises(ValorInvalido):
            Vinculo("e1", "c1", desde=Competencia(2026, 5), ate=Competencia(2026, 4))


class TestContrato:
    def test_mes_reajuste_valido(self) -> None:
        with pytest.raises(ValorInvalido):
            Contrato("c1", preco_vigente=Dinheiro.de("1"), mes_reajuste=13)

    def test_identidade_por_id(self) -> None:
        a = Contrato("c1", preco_vigente=Dinheiro.de("1"))
        b = Contrato("c1", preco_vigente=Dinheiro.de("2"))
        assert a == b
        assert hash(a) == hash(b)

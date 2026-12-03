from datetime import UTC, datetime
from decimal import Decimal

import pytest

from dynaprice.dominio.modelos import Contrato, Dinheiro, ValorInvalido
from dynaprice.dominio.modelos.movimentacao import MovimentacaoDePreco, TipoDeMovimentacao

AGORA = datetime(2027, 1, 10, tzinfo=UTC)
T = TipoDeMovimentacao


def _mov(tipo: T, anterior: str | None, novo: str, observacao: str = "") -> MovimentacaoDePreco:
    return MovimentacaoDePreco(
        "C1",
        tipo,
        None if anterior is None else Dinheiro.de(anterior),
        Dinheiro.de(novo),
        observacao,
        AGORA,
    )


def test_variacao_e_relativa_ao_preco_anterior() -> None:
    assert _mov(T.REAJUSTE, "400", "500").variacao == Decimal("0.25")
    assert _mov(T.CADASTRO, None, "500").variacao is None


@pytest.mark.parametrize("tipo", [T.ALTERACAO, T.TENTATIVA])
def test_alteracao_e_tentativa_exigem_motivo(tipo: T) -> None:
    with pytest.raises(ValorInvalido):
        _mov(tipo, "400", "500", "  ")
    assert _mov(tipo, "400", "500", "cliente pediu").observacao == "cliente pediu"


def test_so_o_cadastro_dispensa_o_preco_anterior() -> None:
    with pytest.raises(ValorInvalido):
        _mov(T.REAJUSTE, None, "500")


def test_alteracao_para_o_mesmo_preco_e_recusada() -> None:
    with pytest.raises(ValorInvalido):
        _mov(T.ALTERACAO, "500", "500", "nada mudou")


def test_renegociar_mantem_o_contrato_provisorio() -> None:
    contrato = Contrato("C1", Dinheiro.de("400"), provisorio=True)
    novo = contrato.renegociar(Dinheiro.de("450"))
    assert (novo.preco_vigente, novo.provisorio) == (Dinheiro.de("450"), True)

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from enum import StrEnum
from uuid import UUID

from dynaprice.dominio.modelos.dinheiro import Dinheiro
from dynaprice.dominio.modelos.erros import ValorInvalido


class TipoDeMovimentacao(StrEnum):
    CADASTRO = "cadastro"
    ALTERACAO = "alteracao"
    REAJUSTE = "reajuste"
    TENTATIVA = "tentativa"


_T = TipoDeMovimentacao
_EXIGEM_OBSERVACAO = frozenset({_T.ALTERACAO, _T.TENTATIVA})


@dataclass(frozen=True, slots=True)
class MovimentacaoDePreco:
    """Na tentativa, `preco_novo` é o valor proposto que o cliente não aceitou."""

    contrato_id: str
    tipo: TipoDeMovimentacao
    preco_anterior: Dinheiro | None
    preco_novo: Dinheiro
    observacao: str
    registrada_em: datetime
    registrada_por: UUID | None = None

    def __post_init__(self) -> None:
        if self.tipo in _EXIGEM_OBSERVACAO and not self.observacao.strip():
            raise ValorInvalido(f"{self.tipo.value} exige o motivo")
        if self.tipo is not _T.CADASTRO and self.preco_anterior is None:
            raise ValorInvalido(f"{self.tipo.value} exige o preço anterior")
        if self.tipo is _T.ALTERACAO and self.preco_novo == self.preco_anterior:
            raise ValorInvalido("o preço novo é igual ao vigente")

    @property
    def variacao(self) -> Decimal | None:
        if self.preco_anterior is None or self.preco_anterior.valor == 0:
            return None
        return self.preco_novo.valor / self.preco_anterior.valor - 1

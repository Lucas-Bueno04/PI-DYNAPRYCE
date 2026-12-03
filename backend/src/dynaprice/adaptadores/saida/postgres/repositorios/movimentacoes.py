from collections.abc import Sequence
from typing import Any

from dynaprice.adaptadores.saida.postgres.conexao import Conexao
from dynaprice.dominio.modelos import Dinheiro
from dynaprice.dominio.modelos.movimentacao import MovimentacaoDePreco, TipoDeMovimentacao

_COLUNAS = (
    "contrato_id, tipo, preco_anterior, preco_novo, observacao, registrada_em, registrada_por"
)


def _movimentacao(linha: tuple[Any, ...]) -> MovimentacaoDePreco:
    return MovimentacaoDePreco(
        linha[0],
        TipoDeMovimentacao(linha[1]),
        None if linha[2] is None else Dinheiro(linha[2]),
        Dinheiro(linha[3]),
        linha[4],
        linha[5],
        linha[6],
    )


class RepositorioDeMovimentacoesPostgres:
    def __init__(self, conexao: Conexao) -> None:
        self._conexao = conexao

    def registrar(self, m: MovimentacaoDePreco) -> None:
        self._conexao.execute(
            f"INSERT INTO core.movimentacao_preco (tenant_id, {_COLUNAS}) "
            "VALUES (core.tenant_atual(), %s, %s, %s, %s, %s, %s, %s)",
            (
                m.contrato_id,
                m.tipo.value,
                None if m.preco_anterior is None else m.preco_anterior.valor,
                m.preco_novo.valor,
                m.observacao,
                m.registrada_em,
                m.registrada_por,
            ),
        )

    def do_contrato(self, contrato_id: str) -> Sequence[MovimentacaoDePreco]:
        linhas = self._conexao.execute(
            f"SELECT {_COLUNAS} FROM core.movimentacao_preco WHERE contrato_id = %s "
            "ORDER BY registrada_em DESC",
            (contrato_id,),
        ).fetchall()
        return [_movimentacao(linha) for linha in linhas]

    def recentes(self, limite: int) -> Sequence[MovimentacaoDePreco]:
        linhas = self._conexao.execute(
            f"SELECT {_COLUNAS} FROM core.movimentacao_preco ORDER BY registrada_em DESC LIMIT %s",
            (limite,),
        ).fetchall()
        return [_movimentacao(linha) for linha in linhas]

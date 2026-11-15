from types import TracebackType
from typing import Self

import psycopg

from dynaprice.adaptadores.saida.postgres.conexao import Conexao


class EscutaDeJobs:
    """Acorda o worker quando entra job novo; sem notificação, o tempo limite faz a varredura."""

    def __init__(self, url: str) -> None:
        self._url = url
        self._conexao: Conexao | None = None

    def __enter__(self) -> Self:
        self._conexao = psycopg.connect(self._url, autocommit=True)
        self._conexao.execute("LISTEN job_novo")
        return self

    def __exit__(
        self,
        tipo: type[BaseException] | None,
        erro: BaseException | None,
        rastro: TracebackType | None,
    ) -> None:
        if self._conexao is not None:
            self._conexao.close()

    def aguardar(self, tempo_s: float) -> None:
        assert self._conexao is not None
        try:
            for _ in self._conexao.notifies(timeout=tempo_s, stop_after=1):
                pass
        except psycopg.OperationalError:
            self.__enter__()

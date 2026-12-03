"""Movimentações de preço: histórico da negociação de cada contrato."""

from pathlib import Path
from typing import Any, cast

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    sql = Path(__file__).with_name("m0002_movimentacao.sql").read_text(encoding="utf-8")
    cast(Any, op.get_bind().connection.driver_connection).execute(sql.encode())

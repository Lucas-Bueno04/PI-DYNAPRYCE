import pytest

from dynaprice.dominio.estimacao.diagnostico import (
    gini,
)


def test_gini_vazio_ou_negativo() -> None:
    with pytest.raises(ValueError):
        gini([])
    with pytest.raises(ValueError):
        gini([1, -1])

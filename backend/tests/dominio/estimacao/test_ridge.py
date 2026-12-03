"""Modelo multiplicativo de esforço com Ridge (Eq. 41–45), fora da fórmula."""

import numpy as np
import pytest
from hypothesis import given, settings
from hypothesis import strategies as st

from dynaprice.dominio.estimacao import (
    AmostraDeEsforco,
    RegressaoRidge,
    ridge_fechado,
)
from dynaprice.dominio.modelos import ValorInvalido


def _aleatorio(semente: int, n: int = 60, p: int = 4) -> tuple[np.ndarray, np.ndarray]:
    gerador = np.random.default_rng(semente)
    x = gerador.normal(size=(n, p))
    y = x @ np.arange(1, p + 1) + gerador.normal(scale=0.5, size=n)
    return x, y


@settings(max_examples=30)
@given(st.integers(0, 10_000), st.floats(0.01, 1000))
def test_eq_44_coincide_com_minimos_quadrados_aumentados(semente: int, lam: float) -> None:
    x, y = _aleatorio(semente)
    aumentada = np.vstack([x, np.sqrt(lam) * np.eye(x.shape[1])])
    alvo = np.concatenate([y, np.zeros(x.shape[1])])
    esperado = np.linalg.lstsq(aumentada, alvo, rcond=None)[0]
    np.testing.assert_allclose(ridge_fechado(x, y, lam), esperado, rtol=1e-8, atol=1e-10)


def test_amostra_pequena() -> None:
    pequena = AmostraDeEsforco(("x",), ((1.0,), (2.0,)), (0.1, 0.2))
    with pytest.raises(ValorInvalido):
        RegressaoRidge(dobras=5).ajustar(pequena)

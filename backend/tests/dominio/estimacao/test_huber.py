import pytest

from dynaprice.dominio.estimacao import (
    AmostraDeDepartamento,
    EstimadorHuber,
)
from dynaprice.dominio.modelos import Departamento, ValorInvalido


def test_amostra_pequena_e_recusada() -> None:
    amostra = AmostraDeDepartamento(Departamento.FISCAL, ("x",), matriz=((1.0,),), horas=(1.0,))
    with pytest.raises(ValorInvalido):
        EstimadorHuber().estimar(amostra)

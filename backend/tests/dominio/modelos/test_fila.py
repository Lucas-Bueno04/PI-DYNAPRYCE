import pytest

from dynaprice.dominio.modelos import ValorInvalido
from dynaprice.dominio.modelos.fila import ParametrosDeFila


def test_heartbeat_precisa_ser_menor_que_o_lease() -> None:
    with pytest.raises(ValorInvalido):
        ParametrosDeFila(lease_s=60, heartbeat_s=60)

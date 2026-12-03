import os

import pytest

from dynaprice.adaptadores.saida.seguranca import CifradorAesGcm
from dynaprice.aplicacao.portas import SegredoInvalido
from dynaprice.dominio.modelos import ValorInvalido

K1 = os.urandom(32)
K2 = os.urandom(32)
SEGREDO = b"app_secret_do_omie"


def _cifrador() -> CifradorAesGcm:
    return CifradorAesGcm({"k1": K1})


@pytest.mark.parametrize("posicao", [0, 1, 3, 8, 20, -1])
def test_adulteracao_e_recusada(posicao: int) -> None:
    cifrador = _cifrador()
    cifrado = bytearray(cifrador.cifrar(SEGREDO, "c"))
    cifrado[posicao] ^= 0x01
    with pytest.raises(SegredoInvalido):
        cifrador.decifrar(bytes(cifrado), "c")


def test_contexto_diferente_e_recusado() -> None:
    cifrador = _cifrador()
    with pytest.raises(SegredoInvalido):
        cifrador.decifrar(cifrador.cifrar(SEGREDO, "tenant-a"), "tenant-b")


def test_truncado_e_recusado() -> None:
    with pytest.raises(SegredoInvalido):
        _cifrador().decifrar(b"\x01", "c")


def test_chave_de_tamanho_errado_e_recusada() -> None:
    with pytest.raises(ValorInvalido):
        CifradorAesGcm({"k1": b"curta"})


def test_sem_chave_e_recusado() -> None:
    with pytest.raises(ValorInvalido):
        CifradorAesGcm({})


def test_chave_nao_aparece_na_representacao_nem_no_erro() -> None:
    cifrador = _cifrador()
    assert K1.hex() not in repr(cifrador)
    assert str(K1) not in repr(cifrador)
    with pytest.raises(SegredoInvalido) as erro:
        cifrador.decifrar(b"\x01\x02kk" + bytes(40), "c")
    assert SEGREDO.decode() not in str(erro.value)

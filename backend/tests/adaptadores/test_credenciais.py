"""Argon2id para senha e TOTP com passo devolvido, contra reuso do código."""

from datetime import UTC, datetime

import pyotp
import pytest

from dynaprice.adaptadores.saida.seguranca import HashDeSenhaArgon2, VerificadorTotpPyotp

INSTANTE = datetime(2027, 2, 10, 12, 0, tzinfo=UTC)


@pytest.fixture
def hash_de_senha() -> HashDeSenhaArgon2:
    return HashDeSenhaArgon2(tempo=1, memoria_kib=1024, paralelismo=1)


def test_senha_errada_nao_confere(hash_de_senha: HashDeSenhaArgon2) -> None:
    assert not hash_de_senha.verificar(hash_de_senha.gerar("senha-longa-123"), "outra")


def test_hash_invalido_nao_confere_e_nao_explode(hash_de_senha: HashDeSenhaArgon2) -> None:
    assert not hash_de_senha.verificar("lixo", "x")


def test_totp_fora_da_janela_e_recusado() -> None:
    totp = VerificadorTotpPyotp()
    segredo = totp.novo_segredo()
    codigo = pyotp.TOTP(segredo).at(int(INSTANTE.timestamp()) - 300)
    assert totp.passo_valido(segredo, codigo, INSTANTE) is None


def test_totp_com_caracteres_nao_ascii_e_recusado_sem_explodir() -> None:
    totp = VerificadorTotpPyotp()
    assert totp.passo_valido(totp.novo_segredo(), "12345é", INSTANTE) is None

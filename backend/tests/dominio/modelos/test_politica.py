"""PoliticaVersao imutável e validada; montada pela fábrica do documento (Quadro 7)."""

from typing import Any

import pytest

from dynaprice.dominio.modelos import (
    PoliticaVersao,
    TransicaoInvalida,
    ValorInvalido,
    fabricar_politica,
)
from tests.dominio.modelos.documentos import documento_tabela_7


@pytest.fixture
def politica() -> PoliticaVersao:
    return fabricar_politica(documento_tabela_7())


def _com(alteracao: dict[str, Any]) -> dict[str, Any]:
    documento = documento_tabela_7()
    documento.update(alteracao)
    return documento


@pytest.mark.parametrize(
    "alteracao",
    [
        {"piso_por_segmento": {"MEI": "80", "SN": "185", "LP": "235"}},  # falta LR
        {"piso_por_segmento": {"MEI": "0", "SN": "185", "LP": "235", "LR": "340"}},
        {"tarifa_hora_padrao": {"valor": "0", "origem": "preco_revelado"}},
        {"tarifa_hora_padrao": {"valor": "103.5", "origem": "chute"}},
        {"reajuste": {"teto_real_por_ciclo": "-0.01", "antecedencia_meses": 2}},
        {"gatilho_revisao": "-0.01"},
        {"kappa_maximo": "0"},
        {"kappa_maximo": "1.3"},  # κ̄ ≤ 1,2
        {"informacao_incompleta": {"sem_historico": "piso_regime", "razao_s2_v2": "0"}},
        {"informacao_incompleta": {"sem_historico": "vizinhos", "razao_s2_v2": "2"}},
        {"fechamento_dias": -1},
        {"versao": 0},
        {"tarifa_hora_padrao": {"valor": 103.5, "origem": "preco_revelado"}},  # float recusado
    ],
)
def test_documento_invalido_e_recusado(alteracao: dict[str, Any]) -> None:
    with pytest.raises(ValorInvalido):
        fabricar_politica(_com(alteracao))


def test_campo_obrigatorio_ausente() -> None:
    documento = documento_tabela_7()
    del documento["gatilho_revisao"]
    with pytest.raises(ValorInvalido, match="gatilho_revisao"):
        fabricar_politica(documento)


def test_equacao_duplicada_e_recusada() -> None:
    documento = documento_tabela_7()
    documento["equacoes_de_tempo"].append(documento["equacoes_de_tempo"][0])
    with pytest.raises(ValorInvalido, match="duplicada"):
        fabricar_politica(documento)


def test_inclinacao_negativa_recusada() -> None:
    documento = documento_tabela_7()
    documento["equacoes_de_tempo"][0]["inclinacoes_minutos"] = {"notas_entrada": "-1"}
    with pytest.raises(ValorInvalido):
        fabricar_politica(documento)


class TestEstados:
    def test_nao_publica_duas_vezes(self, politica: PoliticaVersao) -> None:
        with pytest.raises(TransicaoInvalida):
            politica.publicar().publicar()

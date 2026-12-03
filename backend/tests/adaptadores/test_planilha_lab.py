from pathlib import Path

import pytest

from dynaprice.adaptadores.saida.planilha import LeitorDePlanilhaDoEscritorio, Pseudonimizador
from dynaprice.adaptadores.saida.sintetico import GeradorDeCarteiraSintetica, ParametrosSinteticos
from dynaprice.dominio.modelos import Carteira, Competencia, ValorInvalido
from tests.adaptadores.planilha_exemplo import documento_falso, escrever_planilha

INICIO, FIM = Competencia(2025, 1), Competencia(2025, 12)
CHAVE = b"chave-de-teste-nao-usar-em-producao"


@pytest.fixture
def original() -> Carteira:
    return GeradorDeCarteiraSintetica(ParametrosSinteticos(semente=4, contratos=30)).extrair(
        INICIO, FIM
    )


@pytest.fixture
def lida(original: Carteira, tmp_path: Path) -> Carteira:
    escrever_planilha(original, tmp_path)
    return LeitorDePlanilhaDoEscritorio(tmp_path, Pseudonimizador(CHAVE)).extrair(INICIO, FIM)


def test_chave_curta_e_recusada() -> None:
    with pytest.raises(ValorInvalido):
        Pseudonimizador(b"curta")


def test_campos_proibidos_nunca_chegam(lida: Carteira) -> None:
    texto = repr(lida)
    assert "Fulano" not in texto and "Maria Souza" not in texto


def test_linhas_de_empregado_sao_recusadas(original: Carteira, tmp_path: Path) -> None:
    escrever_planilha(original, tmp_path)
    (tmp_path / "folha_empregados.csv").write_text(
        "documento;cpf_empregado;nome;salario\n", encoding="utf-8"
    )
    with pytest.raises(ValorInvalido, match="empregado"):
        LeitorDePlanilhaDoEscritorio(tmp_path, Pseudonimizador(CHAVE)).extrair(INICIO, FIM)


def test_movimento_com_coluna_de_pessoa_e_recusado(original: Carteira, tmp_path: Path) -> None:
    escrever_planilha(original, tmp_path)
    movimento = tmp_path / "movimento.csv"
    linhas = movimento.read_text(encoding="utf-8").splitlines()
    linhas[0] += ";cpf_empregado"
    movimento.write_text("\n".join(linhas) + "\n", encoding="utf-8")
    with pytest.raises(ValorInvalido, match="cpf"):
        LeitorDePlanilhaDoEscritorio(tmp_path, Pseudonimizador(CHAVE)).extrair(INICIO, FIM)


def test_cli_relatorio_pela_planilha(
    original: Carteira, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from typer.testing import CliRunner

    from dynaprice.principal import app

    escrever_planilha(original, tmp_path / "escritorio")
    argumentos = [
        "lab",
        "relatorio",
        "--fonte",
        "planilha",
        "--entrada",
        str(tmp_path / "escritorio"),
    ]
    sem_chave = CliRunner().invoke(app, [*argumentos, "--saida", str(tmp_path / "r")])
    assert sem_chave.exit_code != 0
    monkeypatch.setenv("DYNAPRICE_CHAVE_PSEUDONIMO", CHAVE.decode())
    resultado = CliRunner().invoke(app, [*argumentos, "--saida", str(tmp_path / "r")])
    assert resultado.exit_code == 0, resultado.output
    texto = (tmp_path / "r" / "relatorio.md").read_text(encoding="utf-8")
    assert "Fulano" not in texto and documento_falso(original.empresas[0].id) not in texto

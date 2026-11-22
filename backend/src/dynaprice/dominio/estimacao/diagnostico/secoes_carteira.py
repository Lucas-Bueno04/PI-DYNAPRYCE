from dynaprice.dominio.estimacao.diagnostico.contexto import Contexto
from dynaprice.dominio.estimacao.diagnostico.rascunho import DIAS_DE_FECHAMENTO
from dynaprice.dominio.modelos import Item, Secao, Tabela

_LISTADOS = 20


def secao_mistos(contexto: Contexto) -> Secao:
    mistos = [c.agregado for c in contexto.contratos if c.agregado.misto]
    alertas = [m for m in mistos if m.alerta_segmento]
    fonte = "k_agr: segmento = regime da empresa principal; alerta se principal MEI/SN com LP/LR"
    linhas = tuple(
        (
            m.contrato_id,
            m.regime.value,
            ", ".join(sorted(r.value for r in m.regimes)),
            "sim" if m.alerta_segmento else "",
        )
        for m in mistos[:_LISTADOS]
    )
    tabela = Tabela(
        f"Primeiros {_LISTADOS} contratos mistos",
        ("contrato", "segmento", "regimes", "alerta"),
        linhas,
        fonte,
    )
    itens = (
        Item("Contratos mistos", str(len(mistos)), fonte),
        Item("Com alerta de segmento", str(len(alertas)), fonte),
    )
    return Secao("Contratos mistos", itens, (tabela,))


def secao_mudanca_de_regime(contexto: Contexto) -> Secao:
    fonte = "Só os meses do regime novo; a medição exige histórico de regime da fonte"
    return Secao(
        "Mudanças de regime na janela",
        (
            Item(
                "Contratos com mudança de regime",
                "não medido: a fonte não traz histórico de regime",
                fonte,
            ),
        ),
    )


def secao_fechamento(contexto: Contexto) -> Secao:
    return Secao(
        "Dias de fechamento",
        (
            Item("Parâmetro em uso", f"{DIAS_DE_FECHAMENTO} dias", "padrão do escritório"),
            Item(
                "Medição", "não medido: a fonte não traz a data dos lançamentos", "medição pendente"
            ),
        ),
    )

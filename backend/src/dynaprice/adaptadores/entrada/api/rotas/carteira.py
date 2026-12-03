from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Query
from pydantic import BaseModel

from dynaprice.adaptadores.entrada.api.rotas import negociacao
from dynaprice.adaptadores.entrada.api.rotas.negociacao import (
    RespostaMovimentacao,
    movimentacao,
    percentual,
)
from dynaprice.adaptadores.entrada.api.seguranca import Dependencias, PrincipalAtual, exige
from dynaprice.aplicacao.autorizacao import Acao
from dynaprice.aplicacao.casos_de_uso.carteira import LinhaDeCliente
from dynaprice.aplicacao.casos_de_uso.ficha import FichaDoCliente
from dynaprice.aplicacao.casos_de_uso.risco import Agrupamento
from dynaprice.dominio.modelos import Competencia

roteador = APIRouter(tags=["carteira"])
roteador.include_router(negociacao.roteador)
CompetenciaTexto = Annotated[str, Query(pattern=r"^\d{4}-\d{2}$")]


class RespostaCliente(BaseModel):
    contrato_id: str
    regime: str | None
    empresas: int
    preco_vigente: str
    preco_alvo: str | None
    defasagem_pct: str | None
    cobrado: str | None
    mes_reajuste: int | None
    provisorio: bool
    kappa: str
    recomendacao: str | None


class RespostaRegime(BaseModel):
    regime: str
    empresas: int
    contratos: int
    receita: str


class RespostaPonto(BaseModel):
    competencia: str
    valor: str


class RespostaFaixa(BaseModel):
    rotulo: str
    contratos: int


class RespostaPainel(BaseModel):
    competencia: str
    empresas: int
    contratos: int
    provisorios: int
    receita_mensal: str
    receita_alvo: str
    potencial_de_reajuste: str
    alertas: int
    competencias_com_dados: list[str]
    por_regime: list[RespostaRegime]
    serie_receita: list[RespostaPonto]
    faixas: list[RespostaFaixa]
    recomendacoes: dict[str, int]
    divergencias: dict[str, int]
    maiores_defasagens: list[RespostaCliente]


def _texto(valor: Decimal | None) -> str | None:
    return None if valor is None else str(valor)


def _cliente(linha: LinhaDeCliente) -> RespostaCliente:
    return RespostaCliente(
        contrato_id=linha.contrato_id,
        regime=linha.regime,
        empresas=linha.empresas,
        preco_vigente=str(linha.preco_vigente),
        preco_alvo=_texto(linha.preco_alvo),
        defasagem_pct=_texto(linha.defasagem_pct),
        cobrado=_texto(linha.cobrado),
        mes_reajuste=linha.mes_reajuste,
        provisorio=linha.provisorio,
        kappa=str(linha.kappa),
        recomendacao=linha.recomendacao,
    )


@roteador.get("/clientes", **exige(Acao.VER_CARTEIRA))
def listar_clientes(
    competencia: CompetenciaTexto, deps: Dependencias, principal: PrincipalAtual
) -> list[RespostaCliente]:
    linhas = deps.casos.listar_clientes.executar(principal, Competencia.de_texto(competencia))
    return [_cliente(linha) for linha in linhas]


@roteador.get("/painel", **exige(Acao.VER_CARTEIRA))
def painel(
    competencia: CompetenciaTexto, deps: Dependencias, principal: PrincipalAtual
) -> RespostaPainel:
    p = deps.casos.painel.executar(principal, Competencia.de_texto(competencia))
    return RespostaPainel(
        competencia=p.competencia,
        empresas=p.empresas,
        contratos=p.contratos,
        provisorios=p.provisorios,
        receita_mensal=str(p.receita_mensal),
        receita_alvo=str(p.receita_alvo),
        potencial_de_reajuste=str(p.potencial_de_reajuste),
        alertas=p.alertas,
        competencias_com_dados=list(p.competencias_com_dados),
        por_regime=[
            RespostaRegime(
                regime=f.regime, empresas=f.empresas, contratos=f.contratos, receita=str(f.receita)
            )
            for f in p.por_regime
        ],
        serie_receita=[
            RespostaPonto(competencia=s.competencia, valor=str(s.valor)) for s in p.serie_receita
        ],
        faixas=[RespostaFaixa(rotulo=f.rotulo, contratos=f.contratos) for f in p.faixas],
        recomendacoes=dict(p.recomendacoes),
        divergencias=dict(p.divergencias),
        maiores_defasagens=[_cliente(linha) for linha in p.maiores_defasagens],
    )


class RespostaEmpresaDoContrato(BaseModel):
    id: str
    regime: str
    principal: bool
    desde: str


class RespostaPontoDaFicha(BaseModel):
    competencia: str
    preco_alvo: str | None
    cobrado: str | None


class RespostaRecomendacaoDaFicha(BaseModel):
    id: str
    competencia: str
    efeito: str
    estado: str
    preco_vigente: str
    preco_proposto: str


class RespostaFicha(BaseModel):
    cliente: RespostaCliente
    empresas: list[RespostaEmpresaDoContrato]
    horas_por_departamento: dict[str, str]
    meses: int | None
    historico: list[RespostaPontoDaFicha]
    recomendacoes: list[RespostaRecomendacaoDaFicha]
    movimentacoes: list[RespostaMovimentacao]


def _ficha(ficha: FichaDoCliente) -> RespostaFicha:
    return RespostaFicha(
        movimentacoes=[movimentacao(m) for m in ficha.movimentacoes],
        cliente=_cliente(ficha.cliente),
        empresas=[
            RespostaEmpresaDoContrato(
                id=e.id, regime=e.regime, principal=e.principal, desde=e.desde
            )
            for e in ficha.empresas
        ],
        horas_por_departamento={d: str(h) for d, h in ficha.horas_por_departamento.items()},
        meses=ficha.meses,
        historico=[
            RespostaPontoDaFicha(
                competencia=p.competencia,
                preco_alvo=_texto(p.preco_alvo),
                cobrado=_texto(p.cobrado),
            )
            for p in ficha.historico
        ],
        recomendacoes=[
            RespostaRecomendacaoDaFicha(
                id=str(r.id),
                competencia=str(r.competencia),
                efeito=str(r.efeito),
                estado=r.estado.value,
                preco_vigente=str(r.preco_vigente),
                preco_proposto=str(r.preco_proposto),
            )
            for r in ficha.recomendacoes
        ],
    )


@roteador.get("/clientes/{contrato_id}", **exige(Acao.VER_CARTEIRA))
def ficha_do_cliente(
    contrato_id: str, competencia: CompetenciaTexto, deps: Dependencias, principal: PrincipalAtual
) -> RespostaFicha:
    return _ficha(
        deps.casos.ficha.executar(principal, contrato_id, Competencia.de_texto(competencia))
    )


class RespostaContratoEmRisco(BaseModel):
    contrato_id: str
    regime: str | None
    preco_vigente: str
    preco_alvo: str
    excesso_pct: str
    excesso_anual: str
    anos_ate_o_alvo: int | None


class RespostaAgrupamento(BaseModel):
    rotulo: str
    contratos: int
    receita: str


class RespostaPainelDeChurn(BaseModel):
    receita_mensal: str
    receita_em_risco: str
    participacao_pct: str | None
    excesso_anual: str
    contratos: list[RespostaContratoEmRisco]
    faixas: list[RespostaAgrupamento]
    por_regime: list[RespostaAgrupamento]
    cobranca_interrompida: list[str]


def _centavos(valor: Decimal) -> str:
    return str(valor.quantize(Decimal("0.01")))


def _agrupamentos(grupos: tuple[Agrupamento, ...]) -> list[RespostaAgrupamento]:
    return [
        RespostaAgrupamento(rotulo=g.rotulo, contratos=g.contratos, receita=_centavos(g.receita))
        for g in grupos
    ]


@roteador.get("/paineis/churn", **exige(Acao.VER_CARTEIRA))
def painel_de_churn(
    competencia: CompetenciaTexto, deps: Dependencias, principal: PrincipalAtual
) -> RespostaPainelDeChurn:
    p = deps.casos.painel_de_churn.executar(principal, Competencia.de_texto(competencia))
    return RespostaPainelDeChurn(
        receita_mensal=_centavos(p.receita_mensal),
        receita_em_risco=_centavos(p.receita_em_risco),
        participacao_pct=percentual(p.receita_em_risco / p.receita_mensal)
        if p.receita_mensal
        else None,
        excesso_anual=_centavos(p.excesso_anual),
        contratos=[
            RespostaContratoEmRisco(
                contrato_id=c.contrato_id,
                regime=c.regime,
                preco_vigente=_centavos(c.preco_vigente),
                preco_alvo=_centavos(c.preco_alvo),
                excesso_pct=percentual(c.excesso),
                excesso_anual=_centavos(c.excesso_anual),
                anos_ate_o_alvo=c.anos_ate_o_alvo,
            )
            for c in p.contratos
        ],
        faixas=_agrupamentos(p.faixas),
        por_regime=_agrupamentos(p.por_regime),
        cobranca_interrompida=list(p.cobranca_interrompida),
    )

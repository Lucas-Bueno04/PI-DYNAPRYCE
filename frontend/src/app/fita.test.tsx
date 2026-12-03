import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { definirAcesso } from "../shared/api/sessao";
import { renderizar, simularApi, tokenFalso } from "../test/apoio";
import { ProvedorDeCompetencia } from "./competencia";
import { Fita } from "./Fita";

const PAINEL = {
  competencia: "2025-12", empresas: 10, contratos: 8, provisorios: 2, receita_mensal: "4400.00", receita_alvo: "5000.00",
  potencial_de_reajuste: "1000.00", alertas: 1, competencias_com_dados: ["2025-12"],
  por_regime: [{ regime: "LP", empresas: 10, contratos: 8, receita: "4400.00" }],
  serie_receita: [{ competencia: "2025-11", valor: "4000.00" }, { competencia: "2025-12", valor: "4400.00" }],
  faixas: [], recomendacoes: { pendente: 3 }, divergencias: {}, maiores_defasagens: [],
};

beforeEach(() => {
  definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
});

describe("fita de indicadores", () => {
  it("mostra a carteira com a variação do mês", async () => {
    simularApi({ "GET /api/v1/painel": [200, PAINEL] });
    renderizar(<ProvedorDeCompetencia><Fita /></ProvedorDeCompetencia>);
    const fita = await screen.findByLabelText("Indicadores da carteira");
    expect(fita).toHaveTextContent(/RECEITA\s*R\$\s*4\.400,00\s*▲ 10/);
    expect(fita).toHaveTextContent(/LP\s*R\$\s*4\.400,00 · 8 ctr/);
    expect(fita).toHaveTextContent(/PENDENTES\s*3/);
  });

  it("fica vazia enquanto o painel não carrega", () => {
    simularApi({ "GET /api/v1/painel": [500] });
    renderizar(<ProvedorDeCompetencia><Fita /></ProvedorDeCompetencia>);
    expect(screen.queryByLabelText("Indicadores da carteira")).not.toBeInTheDocument();
  });
});

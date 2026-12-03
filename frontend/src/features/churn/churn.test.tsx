import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProvedorDeCompetencia } from "../../app/competencia";
import { definirAcesso } from "../../shared/api/sessao";
import { renderizar, simularApi, texto, tokenFalso } from "../../test/apoio";
import { Churn } from "./Churn";

vi.mock("echarts-for-react", () => ({ default: () => <div data-testid="grafico" /> }));

const contrato = (i: number, anos: number | null = 9) => ({
  contrato_id: `R${i}`, regime: "LP", preco_vigente: "900.00", preco_alvo: "600.00", excesso_pct: "50.0", excesso_anual: "3600.00", anos_ate_o_alvo: anos,
});
const faixa = (rotulo: string, contratos: number) => ({ rotulo, contratos, receita: "0.00" });
const PAINEL = {
  receita_mensal: "10000.00", receita_em_risco: "1800.00", participacao_pct: "18.0", excesso_anual: "7200.00",
  contratos: [contrato(0), contrato(1, null)],
  faixas: [faixa("Até 30% acima", 0), faixa("30% a 50% acima", 0), faixa("50% a 100% acima", 2), faixa("Mais de 100% acima", 0)],
  por_regime: [faixa("LP", 2)],
  cobranca_interrompida: ["C0042"],
};

function abrir() {
  return renderizar(
    <ProvedorDeCompetencia>
      <Routes>
        <Route path="/" element={<Churn />} />
        <Route path="/clientes/:contratoId" element={<p>ficha aberta</p>} />
      </Routes>
    </ProvedorDeCompetencia>,
  );
}

beforeEach(() => {
  definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
});

describe("risco de churn", () => {
  it("mostra a receita em risco, os gráficos e os contratos", async () => {
    const pedidos = simularApi({ "GET /api/v1/paineis/churn": [200, PAINEL] });
    abrir();
    const indicadores = texto((await screen.findByTestId("indicadores")).textContent);
    expect(indicadores).toContain("R$ 1.800,00/mês");
    expect(indicadores).toContain("18.0% da receita mensal");
    expect(indicadores).toContain("R$ 7.200,00");
    expect(screen.getAllByTestId("grafico")).toHaveLength(2);
    expect(screen.getByText("9 anos")).toBeInTheDocument();
    expect(screen.getByText("Sem inflação no período")).toBeInTheDocument();
    expect(pedidos[0]?.consulta.get("competencia")).toMatch(/^\d{4}-\d{2}$/);
  });

  it("contrato com cobrança interrompida leva à ficha", async () => {
    simularApi({ "GET /api/v1/paineis/churn": [200, PAINEL] });
    abrir();
    await userEvent.click(await screen.findByRole("link", { name: "C0042" }));
    expect(await screen.findByText("ficha aberta")).toBeInTheDocument();
  });

  it("pagina a lista longa", async () => {
    simularApi({ "GET /api/v1/paineis/churn": [200, { ...PAINEL, contratos: Array.from({ length: 20 }, (_, i) => contrato(i)) }] });
    abrir();
    expect(await screen.findByText("R0")).toBeInTheDocument();
    expect(screen.queryByText("R15")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "2" }));
    expect(await screen.findByText("R15")).toBeInTheDocument();
  });

  it("sem risco nem interrupção, diz isso", async () => {
    simularApi({ "GET /api/v1/paineis/churn": [200, { ...PAINEL, contratos: [], cobranca_interrompida: [], participacao_pct: null }] });
    abrir();
    expect(await screen.findByText(/Nenhum contrato pagando acima do alvo/)).toBeInTheDocument();
    expect(screen.getByText(/Todo contrato cobrado no mês anterior/)).toBeInTheDocument();
  });

  it("erro do servidor não aparece como painel vazio", async () => {
    simularApi({ "GET /api/v1/paineis/churn": [500] });
    abrir();
    expect(await screen.findByRole("alert")).toHaveTextContent("risco de churn");
  });
});

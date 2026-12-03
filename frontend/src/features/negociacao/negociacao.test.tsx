import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProvedorDeCompetencia } from "../../app/competencia";
import { definirAcesso } from "../../shared/api/sessao";
import { renderizar, simularApi, texto, tokenFalso } from "../../test/apoio";
import { Negociacao } from "./Negociacao";

vi.mock("echarts-for-react", () => ({ default: () => <div data-testid="grafico" /> }));

const etapa = (estado: string, contratos: number, ganho_mensal: string) => ({ estado, contratos, ganho_mensal });
const PAINEL = {
  etapas: [
    etapa("pendente", 2, "150.00"), etapa("aprovada", 1, "40.00"), etapa("rejeitada", 1, "30.00"),
    etapa("expirada", 0, "0.00"), etapa("exportada", 3, "100.00"), etapa("falha_exportacao", 1, "10.00"),
  ],
  taxa_de_aceite_pct: "83.3",
  calendario: [{ efeito: "2027-03", contratos: 2, ganho_mensal: "150.00" }],
  motivos_de_recusa: [{ motivo: "cliente pediu prazo", vezes: 1 }],
  movimentacoes: [{ contrato_id: "C0009", tipo: "alteracao", preco_anterior: "400.00", preco_novo: "440.00", variacao_pct: "10.0", observacao: "acordo", registrada_em: "2027-01-10T12:00:00Z" }],
  fila: [{
    id: "r1", contrato_id: "C0007", estado: "pendente", efeito: "2027-03", preco_vigente: "437.00",
    preco_proposto: "502.55", aumento_pct: "15.0", ganho_mensal: "65.55", passos: 3, cliente: "EMP-7",
  }],
};

function abrir() {
  renderizar(
    <Routes>
      <Route path="/" element={<Negociacao />} />
      <Route path="/clientes/:contratoId" element={<p>ficha aberta</p>} />
    </Routes>,
  );
}

beforeEach(() => {
  definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
});

describe("negociação", () => {
  it("soma o ganho de cada etapa e mostra a taxa de aceite", async () => {
    simularApi({ "GET /api/v1/paineis/negociacao": [200, PAINEL] });
    abrir();
    const indicadores = texto((await screen.findByTestId("indicadores")).textContent);
    expect(indicadores).toContain("R$ 150,00/mês se aprovadas");
    expect(indicadores).toContain("R$ 50,00/mês");
    expect(indicadores).toContain("R$ 100,00/mês");
    expect(indicadores).toContain("R$ 1.200,00/ano");
    expect(indicadores).toContain("83.3%");
    expect(screen.getAllByTestId("grafico")).toHaveLength(2);
  });

  it("mostra a fila e os motivos de recusa", async () => {
    simularApi({ "GET /api/v1/paineis/negociacao": [200, PAINEL] });
    abrir();
    expect(await screen.findByText("C0007")).toBeInTheDocument();
    expect(screen.getByText("15.0%")).toBeInTheDocument();
    expect(screen.getByText("em 3 passos")).toBeInTheDocument();
    expect(screen.getByText("cliente pediu prazo")).toBeInTheDocument();
    expect(screen.getByText("EMP-7")).toBeInTheDocument();
    expect(screen.getByText("Preço combinado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "C0009" })).toBeInTheDocument();
    await userEvent.click(screen.getByText("C0007"));
    expect(await screen.findByText("ficha aberta")).toBeInTheDocument();
  });

  it("sem nada em aberto nem decidido, diz isso", async () => {
    simularApi({ "GET /api/v1/paineis/negociacao": [200, {
      etapas: PAINEL.etapas.map((e) => ({ ...e, contratos: 0, ganho_mensal: "0.00" })),
      taxa_de_aceite_pct: null, calendario: [], motivos_de_recusa: [], fila: [], movimentacoes: [],
    }] });
    abrir();
    expect(await screen.findByText("Nada em negociação agora.")).toBeInTheDocument();
    expect(screen.getByText("Nenhum reajuste em aberto.")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma recomendação recusada.")).toBeInTheDocument();
    expect(screen.getAllByTestId("grafico")).toHaveLength(1);
  });

  it("erro do servidor não aparece como fila vazia", async () => {
    simularApi({ "GET /api/v1/paineis/negociacao": [500] });
    abrir();
    expect(await screen.findByRole("alert")).toHaveTextContent("negociação");
  });

  it("aprovador exporta as aprovadas", async () => {
    definirAcesso(tokenFalso({ roles: ["aprovar"], mfa: true }));
    simularApi({ "GET /api/v1/paineis/negociacao": [200, PAINEL], "POST /api/v1/exportacoes": [200, { lote_id: "l1" }] });
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Exportar aprovadas" }));
    expect(await screen.findByText(/Exportação solicitada/)).toBeInTheDocument();
  });

  it("registrar negociação pela tela pede o contrato", async () => {
    simularApi({ "GET /api/v1/paineis/negociacao": [200, PAINEL], "GET /api/v1/clientes": [200, []] });
    renderizar(<ProvedorDeCompetencia><Negociacao /></ProvedorDeCompetencia>);
    await userEvent.click(await screen.findByRole("button", { name: "Registrar negociação" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Registrar" }));
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent("Escolha o contrato");
  });
});

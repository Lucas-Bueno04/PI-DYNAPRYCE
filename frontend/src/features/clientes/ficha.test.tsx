import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProvedorDeCompetencia } from "../../app/competencia";
import { definirAcesso } from "../../shared/api/sessao";
import { renderizar, simularApi, texto, tokenFalso } from "../../test/apoio";
import { Ficha } from "./Ficha";

vi.mock("echarts-for-react", () => ({ default: () => <div data-testid="grafico" /> }));

const FICHA = {
  cliente: {
    contrato_id: "C0007", regime: "LP", empresas: 2, preco_vigente: "437.00", preco_alvo: "614.27", defasagem_pct: "-28.9",
    cobrado: "437.00", mes_reajuste: 3, provisorio: false, kappa: "1", recomendacao: "pendente",
  },
  empresas: [
    { id: "E1", regime: "LP", principal: true, desde: "2020-01" },
    { id: "E2", regime: "SN", principal: false, desde: "2024-05" },
  ],
  horas_por_departamento: { fiscal: "2.785", contabil: "2.483", folha: "0.667" },
  meses: 12,
  historico: [{ competencia: "2025-12", preco_alvo: "614.27", cobrado: "437.00" }],
  movimentacoes: [{ contrato_id: "C0007", tipo: "tentativa", preco_anterior: "437.00", preco_novo: "520.00", variacao_pct: "19.0", observacao: "achou caro", registrada_em: "2027-01-10T12:00:00Z" }],
  recomendacoes: [{ id: "r1", competencia: "2025-12", efeito: "2026-03", estado: "pendente", preco_vigente: "437.00", preco_proposto: "502.55" }],
};

function abrir() {
  return renderizar(
    <ProvedorDeCompetencia>
      <Routes><Route path="/clientes/:contratoId" element={<Ficha />} /></Routes>
    </ProvedorDeCompetencia>,
    "/clientes/C0007",
  );
}

beforeEach(() => {
  definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
});

describe("ficha do cliente", () => {
  it("mostra preço, esforço por departamento, empresas e recomendações", async () => {
    const pedidos = simularApi({ "GET /api/v1/clientes/C0007": [200, FICHA] });
    abrir();
    expect(await screen.findByText("Contrato C0007")).toBeInTheDocument();
    expect(screen.getByText("5,94")).toBeInTheDocument();
    expect(screen.getByText("Média de 12 meses")).toBeInTheDocument();
    expect(screen.getByText("2,785 h")).toBeInTheDocument();
    expect(screen.getByText("principal")).toBeInTheDocument();
    expect(screen.getByText("E2")).toBeInTheDocument();
    expect(texto(screen.getByText(/502,55/).textContent)).toBe("R$ 502,55");
    expect(screen.getByTestId("grafico")).toBeInTheDocument();
    expect(pedidos[0]?.consulta.get("competencia")).toMatch(/^\d{4}-\d{2}$/);
  });

  it("contrato sem recálculo avisa que não há esforço medido", async () => {
    simularApi({ "GET /api/v1/clientes/C0007": [200, { ...FICHA, horas_por_departamento: {}, meses: null, recomendacoes: [] }] });
    abrir();
    expect(await screen.findByText("Ainda não há esforço medido para este contrato.")).toBeInTheDocument();
    expect(screen.getByText("Sem recálculo nesta competência")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma recomendação para este contrato.")).toBeInTheDocument();
  });

  it("contrato inexistente mostra o erro", async () => {
    simularApi({ "GET /api/v1/clientes/C0007": [404, { detail: "contrato" }] });
    abrir();
    expect(await screen.findByRole("alert")).toHaveTextContent("ficha do contrato");
  });

  it("mostra o histórico de negociação", async () => {
    simularApi({ "GET /api/v1/clientes/C0007": [200, FICHA] });
    abrir();
    expect(await screen.findByText("achou caro")).toBeInTheDocument();
    expect(screen.getByText("Sem sucesso")).toBeInTheDocument();
    expect(screen.getByText("19.0%")).toBeInTheDocument();
  });

  it("aprovador registra o novo valor combinado", async () => {
    definirAcesso(tokenFalso({ roles: ["aprovar"], mfa: true }));
    const pedidos = simularApi({
      "GET /api/v1/clientes/C0007": [200, FICHA],
      "GET /api/v1/clientes": [200, [FICHA.cliente]],
      "POST /api/v1/contratos/C0007/preco": [204],
    });
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Registrar negociação" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.type(within(dialogo).getByLabelText("Novo valor"), "1.480,50");
    await userEvent.type(within(dialogo).getByLabelText("Motivo"), "acordo");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Registrar" }));
    await waitFor(() => expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({ preco: "1480.50", motivo: "acordo" }));
  });

  it("quem não aprova só registra tentativa sem sucesso", async () => {
    const pedidos = simularApi({
      "GET /api/v1/clientes/C0007": [200, FICHA],
      "GET /api/v1/clientes": [200, [FICHA.cliente]],
      "POST /api/v1/contratos/C0007/tentativas": [204],
    });
    abrir();
    await userEvent.click(await screen.findByRole("button", { name: "Registrar negociação" }));
    const dialogo = await screen.findByRole("dialog");
    expect(dialogo).toHaveTextContent("exige um usuário aprovador");
    await userEvent.type(within(dialogo).getByLabelText("Valor proposto"), "1.250");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Registrar" }));
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent("Informe o valor");
    await userEvent.clear(within(dialogo).getByLabelText("Valor proposto"));
    await userEvent.type(within(dialogo).getByLabelText("Valor proposto"), "500");
    await userEvent.type(within(dialogo).getByLabelText("O que o cliente respondeu"), "vai pensar");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Registrar" }));
    await waitFor(() => expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({ preco_proposto: "500", observacao: "vai pensar" }));
  });
});

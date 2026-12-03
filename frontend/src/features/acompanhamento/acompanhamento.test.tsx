import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ProvedorDeCompetencia } from "../../app/competencia";
import { definirAcesso } from "../../shared/api/sessao";
import { renderizar, simularApi, tokenFalso } from "../../test/apoio";
import { Acompanhamento } from "./Acompanhamento";

const DIVERGENCIA = { id: "d1", contrato_id: "C0001", competencia: "2025-12", aprovado: "500.00", cobrado: "450.00", situacao: "aberta", justificativa: "" };

function tela() {
  renderizar(<ProvedorDeCompetencia><Acompanhamento /></ProvedorDeCompetencia>);
}

describe("acompanhamento", () => {
  it("aprovador vê as ações de uma divergência aberta", async () => {
    definirAcesso(tokenFalso({ roles: ["aprovar"], mfa: true }));
    simularApi({ "GET /api/v1/divergencias": [200, [DIVERGENCIA]] });
    tela();
    expect(await screen.findByText("C0001")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Justificar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resolver" })).toBeInTheDocument();
  });

  it("resolve a divergência e recarrega a lista", async () => {
    definirAcesso(tokenFalso({ roles: ["aprovar"], mfa: true }));
    const pedidos = simularApi({ "GET /api/v1/divergencias": [200, [DIVERGENCIA]], "POST /api/v1/divergencias/d1/resolucao": [204] });
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Resolver" }));
    await waitFor(() => expect(pedidos.filter((p) => p.metodo === "GET")).toHaveLength(2));
    expect(pedidos.some((p) => p.metodo === "POST" && p.caminho === "/api/v1/divergencias/d1/resolucao")).toBe(true);
  });

  it("falha ao resolver avisa e não recarrega a lista", async () => {
    definirAcesso(tokenFalso({ roles: ["aprovar"], mfa: true }));
    const pedidos = simularApi({ "GET /api/v1/divergencias": [200, [DIVERGENCIA]], "POST /api/v1/divergencias/d1/resolucao": [500] });
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Resolver" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha ao resolver");
    expect(pedidos.filter((p) => p.metodo === "GET")).toHaveLength(1);
  });

  it("justifica a divergência com o texto informado", async () => {
    definirAcesso(tokenFalso({ roles: ["aprovar"], mfa: true }));
    const pedidos = simularApi({ "GET /api/v1/divergencias": [200, [DIVERGENCIA]], "POST /api/v1/divergencias/d1/justificativa": [204] });
    tela();
    await userEvent.click(await screen.findByRole("button", { name: "Justificar" }));
    await userEvent.type(screen.getByLabelText("Justificativa"), "desconto combinado");
    await userEvent.click(screen.getByRole("button", { name: "Registrar" }));
    await waitFor(() => expect(pedidos.find((p) => p.caminho.endsWith("/justificativa"))?.corpo).toEqual({ texto: "desconto combinado" }));
  });

  it("analista só consulta: não vê as ações", async () => {
    definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
    simularApi({ "GET /api/v1/divergencias": [200, [DIVERGENCIA]] });
    tela();
    await screen.findByText("C0001");
    expect(screen.queryByRole("button", { name: "Resolver" })).not.toBeInTheDocument();
  });

  it("mostra os alertas abertos em linguagem do usuário", async () => {
    definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
    simularApi({
      "GET /api/v1/divergencias": [200, []],
      "GET /api/v1/alertas": [200, [{ tipo: "indice_ausente", referencia: "2025-12", criado_em: "2026-11-16T12:00:00Z" }]],
    });
    tela();
    await userEvent.click(await screen.findByRole("tab", { name: "Alertas" }));
    expect(await screen.findByText("Índice de inflação ausente na janela")).toBeInTheDocument();
  });

  it("erro do servidor nas divergências não aparece como lista vazia", async () => {
    definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
    simularApi({ "GET /api/v1/divergencias": [500] });
    tela();
    expect(await screen.findByRole("alert")).toHaveTextContent("divergências");
    expect(screen.queryByText("Nenhuma divergência registrada.")).not.toBeInTheDocument();
  });

  it("erro do servidor nos alertas não aparece como lista vazia", async () => {
    definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
    simularApi({ "GET /api/v1/divergencias": [200, []], "GET /api/v1/alertas": [500] });
    tela();
    await userEvent.click(await screen.findByRole("tab", { name: "Alertas" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("alertas");
    expect(screen.queryByText("Sem alertas abertos.")).not.toBeInTheDocument();
  });

  it("erro do servidor nas pendências não aparece como lista vazia", async () => {
    definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
    simularApi({ "GET /api/v1/divergencias": [200, []], "GET /api/v1/vinculos/pendencias": [500] });
    tela();
    await userEvent.click(await screen.findByRole("tab", { name: "Vínculos" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("pendências");
    expect(screen.queryByText(/Nenhuma pendência/)).not.toBeInTheDocument();
  });

  it("lista as empresas sem vínculo na competência escolhida", async () => {
    localStorage.setItem("dynaprice.competencia", "2026-03");
    definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
    const pedidos = simularApi({ "GET /api/v1/divergencias": [200, []], "GET /api/v1/vinculos/pendencias": [200, ["P123"]] });
    tela();
    await userEvent.click(await screen.findByRole("tab", { name: "Vínculos" }));
    expect(await screen.findByText("P123")).toBeInTheDocument();
    expect(pedidos.find((p) => p.caminho.endsWith("/pendencias"))?.consulta.get("competencia")).toBe("2026-03");
    localStorage.clear();
  });

  it("vincula a empresa pendente a um contrato", async () => {
    localStorage.setItem("dynaprice.competencia", "2026-03");
    definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
    const pedidos = simularApi({
      "GET /api/v1/divergencias": [200, []],
      "GET /api/v1/vinculos/pendencias": [200, ["P123"]],
      "GET /api/v1/clientes": [200, [{ contrato_id: "C0007", regime: "LP" }]],
      "POST /api/v1/vinculos": [204],
    });
    tela();
    await userEvent.click(await screen.findByRole("tab", { name: "Vínculos" }));
    await userEvent.click(await screen.findByRole("button", { name: "Vincular" }));
    await userEvent.click(await screen.findByPlaceholderText("Busque pelo código"));
    await userEvent.click(await screen.findByRole("option", { name: "C0007 · LP" }));
    await userEvent.click(screen.getByRole("checkbox", { name: /empresa principal/ }));
    await userEvent.click(screen.getAllByRole("button", { name: "Vincular" }).at(-1)!);
    await waitFor(() => expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toEqual({
      empresa_id: "P123", contrato_id: "C0007", desde: "2026-03", principal: true,
    }));
    localStorage.clear();
  });

  it("vincular sem escolher o contrato avisa e não envia", async () => {
    definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
    const pedidos = simularApi({
      "GET /api/v1/divergencias": [200, []],
      "GET /api/v1/vinculos/pendencias": [200, ["P123"]],
      "GET /api/v1/clientes": [200, []],
    });
    tela();
    await userEvent.click(await screen.findByRole("tab", { name: "Vínculos" }));
    await userEvent.click(await screen.findByRole("button", { name: "Vincular" }));
    await userEvent.click(screen.getAllByRole("button", { name: "Vincular" }).at(-1)!);
    expect(await screen.findByText("Escolha o contrato.")).toBeInTheDocument();
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
  });

  it("aprovador sem papel de analista não vê o botão de vincular", async () => {
    definirAcesso(tokenFalso({ roles: ["aprovar"], mfa: true }));
    simularApi({ "GET /api/v1/divergencias": [200, []], "GET /api/v1/vinculos/pendencias": [200, ["P123"]] });
    tela();
    await userEvent.click(await screen.findByRole("tab", { name: "Vínculos" }));
    expect(await screen.findByText("P123")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Vincular" })).not.toBeInTheDocument();
  });
});

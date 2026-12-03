import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";
import { ProvedorDeCompetencia } from "../../app/competencia";
import { definirAcesso } from "../../shared/api/sessao";
import { renderizar, simularApi, tokenFalso } from "../../test/apoio";
import { Clientes } from "./Clientes";

const base = { empresas: 1, cobrado: "400.00", mes_reajuste: 3, provisorio: false, kappa: "1", recomendacao: null };
const LISTA = [
  { ...base, contrato_id: "C0001", regime: "SN", preco_vigente: "400.00", preco_alvo: "500.00", defasagem_pct: "-20.0" },
  { ...base, contrato_id: "C0002", regime: "LP", preco_vigente: "500.00", preco_alvo: "500.00", defasagem_pct: "0.0" },
  { ...base, contrato_id: "C0003", regime: "LP", preco_vigente: "300.00", preco_alvo: null, defasagem_pct: null },
];

beforeEach(() => {
  definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
});

describe("clientes", () => {
  it("lista os contratos com a situação frente ao alvo", async () => {
    simularApi({ "GET /api/v1/clientes": [200, LISTA] });
    renderizar(<ProvedorDeCompetencia><Clientes /></ProvedorDeCompetencia>);
    expect(await screen.findByText("C0001")).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /C0001/ })).toHaveTextContent("Muito abaixo");
    expect(screen.getByRole("row", { name: /C0002/ })).toHaveTextContent("No alvo");
    expect(screen.getByRole("row", { name: /C0003/ })).toHaveTextContent("Sem alvo");
  });

  it("busca pelo código do contrato", async () => {
    simularApi({ "GET /api/v1/clientes": [200, LISTA] });
    renderizar(<ProvedorDeCompetencia><Clientes /></ProvedorDeCompetencia>);
    await screen.findByText("C0001");
    await userEvent.type(screen.getByLabelText("Buscar contrato"), "C0002");
    expect(screen.queryByText("C0001")).not.toBeInTheDocument();
    expect(screen.getByText("C0002")).toBeInTheDocument();
  });

  it("clicar na linha abre a ficha do contrato", async () => {
    simularApi({ "GET /api/v1/clientes": [200, LISTA] });
    renderizar(
      <ProvedorDeCompetencia>
        <Routes>
          <Route path="/" element={<Clientes />} />
          <Route path="/clientes/:contratoId" element={<p>ficha aberta</p>} />
        </Routes>
      </ProvedorDeCompetencia>,
    );
    await userEvent.click(await screen.findByText("C0001"));
    expect(await screen.findByText("ficha aberta")).toBeInTheDocument();
  });

  it("cadastra um cliente novo", async () => {
    const pedidos = simularApi({ "GET /api/v1/clientes": [200, LISTA], "POST /api/v1/contratos": [204] });
    renderizar(<ProvedorDeCompetencia><Clientes /></ProvedorDeCompetencia>);
    await userEvent.click(await screen.findByRole("button", { name: "Novo cliente" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.type(within(dialogo).getByLabelText("Código do contrato"), "C0501");
    await userEvent.type(within(dialogo).getByLabelText("Valor mensal"), "450,00");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cadastrar" }));
    await waitFor(() => expect(pedidos.find((p) => p.metodo === "POST")?.corpo).toMatchObject({
      contrato_id: "C0501", empresa_id: "E-C0501", regime: "SN", preco: "450.00", mes_reajuste: null,
    }));
  });

  it("recusa nome ou CNPJ no lugar do código e mostra o conflito da API", async () => {
    const pedidos = simularApi({ "GET /api/v1/clientes": [200, LISTA], "POST /api/v1/contratos": [409, { detail: "já existe contrato com esse código" }] });
    renderizar(<ProvedorDeCompetencia><Clientes /></ProvedorDeCompetencia>);
    await userEvent.click(await screen.findByRole("button", { name: "Novo cliente" }));
    const dialogo = await screen.findByRole("dialog");
    await userEvent.type(within(dialogo).getByLabelText("Código do contrato"), "12345678000195");
    await userEvent.type(within(dialogo).getByLabelText("Valor mensal"), "450");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cadastrar" }));
    expect(await within(dialogo).findByRole("alert")).toHaveTextContent("Não use nome nem CNPJ");
    expect(pedidos.some((p) => p.metodo === "POST")).toBe(false);
    await userEvent.clear(within(dialogo).getByLabelText("Código do contrato"));
    await userEvent.type(within(dialogo).getByLabelText("Código do contrato"), "C0001");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Cadastrar" }));
    await waitFor(() => expect(within(dialogo).getByRole("alert")).toHaveTextContent("já existe"));
  });
});

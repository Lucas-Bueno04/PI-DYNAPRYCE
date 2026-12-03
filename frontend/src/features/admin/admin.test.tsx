import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { definirAcesso } from "../../shared/api/sessao";
import { renderizar, simularApi, tokenFalso } from "../../test/apoio";
import { Administracao } from "./Administracao";

const CONECTOR = {
  tipo: "omie",
  parametros: {},
  dias_fechamento: 5,
  credencial_configurada: true,
};
const BASE = { "GET /api/v1/conectores": [200, [CONECTOR]] } as const;

beforeEach(() => {
  definirAcesso(tokenFalso({ roles: ["administrar"], mfa: true }));
});

function tela() {
  renderizar(<Administracao />);
}

describe("administração", () => {
  it("mostra conector configurado sem exibir segredo e testa a conexão", async () => {
    const pedidos = simularApi({
      ...BASE,
      "POST /api/v1/conectores/omie/teste": [200, { situacao: "ok", detalhe: "" }],
    });
    tela();
    const linha = (await screen.findByText("Omie")).closest("tr") as HTMLElement;
    expect(linha).toHaveTextContent("Credencial configurada");
    await userEvent.click(within(linha).getByRole("button", { name: "Testar conexão" }));
    expect(await within(linha).findByText("Conexão ok")).toBeInTheDocument();
    expect(pedidos.some((p) => p.caminho.endsWith("/teste"))).toBe(true);
  });

  it("mostra credencial recusada no teste", async () => {
    simularApi({
      ...BASE,
      "POST /api/v1/conectores/omie/teste": [200, { situacao: "credencial_invalida", detalhe: "" }],
    });
    tela();
    const linha = (await screen.findByText("Omie")).closest("tr") as HTMLElement;
    await userEvent.click(within(linha).getByRole("button", { name: "Testar conexão" }));
    expect(await within(linha).findByText("Credencial recusada")).toBeInTheDocument();
  });

  it("erro do servidor na lista de conectores mostra o alerta", async () => {
    simularApi({ "GET /api/v1/conectores": [500] });
    tela();
    expect(await screen.findByRole("alert")).toHaveTextContent("conectores");
  });
});

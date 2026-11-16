import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { definirAcesso } from "../../shared/api/sessao";
import { renderizar, simularApi, texto, tokenFalso } from "../../test/apoio";
import { Provisorios } from "./Provisorios";

const ITEM = { contrato_id: "P1", preco_vigente: "437.00", esforco: "614.27", diferenca: "177.27", meses: 6 };

beforeEach(() => {
  definirAcesso(tokenFalso({ roles: ["analisar"], mfa: false }));
});

describe("provisórios abaixo do esforço", () => {
  it("lista os contratos com a diferença e pede a competência de referência", async () => {
    const pedidos = simularApi({ "GET /api/v1/relatorios/provisorios": [200, [ITEM]] });
    renderizar(<Provisorios referencia="2027-01" />);
    const linha = await screen.findByRole("row", { name: /P1/ });
    expect(texto(linha.textContent)).toContain("R$ 437,00");
    expect(texto(linha.textContent)).toContain("R$ 614,27");
    expect(texto(linha.textContent)).toContain("R$ 177,27");
    expect(texto(screen.getByTestId("total").textContent)).toContain("R$ 177,27");
    expect(pedidos[0]?.caminho).toBe("/api/v1/relatorios/provisorios");
    expect(pedidos[0]?.consulta.get("competencia")).toBe("2027-01");
  });

  it("sem itens diz que nenhum provisório está abaixo do esforço", async () => {
    simularApi({ "GET /api/v1/relatorios/provisorios": [200, []] });
    renderizar(<Provisorios referencia="2027-01" />);
    expect(await screen.findByText("Nenhum provisório abaixo do esforço medido.")).toBeInTheDocument();
  });

  it("erro do servidor mostra o alerta, não a mensagem de lista vazia", async () => {
    simularApi({ "GET /api/v1/relatorios/provisorios": [500] });
    renderizar(<Provisorios referencia="2027-01" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("provisórios");
    expect(screen.queryByText("Nenhum provisório abaixo do esforço medido.")).not.toBeInTheDocument();
  });
});

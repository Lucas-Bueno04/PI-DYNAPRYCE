import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { definirAcesso } from "../../shared/api/sessao";
import { renderizar, simularApi, tokenFalso } from "../../test/apoio";
import { Usuarios } from "./Usuarios";

const USUARIO = { id: "u1", email: "ana@escritorio.com", papeis: ["analisar"], mfa_ativo: false, ativo: true };

beforeEach(() => {
  definirAcesso(tokenFalso({ roles: ["administrar"], mfa: true }));
});

describe("usuários", () => {
  it("lista os usuários com papéis e situação do MFA", async () => {
    simularApi({ "GET /api/v1/usuarios": [200, [USUARIO]] });
    renderizar(<Usuarios />);
    expect(await screen.findByText("ana@escritorio.com")).toBeInTheDocument();
    expect(screen.getByText("Pendente")).toBeInTheDocument();
  });

  it("cria um usuário com os papéis escolhidos", async () => {
    const pedidos = simularApi({ "GET /api/v1/usuarios": [200, [USUARIO]], "POST /api/v1/usuarios": [201, { ...USUARIO, id: "u2" }] });
    const usuario = userEvent.setup({ delay: null });
    renderizar(<Usuarios />);
    await screen.findByText("ana@escritorio.com");
    await usuario.type(screen.getByLabelText("E-mail"), "novo@escritorio.com");
    await usuario.type(screen.getByLabelText(/Senha inicial/), "senha-bem-longa-123");
    await usuario.click(screen.getByRole("button", { name: "Criar usuário" }));
    await waitFor(() => {
      const envio = pedidos.find((p) => p.metodo === "POST" && p.caminho === "/api/v1/usuarios");
      expect(envio?.corpo).toMatchObject({ email: "novo@escritorio.com", papeis: ["analisar"] });
    });
  });

  it("gera o link de redefinição de uso único", async () => {
    simularApi({ "GET /api/v1/usuarios": [200, [USUARIO]], "POST /api/v1/usuarios/u1/redefinicao": [200, { token: "abc123" }] });
    renderizar(<Usuarios />);
    await userEvent.click(await screen.findByRole("button", { name: "Gerar link" }));
    expect(await screen.findByText(/redefinir\?token=abc123/)).toBeInTheDocument();
  });

  it("erro do servidor na lista mostra o alerta, não uma tabela vazia", async () => {
    simularApi({ "GET /api/v1/usuarios": [500] });
    renderizar(<Usuarios />);
    expect(await screen.findByRole("alert")).toHaveTextContent("carregar os usuários");
  });

  it("desativa o usuário e recarrega a lista", async () => {
    const pedidos = simularApi({ "GET /api/v1/usuarios": [200, [USUARIO]], "DELETE /api/v1/usuarios/u1": [204] });
    renderizar(<Usuarios />);
    await userEvent.click(await screen.findByRole("button", { name: "Desativar" }));
    await waitFor(() => expect(pedidos.filter((p) => p.metodo === "GET")).toHaveLength(2));
  });

  it("falha ao desativar avisa e não recarrega a lista", async () => {
    const pedidos = simularApi({ "GET /api/v1/usuarios": [200, [USUARIO]], "DELETE /api/v1/usuarios/u1": [500] });
    renderizar(<Usuarios />);
    await userEvent.click(await screen.findByRole("button", { name: "Desativar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha ao desativar");
    expect(pedidos.filter((p) => p.metodo === "GET")).toHaveLength(1);
  });

  it("falha ao gerar o link avisa e não mostra link", async () => {
    simularApi({ "GET /api/v1/usuarios": [200, [USUARIO]], "POST /api/v1/usuarios/u1/redefinicao": [500] });
    renderizar(<Usuarios />);
    await userEvent.click(await screen.findByRole("button", { name: "Gerar link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha ao gerar o link");
    expect(screen.queryByText(/redefinir\?token/)).not.toBeInTheDocument();
  });
});

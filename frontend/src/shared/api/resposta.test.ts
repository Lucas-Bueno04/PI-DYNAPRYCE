import { describe, expect, it } from "vitest";
import { dadosOuErro } from "./resposta";

describe("dadosOuErro", () => {
  it("devolve os dados de uma resposta bem-sucedida", () => {
    expect(dadosOuErro({ data: [1, 2], response: new Response(null, { status: 200 }) })).toEqual([1, 2]);
  });

  it("aceita lista vazia como dado válido", () => {
    expect(dadosOuErro({ data: [], response: new Response(null, { status: 200 }) })).toEqual([]);
  });

  it("lança quando o status não é 2xx", () => {
    expect(() => dadosOuErro({ response: new Response(null, { status: 500 }) })).toThrow("500");
  });

  it("lança quando a resposta ok não traz corpo", () => {
    expect(() => dadosOuErro({ response: new Response(null, { status: 204 }) })).toThrow("204");
  });
});

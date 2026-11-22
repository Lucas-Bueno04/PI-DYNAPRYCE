import { queryOptions } from "@tanstack/react-query";
import { api } from "./cliente";
import { dadosOuErro } from "./resposta";

export const consultaDoPainel = (competencia: string) =>
  queryOptions({
    queryKey: ["painel", competencia],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/painel", { params: { query: { competencia } } })),
  });

export const consultaDasPoliticas = () =>
  queryOptions({
    queryKey: ["politicas"],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/politicas")),
  });

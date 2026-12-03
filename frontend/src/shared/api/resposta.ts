/** O openapi-fetch não lança em status não 2xx: sem isto, um erro do servidor vira "lista vazia". */
export function dadosOuErro<T>({ data, response }: { data?: T; response: Response }): T {
  if (!response.ok || data === undefined) throw new Error(`Falha na API (${response.status})`);
  return data;
}

export function detalheDoErro(erro: unknown, padrao: string): string {
  return (erro as { detail?: string } | undefined)?.detail ?? padrao;
}

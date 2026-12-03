import { Button, Modal, SegmentedControl, Select, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { dadosOuErro, detalheDoErro } from "../../shared/api/resposta";
import { useClaims } from "../../shared/api/sessao";
import { moeda, paraDecimal } from "../../shared/lib/formato";
import { Falha } from "../../shared/ui/Estados";

type Desfecho = "aceitou" | "recusou";

export function RegistrarNegociacao({ contratoId, aoFechar }: { contratoId?: string; aoFechar: () => void }) {
  const { competencia } = useCompetencia();
  const consultas = useQueryClient();
  const claims = useClaims();
  const podeAlterar = Boolean(claims?.mfa && claims.roles.includes("aprovar"));
  const [escolhido, setEscolhido] = useState<string | null>(contratoId ?? null);
  const [desfecho, setDesfecho] = useState<Desfecho>(podeAlterar ? "aceitou" : "recusou");
  const [valor, setValor] = useState("");
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const { data } = useQuery({
    queryKey: ["clientes", competencia],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/clientes", { params: { query: { competencia } } })),
  });
  const vigente = data?.find((c) => c.contrato_id === escolhido)?.preco_vigente;

  function enviar(contrato_id: string, preco: string) {
    const params = { path: { contrato_id } };
    if (desfecho === "aceitou") return api.POST("/api/v1/contratos/{contrato_id}/preco", { params, body: { preco, motivo: texto } });
    return api.POST("/api/v1/contratos/{contrato_id}/tentativas", { params, body: { preco_proposto: preco, observacao: texto } });
  }

  async function registrar() {
    const preco = paraDecimal(valor);
    if (!escolhido) return setErro("Escolha o contrato.");
    if (!preco) return setErro("Informe o valor, por exemplo 450,00.");
    if (!texto.trim()) return setErro("Escreva o que foi conversado.");
    const { response, error } = await enviar(escolhido, preco);
    if (!response.ok) return setErro(detalheDoErro(error, "Não foi possível registrar."));
    void consultas.invalidateQueries();
    aoFechar();
  }

  return (
    <Modal opened onClose={aoFechar} title={contratoId ? `Negociação · ${contratoId}` : "Registrar negociação"}>
      <Stack>
        {erro && <Falha>{erro}</Falha>}
        {!contratoId && (
          <Select label="Contrato" placeholder="Busque pelo código" searchable value={escolhido} onChange={setEscolhido}
            data={(data ?? []).map((c) => c.contrato_id)} />
        )}
        {vigente !== undefined && <Text size="sm" c="dimmed">Valor vigente: {moeda(vigente)}</Text>}
        <SegmentedControl value={desfecho} onChange={(v) => setDesfecho(v as Desfecho)}
          data={[{ value: "aceitou", label: "Cliente aceitou", disabled: !podeAlterar }, { value: "recusou", label: "Sem sucesso" }]} />
        {!podeAlterar && <Text size="sm" c="dimmed">Mudar o valor exige um usuário aprovador que entrou com TOTP.</Text>}
        <TextInput label={desfecho === "aceitou" ? "Novo valor" : "Valor proposto"} inputMode="decimal" value={valor}
          onChange={(e) => setValor(e.target.value)} />
        <Textarea label={desfecho === "aceitou" ? "Motivo" : "O que o cliente respondeu"} autosize minRows={2} value={texto}
          onChange={(e) => setTexto(e.target.value)} />
        <Button onClick={() => void registrar()}>Registrar</Button>
      </Stack>
    </Modal>
  );
}

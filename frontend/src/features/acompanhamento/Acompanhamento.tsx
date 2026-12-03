import { Badge, Button, Card, Checkbox, Modal, Select, Stack, Table, Tabs, Text, TextInput, Textarea } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { rotuloDaCompetencia, useCompetencia } from "../../app/competencia";
import { api } from "../../shared/api/cliente";
import { dadosOuErro } from "../../shared/api/resposta";
import { useClaims } from "../../shared/api/sessao";
import type { components } from "../../shared/api/esquema";
import { moeda } from "../../shared/lib/formato";
import { Cabecalho } from "../../shared/ui/Cabecalho";
import { Carregando, Falha } from "../../shared/ui/Estados";

type Divergencia = components["schemas"]["RespostaDivergencia"];

const COR: Record<string, string> = { aberta: "baixa", justificada: "yellow", resolvida: "alta" };
const TEXTO_DO_ALERTA: Record<string, string> = {
  indice_ausente: "Índice de inflação ausente na janela",
  recomendacao_nao_exportada: "Recomendação aprovada ainda não exportada",
};

function Divergencias() {
  const consultas = useQueryClient();
  const podeTratar = useClaims()?.roles.includes("aprovar") ?? false;
  const [alvo, setAlvo] = useState<Divergencia | null>(null);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const { data, isError, isLoading } = useQuery({
    queryKey: ["divergencias"],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/divergencias")),
  });
  const atualizar = () => void consultas.invalidateQueries({ queryKey: ["divergencias"] });

  async function justificar() {
    if (!alvo) return;
    const { response } = await api.POST("/api/v1/divergencias/{divergencia_id}/justificativa", {
      params: { path: { divergencia_id: alvo.id } }, body: { texto },
    });
    if (!response.ok) return setErro("Não foi possível registrar a justificativa.");
    setAlvo(null); setTexto(""); setErro(null); atualizar();
  }
  async function resolver(d: Divergencia) {
    setErro(null);
    const { response } = await api.POST("/api/v1/divergencias/{divergencia_id}/resolucao", { params: { path: { divergencia_id: d.id } } });
    if (!response.ok) return setErro("Falha ao resolver a divergência.");
    atualizar();
  }
  function abrirJustificativa(d: Divergencia) {
    setErro(null);
    setAlvo(d);
  }

  if (isLoading) return <Carregando />;
  if (isError || !data) return <Falha>Não foi possível carregar as divergências.</Falha>;
  return (
    <Stack>
      {alvo === null && erro && <Falha>{erro}</Falha>}
      <Card p={0}>
        <Table.ScrollContainer minWidth={700}>
          <Table>
            <Table.Thead><Table.Tr><Table.Th>Contrato</Table.Th><Table.Th>Competência</Table.Th><Table.Th ta="right">Aprovado</Table.Th><Table.Th ta="right">Cobrado</Table.Th><Table.Th>Situação</Table.Th><Table.Th /></Table.Tr></Table.Thead>
            <Table.Tbody>
              {data.map((d) => (
                <Table.Tr key={d.id}>
                  <Table.Td fw={600}>{d.contrato_id}</Table.Td><Table.Td>{rotuloDaCompetencia(d.competencia)}</Table.Td>
                  <Table.Td ta="right">{moeda(d.aprovado)}</Table.Td><Table.Td ta="right">{moeda(d.cobrado)}</Table.Td>
                  <Table.Td><Badge variant="light" tt="capitalize" color={COR[d.situacao] ?? "gray"}>{d.situacao}</Badge></Table.Td>
                  <Table.Td>
                    {podeTratar && d.situacao === "aberta" && <Button size="xs" variant="default" onClick={() => abrirJustificativa(d)}>Justificar</Button>}
                    {podeTratar && d.situacao !== "resolvida" && <Button size="xs" ml="xs" onClick={() => void resolver(d)}>Resolver</Button>}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
        {data.length === 0 && <Text className="vazio-tabela">Nenhuma divergência registrada.</Text>}
      </Card>
      <Modal opened={alvo !== null} onClose={() => setAlvo(null)} title={`Justificar ${alvo?.contrato_id ?? ""}`}>
        <Stack>
          {erro && <Falha>{erro}</Falha>}
          <Textarea label="Justificativa" autosize minRows={3} value={texto} onChange={(e) => setTexto(e.target.value)} />
          <Button onClick={() => void justificar()}>Registrar</Button>
        </Stack>
      </Modal>
    </Stack>
  );
}

function Alertas() {
  const { data, isError, isLoading } = useQuery({
    queryKey: ["alertas"],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/alertas")),
  });
  if (isLoading) return <Carregando />;
  if (isError || !data) return <Falha>Não foi possível carregar os alertas.</Falha>;
  return (
    <Card p={0}>
      <Table>
        <Table.Thead><Table.Tr><Table.Th>Alerta</Table.Th><Table.Th>Referência</Table.Th><Table.Th>Quando</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {data.map((a) => (
            <Table.Tr key={`${a.tipo}${a.referencia}${a.criado_em}`}>
              <Table.Td>{TEXTO_DO_ALERTA[a.tipo] ?? a.tipo}</Table.Td><Table.Td>{a.referencia}</Table.Td>
              <Table.Td>{new Date(a.criado_em).toLocaleString("pt-BR")}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {data.length === 0 && <Text className="vazio-tabela">Sem alertas abertos.</Text>}
    </Card>
  );
}

const PAPEIS_QUE_VINCULAM = ["analisar", "administrar"];

function Vincular({ empresa, aoFechar }: { empresa: string | null; aoFechar: () => void }) {
  const { competencia } = useCompetencia();
  const consultas = useQueryClient();
  const [contrato, setContrato] = useState<string | null>(null);
  const [desde, setDesde] = useState(competencia);
  const [principal, setPrincipal] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const { data } = useQuery({
    queryKey: ["clientes", competencia],
    queryFn: async () => dadosOuErro(await api.GET("/api/v1/clientes", { params: { query: { competencia } } })),
    enabled: empresa !== null,
  });

  async function vincular() {
    if (!empresa || !contrato) return setErro("Escolha o contrato.");
    const { response } = await api.POST("/api/v1/vinculos", {
      body: { empresa_id: empresa, contrato_id: contrato, desde, principal },
    });
    if (!response.ok) return setErro("Não foi possível vincular. Confira a competência (AAAA-MM).");
    void consultas.invalidateQueries({ queryKey: ["pendencias"] });
    setContrato(null); setPrincipal(false); setErro(null);
    aoFechar();
  }

  return (
    <Modal opened={empresa !== null} onClose={aoFechar} title={`Vincular ${empresa ?? ""} a um contrato`}>
      <Stack>
        {erro && <Falha>{erro}</Falha>}
        <Select label="Contrato" placeholder="Busque pelo código" searchable value={contrato} onChange={setContrato}
          data={(data ?? []).map((c) => ({ value: c.contrato_id, label: `${c.contrato_id} · ${c.regime ?? "sem regime"}` }))} />
        <TextInput label="Vinculada desde" description="Competência no formato AAAA-MM" value={desde} onChange={(e) => setDesde(e.target.value)} />
        <Checkbox label="É a empresa principal do contrato (define o regime)" checked={principal} onChange={(e) => setPrincipal(e.currentTarget.checked)} />
        <Button onClick={() => void vincular()}>Vincular</Button>
      </Stack>
    </Modal>
  );
}

function Pendencias() {
  const { competencia } = useCompetencia();
  const podeVincular = useClaims()?.roles.some((papel) => PAPEIS_QUE_VINCULAM.includes(papel)) ?? false;
  const [empresa, setEmpresa] = useState<string | null>(null);
  const { data, isError, isLoading } = useQuery({
    queryKey: ["pendencias", competencia],
    queryFn: async () =>
      dadosOuErro(await api.GET("/api/v1/vinculos/pendencias", { params: { query: { competencia } } })),
  });
  if (isLoading) return <Carregando />;
  if (isError || !data) return <Falha>Não foi possível carregar as pendências.</Falha>;
  return (
    <Card p={0}>
      <Text fw={600} p="md">Empresas com movimento e sem contrato em {rotuloDaCompetencia(competencia)}</Text>
      <Table>
        <Table.Tbody>
          {data.map((p) => (
            <Table.Tr key={p}>
              <Table.Td fw={600}>{p}</Table.Td>
              <Table.Td ta="right">{podeVincular && <Button size="xs" onClick={() => setEmpresa(p)}>Vincular</Button>}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {data.length === 0 && <Text className="vazio-tabela">Nenhuma pendência. Toda empresa com movimento tem contrato.</Text>}
      <Vincular empresa={empresa} aoFechar={() => setEmpresa(null)} />
    </Card>
  );
}

export function Acompanhamento() {
  return (
    <Stack gap="lg">
      <Cabecalho titulo="Acompanhamento" descricao="O que escapou do combinado: cobranças diferentes do aprovado, alertas do sistema e empresas que ainda não pertencem a um contrato." />
      <Tabs defaultValue="divergencias" keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="divergencias">Divergências</Tabs.Tab>
          <Tabs.Tab value="alertas">Alertas</Tabs.Tab>
          <Tabs.Tab value="pendencias">Vínculos</Tabs.Tab>
        </Tabs.List>
        <Tabs.Panel value="divergencias" pt="md"><Divergencias /></Tabs.Panel>
        <Tabs.Panel value="alertas" pt="md"><Alertas /></Tabs.Panel>
        <Tabs.Panel value="pendencias" pt="md"><Pendencias /></Tabs.Panel>
      </Tabs>
    </Stack>
  );
}

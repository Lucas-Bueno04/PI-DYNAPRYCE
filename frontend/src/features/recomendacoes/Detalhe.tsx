import { Button, Divider, Group, Modal, SimpleGrid, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { useState } from "react";
import type { components } from "../../shared/api/esquema";
import { api } from "../../shared/api/cliente";
import { useClaims } from "../../shared/api/sessao";
import { moeda, numero } from "../../shared/lib/formato";
import { Campo } from "../../shared/ui/Campo";
import { Falha } from "../../shared/ui/Estados";

type Recomendacao = components["schemas"]["RespostaRecomendacao"];
interface Decomposicao {
  preco_alvo?: string;
  nivel_informacao?: number;
  horas_padrao?: string | null;
  horas_por_departamento?: Record<string, string>;
  regime?: string;
  tarifa?: string;
  piso?: string;
  kappa?: string;
}
type Decisao = components["schemas"]["CorpoDecisao"];

const DEPARTAMENTO: Record<string, string> = { contabil: "contábil" };

interface Propriedades {
  item: Recomendacao;
  aoFechar: () => void;
  aoDecidir: () => void;
}

export function Detalhe({ item, aoFechar, aoDecidir }: Propriedades) {
  const claims = useClaims();
  const [erro, setErro] = useState<string | null>(null);
  const [kappa, setKappa] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [motivo, setMotivo] = useState("");
  const d = item.decomposicao as Decomposicao;

  async function decidir(corpo: Omit<Decisao, "versao">) {
    setErro(null);
    if (!claims?.mfa) {
      setErro("Sua sessão não tem TOTP verificado. Saia e entre de novo com o código.");
      return;
    }
    const { response } = await api.POST("/api/v1/recomendacoes/{recomendacao_id}/decisao", {
      params: { path: { recomendacao_id: item.id } },
      body: { versao: item.versao, ...corpo } as Decisao,
    });
    if (response.ok) return aoDecidir();
    setErro(response.status === 409 ? "A recomendação mudou desde a leitura. Atualize a fila." : "Não foi possível registrar a decisão.");
  }

  function rejeitar() {
    if (!motivo.trim()) return setErro("Informe o motivo da rejeição.");
    void decidir({ acao: "rejeitar", motivo } as Omit<Decisao, "versao">);
  }

  return (
    <Modal opened onClose={aoFechar} title={`Contrato ${item.contrato_id}`} size="lg">
      <Stack gap="lg">
        {erro && <Falha>{erro}</Falha>}
        <div>
          <Group gap="sm" align="baseline">
            <Text c="dimmed">{moeda(item.preco_vigente)}</Text>
            <Text c="dimmed" aria-hidden="true">→</Text>
            <Text className="indicador">{moeda(item.preco_proposto)}</Text>
          </Group>
          <Text size="sm" c="dimmed" mt={4}>
            Trajetória até o alvo: {item.trajetoria.map((p) => moeda(p)).join(" → ")}
          </Text>
        </div>
        <div>
          <Text className="secao-titulo" mb="xs">De onde vem o preço</Text>
          <SimpleGrid cols={{ base: 2, sm: 3 }} spacing="md" verticalSpacing="sm">
            <Campo rotulo="Preço-alvo" valor={moeda(d.preco_alvo)} />
            <Campo rotulo="Informação" valor={`Nível ${d.nivel_informacao}`} />
            <Campo rotulo="Regime e piso" valor={`${d.regime} · ${moeda(d.piso)}`} />
            <Campo rotulo="Horas-padrão" valor={numero(d.horas_padrao)} />
            {Object.entries(d.horas_por_departamento ?? {}).map(([departamento, horas]) => (
              <Campo key={departamento} rotulo={`Horas · ${DEPARTAMENTO[departamento] ?? departamento}`} valor={numero(horas)} />
            ))}
            <Campo rotulo="τ" valor={numero(d.tarifa)} />
            <Campo rotulo="κ" valor={numero(d.kappa)} />
          </SimpleGrid>
        </div>
        <Divider label="Decisão" labelPosition="left" />
        <Button onClick={() => void decidir({ acao: "aprovar" } as Omit<Decisao, "versao">)}>Aprovar</Button>
        <SimpleGrid cols={{ base: 1, xs: 3 }} style={{ alignItems: "end" }}>
          <TextInput label="Novo κ" value={kappa} onChange={(e) => setKappa(e.target.value)} />
          <TextInput label="Justificativa" value={justificativa} onChange={(e) => setJustificativa(e.target.value)} />
          <Button variant="default" onClick={() => void decidir({ acao: "ajustar", kappa, justificativa } as Omit<Decisao, "versao">)}>Ajustar κ</Button>
        </SimpleGrid>
        <SimpleGrid cols={{ base: 1, xs: 2 }} style={{ alignItems: "end" }}>
          <Textarea label="Motivo" autosize minRows={1} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
          <Button color="carimbo" variant="light" onClick={rejeitar}>Rejeitar</Button>
        </SimpleGrid>
      </Stack>
    </Modal>
  );
}

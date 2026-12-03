import { zodResolver } from "@hookform/resolvers/zod";
import { Badge, Button, Card, Group, NativeSelect, SimpleGrid, Stack, Text, TextInput, Title } from "@mantine/core";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { api } from "../../shared/api/cliente";
import { moeda, percentual } from "../../shared/lib/formato";
import { Falha } from "../../shared/ui/Estados";
import { Kpi } from "../../shared/ui/Kpi";

const REGIMES = [
  { value: "MEI", label: "MEI" },
  { value: "SN", label: "Simples Nacional" },
  { value: "LP", label: "Lucro Presumido" },
  { value: "LR", label: "Lucro Real" },
];

const esquema = z
  .object({
    regime: z.enum(["MEI", "SN", "LP", "LR"], { error: "Informe o regime tributário" }),
    meses: z.string().regex(/^\d{1,3}$/, "Informe um número inteiro de meses"),
    horas: z.string(),
    kappa: z.string(),
  })
  .superRefine((v, ctx) => {
    if (Number(v.meses) > 0 && v.horas.trim() === "") {
      ctx.addIssue({ code: "custom", path: ["horas"], message: "Informe as horas-padrão mensais" });
    }
  });
type Campos = z.infer<typeof esquema>;

interface Decomposicao {
  piso: string;
  base_propria: string | null;
  credibilidade_z: string;
  kappa: string;
  motivo: string;
}
interface Resultado {
  preco: string;
  politica_versao: number;
  provisorio: boolean;
  decomposicao: Decomposicao;
}

function corpoDoPedido(v: Campos) {
  const horas = v.horas.trim();
  const kappa = v.kappa.trim();
  return {
    regime: v.regime,
    meses: Number(v.meses),
    ...(horas ? { horas_padrao: horas } : {}),
    ...(kappa ? { kappa } : {}),
  };
}

function mensagemDeErro(status: number): string {
  if (status === 409) return "Não há política publicada. Publique uma política antes de cotar.";
  return "A cotação foi recusada. Confira o regime, os meses, as horas e o κ.";
}

function Painel({ resultado }: { resultado: Resultado }) {
  const d = resultado.decomposicao;
  return (
    <Card data-testid="cotacao">
      <Group gap="sm" align="baseline">
        <Text className="indicador">{moeda(resultado.preco)}</Text>
        <Badge variant="light" color={resultado.provisorio ? "yellow" : "musgo"}>
          {resultado.provisorio ? "Provisório" : "Definitivo"}
        </Badge>
        <Text size="sm" c="dimmed">política v{resultado.politica_versao}</Text>
      </Group>
      <Text mt="sm">{d.motivo}</Text>
      <SimpleGrid className="livro" cols={{ base: 2, sm: 4 }} mt="lg">
        <Kpi rotulo="Piso do regime" valor={moeda(d.piso)} />
        <Kpi rotulo="Base pelo esforço" valor={moeda(d.base_propria)} />
        <Kpi rotulo="Credibilidade Z" valor={percentual(d.credibilidade_z)} />
        <Kpi rotulo="κ" valor={d.kappa} />
      </SimpleGrid>
    </Card>
  );
}

export function Cotacao() {
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const { register, handleSubmit, formState } = useForm<Campos>({
    resolver: zodResolver(esquema),
    defaultValues: { meses: "0", horas: "", kappa: "" },
  });
  const erros = formState.errors;

  async function cotar(valores: Campos) {
    setErro(null);
    setResultado(null);
    const { data, response } = await api.POST("/api/v1/cotacoes", { body: corpoDoPedido(valores) });
    if (!data) return setErro(mensagemDeErro(response.status));
    setResultado(data as unknown as Resultado);
  }

  return (
    <Stack gap="lg">
      <div>
        <Title order={2}>Cotação</Title>
        <Text c="dimmed">Preço de entrada para um cliente novo, pela política publicada.</Text>
      </div>
      <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
      <Card component="form" onSubmit={(e) => void handleSubmit(cotar)(e)} noValidate>
        <Stack>
          <NativeSelect
            label="Regime tributário"
            data={[{ value: "", label: "Selecione" }, ...REGIMES]}
            error={erros.regime?.message}
            {...register("regime")}
          />
          <TextInput label="Meses de histórico" inputMode="numeric" error={erros.meses?.message} {...register("meses")} />
          <TextInput label="Horas-padrão mensais" inputMode="decimal" error={erros.horas?.message} {...register("horas")} />
          <TextInput label="κ (opcional)" inputMode="decimal" error={erros.kappa?.message} {...register("kappa")} />
          <Button type="submit">Cotar</Button>
        </Stack>
      </Card>
      <Stack>
        {erro && <Falha>{erro}</Falha>}
        {resultado && <Painel resultado={resultado} />}
        {!erro && !resultado && (
          <div className="vazio">O preço proposto aparece aqui, com o piso, a base pelo esforço e o κ que levaram a ele.</div>
        )}
      </Stack>
      </SimpleGrid>
    </Stack>
  );
}

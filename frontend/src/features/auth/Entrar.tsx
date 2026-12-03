import { zodResolver } from "@hookform/resolvers/zod";
import { Anchor, Box, Button, Code, List, PasswordInput, Stack, Text, TextInput, Title } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useLocation, useNavigate } from "react-router";
import { z } from "zod";
import { api } from "../../shared/api/cliente";
import { definirAcesso } from "../../shared/api/sessao";
import { Falha } from "../../shared/ui/Estados";
import { TelaDeEntrada } from "./TelaDeEntrada";

const esquema = z.object({ email: z.string().min(1), senha: z.string().min(1) });
type Credenciais = z.infer<typeof esquema>;

type Etapa =
  | { nome: "senha" }
  | { nome: "totp"; desafio: string }
  | { nome: "cadastro"; desafio: string; segredo: string }
  | { nome: "codigos"; codigos: string[] };

function mensagemDeErro(status: number): string {
  if (status === 429) return "Muitas tentativas. Aguarde alguns minutos e tente de novo.";
  return "E-mail ou senha inválidos.";
}

/** Retorno do provedor: o desafio de MFA vem no fragmento e o erro, na consulta. */
function retornoDoProvedor(hash: string, consulta: string) {
  const fragmento = new URLSearchParams(hash.replace(/^#/, ""));
  return {
    desafio: fragmento.get("desafio"),
    cadastro: fragmento.get("cadastro_mfa") === "1",
    falhou: new URLSearchParams(consulta).get("erro") === "federacao",
  };
}

export function Entrar() {
  const navegar = useNavigate();
  const { hash, search } = useLocation();
  const disponivel = useQuery({
    queryKey: ["oidc-disponivel"],
    queryFn: async () => (await api.GET("/api/v1/auth/oidc/disponivel")).data?.disponivel ?? false,
  });
  const [etapa, setEtapa] = useState<Etapa>({ nome: "senha" });
  const [erro, setErro] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const formulario = useForm<Credenciais>({ resolver: zodResolver(esquema) });

  const retornoTratado = useRef(false);
  useEffect(() => {
    if (retornoTratado.current) return;
    retornoTratado.current = true;
    const retorno = retornoDoProvedor(hash, search);
    if (retorno.falhou) setErro("Não foi possível entrar pelo provedor da empresa.");
    if (!retorno.desafio) return;
    if (retorno.cadastro) void iniciarCadastro(retorno.desafio);
    else setEtapa({ nome: "totp", desafio: retorno.desafio });
    window.history.replaceState(null, "", window.location.pathname); // o desafio sai da barra
  }, []);

  function concluir(acesso: string) {
    definirAcesso(acesso);
    void navegar("/");
  }

  async function iniciarCadastro(desafio: string) {
    const { data } = await api.POST("/api/v1/auth/mfa/cadastrar", { body: { desafio } });
    if (data) setEtapa({ nome: "cadastro", desafio, segredo: data.segredo });
  }

  async function enviarSenha(credenciais: Credenciais) {
    setErro(null);
    const { data, response } = await api.POST("/api/v1/auth/entrar", { body: credenciais });
    if (!data) return setErro(mensagemDeErro(response.status));
    if (data.tokens) return concluir(data.tokens.acesso);
    if (data.desafio && data.cadastro_mfa_requerido) return iniciarCadastro(data.desafio);
    if (data.desafio) return setEtapa({ nome: "totp", desafio: data.desafio });
    setErro("Seu usuário não tem acesso a nenhum escritório.");
  }

  async function enviarTotp(desafio: string) {
    setErro(null);
    const { data, response } = await api.POST("/api/v1/auth/mfa", { body: { desafio, codigo } });
    if (data) return concluir(data.acesso);
    setErro(response.status === 429 ? mensagemDeErro(429) : "Código inválido.");
  }

  async function confirmarCadastro(desafio: string) {
    setErro(null);
    const { data } = await api.POST("/api/v1/auth/mfa/confirmar", { body: { desafio, codigo } });
    if (!data) return setErro("Código inválido.");
    definirAcesso(data.tokens.acesso);
    setEtapa({ nome: "codigos", codigos: data.codigos_de_recuperacao });
  }

  const campoDoCodigo = (
    <TextInput
      label="Código TOTP" value={codigo} onChange={(e) => setCodigo(e.target.value)}
      autoComplete="one-time-code" inputMode="numeric" size="md" data-autofocus
      styles={{ input: { letterSpacing: "0.35em", fontFamily: "var(--mantine-font-family-monospace)" } }}
    />
  );

  function aoEnviar(acao: () => Promise<void>) {
    return (evento: React.FormEvent) => {
      evento.preventDefault();
      void acao();
    };
  }

  return (
    <TelaDeEntrada>
      {erro && <Box mb="md"><Falha>{erro}</Falha></Box>}
      {etapa.nome === "senha" && (
        <Stack component="form" gap="md" onSubmit={formulario.handleSubmit(enviarSenha)}>
          <div>
            <Title order={2}>Entrar</Title>
            <Text c="dimmed" mt={4}>Acesse a carteira do seu escritório.</Text>
          </div>
          <TextInput label="E-mail" type="email" size="md" autoComplete="username" {...formulario.register("email")} />
          <PasswordInput label="Senha" size="md" autoComplete="current-password" {...formulario.register("senha")} />
          <Button type="submit" size="md" mt="xs" loading={formulario.formState.isSubmitting}>Entrar</Button>
          {disponivel.data && (
            <Anchor href="/api/v1/auth/oidc/entrar" ta="center" size="sm">Entrar com o provedor da empresa</Anchor>
          )}
          <Text size="sm" c="dimmed" mt="lg">
            Esqueceu a senha? Peça ao administrador do escritório um link de redefinição.
          </Text>
        </Stack>
      )}
      {etapa.nome === "totp" && (
        <Stack component="form" gap="md" onSubmit={aoEnviar(() => enviarTotp(etapa.desafio))}>
          <div>
            <Title order={2}>Código de verificação</Title>
            <Text c="dimmed" mt={4}>Abra o aplicativo autenticador e digite o código de 6 dígitos.</Text>
          </div>
          {campoDoCodigo}
          <Button type="submit" size="md">Confirmar</Button>
          <Button variant="subtle" color="gray" onClick={() => setEtapa({ nome: "senha" })}>Voltar</Button>
        </Stack>
      )}
      {etapa.nome === "cadastro" && (
        <Stack component="form" gap="md" onSubmit={aoEnviar(() => confirmarCadastro(etapa.desafio))}>
          <div>
            <Title order={2}>Proteja sua conta</Title>
            <Text c="dimmed" mt={4}>Seu papel exige verificação em duas etapas.</Text>
          </div>
          <List type="ordered" spacing="xs">
            <List.Item>Abra um aplicativo autenticador no celular.</List.Item>
            <List.Item>Adicione uma conta com esta chave:</List.Item>
          </List>
          <Code block>{etapa.segredo}</Code>
          {campoDoCodigo}
          <Button type="submit" size="md">Confirmar</Button>
        </Stack>
      )}
      {etapa.nome === "codigos" && (
        <Stack gap="md">
          <div>
            <Title order={2}>Códigos de recuperação</Title>
            <Text c="dimmed" mt={4}>Guarde em lugar seguro. Cada um vale uma vez, e eles não serão mostrados de novo.</Text>
          </div>
          <div className="recibo">{etapa.codigos.map((c) => <span key={c}>{c}</span>)}</div>
          <Button size="md" onClick={() => void navegar("/")}>Já guardei</Button>
        </Stack>
      )}
    </TelaDeEntrada>
  );
}

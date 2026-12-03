import { Button, PasswordInput, Stack, Text, Title } from "@mantine/core";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { api } from "../../shared/api/cliente";
import { Falha } from "../../shared/ui/Estados";
import { TelaDeEntrada } from "./TelaDeEntrada";

export function Redefinir() {
  const [parametros] = useSearchParams();
  const navegar = useNavigate();
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    const token = parametros.get("token") ?? "";
    const { response } = await api.POST("/api/v1/auth/redefinir", {
      body: { token, nova_senha: senha },
    });
    if (response.ok) return void navegar("/entrar");
    setErro("Não foi possível redefinir. O link pode ter expirado ou a senha é curta.");
  }

  return (
    <TelaDeEntrada>
      <Stack component="form" gap="md" onSubmit={(e) => void enviar(e)}>
        <div>
          <Title order={2}>Nova senha</Title>
          <Text c="dimmed" mt={4}>Use ao menos 12 caracteres.</Text>
        </div>
        {erro && <Falha>{erro}</Falha>}
        <PasswordInput label="Nova senha" size="md" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} />
        <Button type="submit" size="md">Redefinir</Button>
      </Stack>
    </TelaDeEntrada>
  );
}

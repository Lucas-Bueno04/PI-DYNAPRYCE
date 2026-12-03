import { Group, Text, Title } from "@mantine/core";
import type { ReactNode } from "react";

export function Cabecalho({ titulo, descricao, children }: { titulo: string; descricao?: ReactNode; children?: ReactNode }) {
  return (
    <Group justify="space-between" align="flex-end" gap="md">
      <div>
        <Title order={2}>{titulo}</Title>
        {descricao && <Text c="dimmed" mt={6} maw={640}>{descricao}</Text>}
      </div>
      {children && <Group gap="sm">{children}</Group>}
    </Group>
  );
}

import { Text } from "@mantine/core";
import type { ReactNode } from "react";

export function Campo({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div>
      <Text size="sm" c="dimmed">{rotulo}</Text>
      <Text fw={500}>{valor}</Text>
    </div>
  );
}

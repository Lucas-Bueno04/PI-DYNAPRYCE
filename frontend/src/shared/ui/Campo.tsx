import { Text } from "@mantine/core";
import type { ReactNode } from "react";

export function Campo({ rotulo, valor }: { rotulo: string; valor: ReactNode }) {
  return (
    <div>
      <Text className="rotulo">{rotulo}</Text>
      <Text ff="monospace" fw={500} mt={2}>{valor}</Text>
    </div>
  );
}

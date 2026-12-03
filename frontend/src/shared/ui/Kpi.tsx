import { Text } from "@mantine/core";
import type { ReactNode } from "react";

export function Kpi({ rotulo, valor, detalhe, cor }: { rotulo: string; valor: ReactNode; detalhe?: ReactNode; cor?: string }) {
  return (
    <div>
      <Text size="sm" c="dimmed">{rotulo}</Text>
      <Text className="indicador" c={cor} mt={6}>{valor}</Text>
      {detalhe && <Text size="sm" c="dimmed" mt={4}>{detalhe}</Text>}
    </div>
  );
}

import { Alert, Center, Loader } from "@mantine/core";

export function Carregando() {
  return <Center py="xl"><Loader type="dots" aria-label="Carregando" /></Center>;
}

export function Falha({ children }: { children: string }) {
  return <Alert color="carimbo" variant="light" role="alert">{children}</Alert>;
}

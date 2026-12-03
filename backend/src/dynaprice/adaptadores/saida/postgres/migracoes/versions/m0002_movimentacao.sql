CREATE TABLE core.movimentacao_preco (
  tenant_id uuid NOT NULL,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  contrato_id text NOT NULL,
  tipo text NOT NULL CHECK (tipo IN ('cadastro', 'alteracao', 'reajuste', 'tentativa')),
  preco_anterior numeric(14, 2),
  preco_novo numeric(14, 2) NOT NULL,
  observacao text NOT NULL DEFAULT '',
  registrada_em timestamptz NOT NULL,
  registrada_por uuid,
  PRIMARY KEY (tenant_id, id),
  FOREIGN KEY (tenant_id, contrato_id) REFERENCES core.contrato
);
CREATE INDEX movimentacao_por_contrato
  ON core.movimentacao_preco (tenant_id, contrato_id, registrada_em);

ALTER TABLE core.movimentacao_preco ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.movimentacao_preco FORCE ROW LEVEL SECURITY;
CREATE POLICY isolamento ON core.movimentacao_preco
  USING (tenant_id = core.tenant_atual()) WITH CHECK (tenant_id = core.tenant_atual());

-- Histórico: a aplicação acrescenta, não altera nem apaga.
GRANT SELECT, INSERT ON core.movimentacao_preco TO dynaprice_app;

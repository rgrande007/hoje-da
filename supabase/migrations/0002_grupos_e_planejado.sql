-- Grupos de gasto e valor planejado por categoria. Só acrescenta: nenhuma linha
-- existente muda, e o app anterior continua funcionando sem ler estas colunas.
-- O acesso é o de `perfis` (0001): cada pessoa lê e muda só a própria linha.

alter table perfis
  -- { categoria: centavos inteiros }. Sem a chave, a categoria não tem planejado.
  add column planejado_categorias jsonb not null default '{}'::jsonb
    check (jsonb_typeof(planejado_categorias) = 'object'),
  -- { categoria: 'essencial' | 'desejos' }. Só o que a pessoa mudou do padrão do app.
  add column grupos_categorias jsonb not null default '{}'::jsonb
    check (jsonb_typeof(grupos_categorias) = 'object');

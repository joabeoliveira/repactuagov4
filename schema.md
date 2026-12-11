# PlanilhaGov — Modelo de Dados e Governança

Status: proposta técnica para implementação  
Fonte funcional: `prd.md` v2.4

## 1. Princípios

- Toda planilha aprovada é um snapshot imutável.
- Parâmetros legais possuem vigência e fonte.
- Alterações relevantes geram auditoria.
- A memória de cálculo aponta para as versões dos parâmetros utilizados.
- Exclusões lógicas preservam histórico.
- A organização do usuário deve ser respeitada em todas as consultas.

## 2. Entidades principais

### Organizacoes

Representa órgão ou unidade administrativa.

Campos principais:

- `id`
- `nome`
- `cnpj`
- `uf`
- `status`
- `created_at`

### Usuarios

- `id`
- `organizacao_id`
- `nome`
- `email`
- `status`
- `created_at`

### Perfis e permissoes

Perfis iniciais:

- `PLANEJAMENTO`
- `PREGOEIRO`
- `GESTOR_FISCAL`
- `AUDITOR`
- `ADMIN_PARAMETROS`

As permissões devem ser granulares, por exemplo:

- `planilha.criar`
- `planilha.editar`
- `planilha.aprovar`
- `planilha.exportar`
- `parametro.editar`
- `parametro.homologar`
- `auditoria.consultar`
- `versao.promover`

### Planilhas

Identidade estável da contratação.

- `id`
- `organizacao_id`
- `titulo`
- `processo_sei`
- `finalidade`
- `regime`
- `data_orcamento_estimado`
- `status`
- `versao_atual_id`
- `created_by`
- `created_at`
- `updated_at`

### PlanilhaVersoes

Snapshot imutável de uma planilha.

- `id`
- `planilha_id`
- `numero_versao`
- `tipo`: `RASCUNHO`, `APROVADA`, `SIMULACAO`, `VIGENTE`, `ARQUIVADA`
- `snapshot_json`
- `parameter_snapshot_id`
- `engine_version`
- `justificativa`
- `created_by`
- `created_at`
- `approved_by`
- `approved_at`

Após aprovação, os campos de conteúdo não podem ser alterados.

### Postos

- `id`
- `planilha_versao_id`
- `codigo`
- `cargo`
- `quantidade`
- `escala`
- `fator_cobertura`
- `fator_cobertura_sugerido`
- `salario_base`
- `cct_id`
- `created_at`

### Rubricas

Registro materializado da memória de cálculo.

- `id`
- `planilha_versao_id`
- `posto_id`
- `modulo`
- `submodulo`
- `codigo`
- `descricao`
- `base`
- `percentual`
- `valor`
- `formula`
- `fundamentos_json`
- `parameter_ids`

### ParametrosLegais

Catálogo de parâmetros possíveis.

- `id`
- `codigo`
- `nome`
- `unidade`
- `descricao`
- `created_at`

### ParametrosLegaisVigencia

Valor de um parâmetro em determinada vigência.

- `id`
- `parametro_id`
- `valor`
- `regime`
- `cnae`
- `uf`
- `municipio_id`
- `data_inicio`
- `data_fim`
- `fonte_tipo`
- `fonte_identificador`
- `dispositivo_legal`
- `url_fonte`
- `status`: `RASCUNHO`, `HOMOLOGADO`, `REVOGADO`
- `usuario_homologacao`
- `homologado_at`
- `observacao`

Regra de integridade: não podem existir duas vigências homologadas sobrepostas para a mesma combinação de código, regime, CNAE, localidade e data.

### ParameterSnapshots

Congela os parâmetros usados em uma versão.

- `id`
- `created_at`
- `items_json`
- `hash`

### CCTs

- `id`
- `numero_registro_mediador`
- `sindicato_categoria`
- `sindicato_empresa`
- `uf`
- `vigencia_inicio`
- `vigencia_fim`
- `documento_url`
- `status`
- `homologado_by`

### CCTClausulas

- `id`
- `cct_id`
- `codigo`
- `descricao`
- `tipo`: `OBRIGATORIA`, `ANALISE`, `VEDADA`
- `valor`
- `unidade`
- `base_calculo`
- `justificativa_padrao`
- `fundamento`

### Insumos e KitsInsumos

Devem separar catálogo de item e utilização na planilha.

- item: descrição, unidade, categoria;
- kit: itens padrão, quantidade, vida útil;
- utilização: valor, fonte, data, posto/rateio.

### Alertas e Justificativas

`Alertas` registra o resultado gerado pelo motor. `Justificativas` registra a manifestação do usuário sem alterar o alerta original.

Campos essenciais:

- `codigo_alerta`
- `entidade_tipo`
- `entidade_id`
- `severidade`
- `mensagem`
- `justificativa`
- `usuario_id`
- `created_at`

### AuditoriaEventos

- `id`
- `organizacao_id`
- `usuario_id`
- `entidade_tipo`
- `entidade_id`
- `acao`
- `campo`
- `valor_anterior_json`
- `valor_novo_json`
- `justificativa`
- `ip_hash`
- `created_at`

## 3. Estados de uma planilha

```text
RASCUNHO → EM_ANALISE → APROVADA → VIGENTE → ARQUIVADA
                  └────→ DEVOLVIDA ────┘
```

Simulações nunca substituem diretamente a versão vigente. Uma simulação aprovada gera nova versão.

## 4. Regras de versionamento

1. Rascunhos podem ser editados.
2. Versões aprovadas não podem ser sobrescritas.
3. Alteração em uma versão aprovada cria nova versão.
4. Toda versão guarda o snapshot completo.
5. O motor registra a versão utilizada.
6. A exportação registra hash da versão e do arquivo produzido.

## 5. Integridade e validações

- `processo_sei` deve ser único dentro da organização quando preenchido.
- `data_fim` deve ser posterior a `data_inicio`.
- parâmetros homologados não podem ser editados; apenas substituídos por nova vigência;
- posto aprovado não pode perder sua identidade;
- valores monetários devem ser `numeric`, nunca `float`;
- registros devem usar UTC no armazenamento e exibir America/Sao_Paulo na interface;
- documentos anexados devem possuir hash e tipo MIME validado.

## 6. Índices mínimos

- `Planilhas(organizacao_id, status)`
- `PlanilhaVersoes(planilha_id, numero_versao)` unique
- `ParametrosLegaisVigencia(parametro_id, data_inicio, data_fim)`
- `CCTs(numero_registro_mediador)`
- `AuditoriaEventos(entidade_tipo, entidade_id, created_at)`
- `Alertas(planilha_versao_id, severidade)`

## 7. Decisões ainda necessárias

- estratégia de autenticação;
- isolamento por organização;
- armazenamento de documentos;
- aprovação simples ou dupla de parâmetros;
- necessidade de assinatura digital;
- prazo de retenção;
- política de exclusão lógica;
- limite de tamanho dos anexos;
- uso de fila para geração de PDF/Excel.

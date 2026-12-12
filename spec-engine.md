# PlanilhaGov — Especificação do Motor de Cálculo

Status: proposta técnica para implementação da Fase 1  
Fonte funcional: `prd.md` v2.4  
Última revisão: 2026-12-11

## 1. Objetivo

Definir o contrato determinístico do motor de cálculo da Planilha de Custos e Formação de Preços (PCFP). O motor deve ser puro, reproduzível e independente da interface, banco de dados e exportadores.

O motor recebe uma entrada completa de contratação e retorna:

- valores por rubrica;
- bases e percentuais aplicados;
- fórmulas legíveis;
- fundamentos normativos;
- alertas orientativos;
- totais por módulo, posto, item e contrato;
- memória de cálculo suficiente para auditoria.

## 2. Limites da Fase 1

### Incluído

- Regime DEMO;
- um ou mais postos;
- Módulos 1 a 6;
- submódulos 2.1, 2.2, 2.3, 4.1 e 4.2;
- insumos mensalizados;
- RAT ajustado;
- VT, VA e benefícios;
- perfis tributários parametrizados;
- cálculo mensal por competência;
- alertas não bloqueantes;
- Decimal.js;
- testes de aceitação com fixtures.

### Fora da Fase 1

- autenticação e autorização;
- persistência definitiva;
- importação de CCT;
- repactuação e reajuste;
- medições e IMR;
- conta vinculada;
- aditivos;
- análise de propostas;
- geração de Excel e PDF.

## 3. Princípios de cálculo

1. Nenhum percentual legal deve ser fixado diretamente no código.
2. Todo parâmetro deve ser resolvido por código, regime e vigência.
3. Valores monetários devem ser representados por `Decimal`.
4. Percentuais devem ser armazenados como frações decimais: `8% = 0.08`.
5. Cada rubrica deve ser arredondada para duas casas antes de entrar no total do respectivo nível, conforme o PRD.
6. O cálculo nunca deve bloquear por divergência interpretativa; deve emitir alerta.
7. A memória deve conservar entrada, base, percentual, resultado, fórmula e fonte.

## 4. Política de arredondamento

```ts
const MONEY_SCALE = 2;
const ROUNDING = Decimal.ROUND_HALF_UP;
```

Regra padrão:

```text
valor_da_rubrica = round(base × percentual, 2)
subtotal_do_modulo = sum(valor_da_rubrica arredondado)
```

Casos especiais:

- divisão por zero: erro de validação;
- valor negativo de VT líquido: limitar a zero e emitir alerta informativo;
- vida útil menor ou igual a zero: erro de validação;
- valor residual maior que valor unitário: alerta e custo mensal limitado a zero;
- percentual tributário total maior ou igual a 100%: erro de cálculo.

## 5. Entrada principal

```ts
type CalculationInput = {
  calculationId: string;
  referenceDate: string; // YYYY-MM-DD
  regime: "DEMO" | "SEM_DEMO";
  taxProfile: TaxProfile;
  contract: ContractInput;
  parameters: LegalParameter[];
  posts: PostInput[];
  globalInputs: InputItem[];
};

type TaxProfile =
  | { type: "LUCRO_REAL"; effectivePis: DecimalString; effectiveCofins: DecimalString }
  | { type: "LUCRO_PRESUMIDO"; pis: DecimalString; cofins: DecimalString }
  | { type: "SIMPLES_ANEXO_IV"; pis: DecimalString; cofins: DecimalString }
  | { type: "DESONERADO_CPRB"; cprb: DecimalString; reoneration: DecimalString };
```

Cada `PostInput` deve conter:

- cargo;
- quantidade de postos;
- salário-base;
- escala;
- fator de cobertura editável;
- CCT aplicável;
- adicionais;
- benefícios;
- parâmetros de substituição;
- insumos vinculados.

## 6. Ordem de processamento

```text
1. Validar entrada
2. Resolver parâmetros vigentes
3. Calcular cada posto
   3.1 Módulo 1
   3.2 Submódulo 2.1
   3.3 Submódulo 2.2
   3.4 Submódulo 2.3
   3.5 Módulo 3
   3.6 Módulo 4
   3.7 Módulo 5
   3.8 Módulo 6
4. Aplicar fator de empregados por posto
5. Consolidar contrato
6. Executar verificações orientativas
7. Produzir memória de cálculo
```

## 7. Módulos e fórmulas

### 7.1 Módulo 1 — Composição da remuneração

```text
salarioBase = valor informado
periculosidade = salarioBase × percentual de periculosidade
insalubridade = base configurada × percentual de insalubridade
adicionalNoturno = base noturna × percentual noturno
horaNoturnaReduzida = valor calculado conforme jornada e parâmetro vigente
outrosAdicionais = soma dos adicionais elegíveis

modulo1 = soma das rubricas arredondadas
```

A base de insalubridade não deve ser presumida: deve declarar se é salário-mínimo, salário-base ou base da CCT.

### 7.2 Submódulo 2.1 — 13º e férias

```text
decimoTerceiro = modulo1 × parametro("DECIMO_TERCEIRO")
feriasTerco = modulo1 × parametro("FERIAS_TERCO")
submodulo21 = decimoTerceiro + feriasTerco
```

Os parâmetros padrão do PRD são 1/12 e 1/12 + 1/36, mas devem ser homologados e armazenados na tabela de parâmetros.

### 7.3 Submódulo 2.2 — Encargos

Cada encargo deve declarar sua base. O motor não deve assumir que todos possuem a mesma incidência.

```text
inss = baseINSS × percentualINSS
rat = baseRAT × (percentualSAT × FAP)
salarioEducacao = baseTerceiros × percentualSalarioEducacao
sistemaS = baseTerceiros × percentualSistemaS
incra = baseTerceiros × percentualINCRA
fgts = baseFGTS × percentualFGTS
```

Para `SIMPLES_ANEXO_IV`, terceiros devem ser resolvidos por parâmetros do regime e não zerados por uma condição espalhada no código.

### 7.4 Submódulo 2.3 — benefícios

```text
vtBruto = tarifaDiaria × diasDeDeslocamento × quantidadeDeDias
descontoVT = salarioBase × percentualDescontoVT
valeTransporteLiquido = max(0, vtBruto - descontoVT)
valeAlimentacaoLiquido = valeAlimentacaoBruto - coparticipacao
beneficiosCCT = soma dos benefícios elegíveis
```

O desconto de VT deve respeitar a regra configurada para o contrato e gerar alerta quando estiver ausente ou incompatível.

### 7.5 Módulo 3 — provisão para rescisão

O cálculo deve ser decomposto em rubricas configuráveis:

- aviso prévio indenizado;
- encargos incidentes sobre aviso indenizado;
- aviso prévio trabalhado;
- encargos incidentes sobre aviso trabalhado;
- multa do FGTS;
- demais parcelas parametrizadas.

O motor não deve implementar apenas um percentual final. Cada parcela deve conter premissa, base e fonte. A redução após 12 meses deve ser uma política versionada de simulação, não uma mutação da versão original.

### 7.6 Módulo 4 — reposição

```text
reposicao = soma(
  ferias,
  ausenciasLegais,
  paternidade,
  acidente,
  maternidade
)

intrajornada = percentualIntrajornada × baseConfigurada
```

O substituto de férias deve possuir flag explícita. Quando desabilitado, o motor deve informar que não há substituição efetiva e evitar dupla contagem com o Submódulo 2.1, conforme a regra homologada.

### 7.7 Módulo 5 — insumos

```text
custoMensal = quantidade × max(0, valorUnitario - valorResidual) / vidaUtilMeses
```

Cada item deve informar:

- categoria;
- posto ou rateio global;
- quantidade;
- valor unitário;
- valor residual;
- vida útil;
- fonte da pesquisa;
- data da pesquisa;
- fundamento da alocação.

Na implementação DEMO, o custo mensal é arredondado por item antes da alocação. Na modalidade por empregado é multiplicado por quantidade de postos e fator de cobertura; na modalidade por posto, apenas pela quantidade de postos. Na modalidade global, o custo mensal é rateado entre os postos elegíveis informados, proporcionalmente à quantidade de postos multiplicada pelo fator de cobertura. Os centavos são distribuídos por maiores restos, com desempate pela ordem dos postos, de modo que a soma corresponda ao valor global mensal. A elegibilidade, o fundamento e os dados de pesquisa devem ser definidos conforme a contratação.

O Módulo 6 incide também sobre o valor alocado de insumos em cada grupo de postos. Para preservar os centavos do rateio, a parcela de custos indiretos, lucro e tributos dos insumos é calculada no grupo e somada ao preço da mão de obra consolidado. `contractModules` contém os módulos 5 e 6 do grupo; os módulos por empregado são referências arredondadas e podem não reproduzir o total do grupo ao serem multiplicados. Essa convenção é demonstrativa e ainda depende de homologação.

### 7.8 Módulo 6 — custos indiretos, lucro e tributos

```text
subtotalM1M5 = soma(M1, M2, M3, M4, M5)
custoIndireto = subtotalM1M5 × percentualCI
lucro = (subtotalM1M5 + custoIndireto) × percentualLucro
baseAntesTributos = subtotalM1M5 + custoIndireto + lucro
precoBase = baseAntesTributos / (1 - soma(tributosPorDentro))
precoFinal = precoBase × (1 + soma(tributosPorFora))
```

O conjunto de tributos por dentro e por fora deve ser produzido pelo resolvedor tributário conforme regime, competência, município e atividade. Não deve ser uma lista fixa no calculador.

## 8. Fator de cobertura

```text
custoPorPosto = custoDoEmpregado × fatorDeCobertura
custoDoCargo = custoPorPosto × quantidadeDePostos
```

O fator sugerido pelo modelo é apenas valor inicial. Alterações manuais devem gerar evento de auditoria e alerta informativo quando divergirem do fator recomendado para a escala.

## 9. Resultado do motor

```ts
type CalculationResult = {
  calculationId: string;
  engineVersion: string;
  parameterSnapshotId: string;
  status: "VALID" | "VALID_WITH_WARNINGS" | "INVALID";
  contracts: ContractResult[];
  warnings: Warning[];
  validationErrors: ValidationError[];
  calculationTrace: CalculationTrace[];
};

type RubricResult = {
  code: string;
  label: string;
  module: string;
  base: DecimalString;
  rate?: DecimalString;
  value: DecimalString;
  formula: string;
  legalReferences: string[];
  parameterIds: string[];
};
```

## 10. Alertas obrigatórios

Os alertas nunca impedem a exportação, salvo erro matemático estrutural.

- `SALARY_BELOW_CCT_FLOOR`
- `VT_DISCOUNT_MISSING`
- `VT_NET_VALUE_CLAMPED_TO_ZERO`
- `ISS_WITHOUT_SOURCE`
- `IRPJ_CSLL_IN_BDI`
- `TAX_TRANSITION_CROSSED`
- `MANUAL_COVERAGE_FACTOR`
- `APT_AFTER_12_MONTHS`
- `CCT_CLAUSE_REQUIRES_JUSTIFICATION`
- `INSUMO_WITHOUT_PRICE_SOURCE`
- `PARAMETER_NOT_HOMOLOGATED`

Cada alerta deve conter severidade, mensagem, entidade afetada e justificativa opcional.

## 11. Interface do motor

```ts
export interface PcfpCalculator {
  calculate(input: CalculationInput): CalculationResult;
}
```

O motor não deve acessar banco, relógio do sistema ou valores globais. A data de referência e todos os parâmetros devem vir na entrada.

## 12. Pendências de homologação

Antes de declarar o motor normativamente aprovado, devem ser anexados:

- planilhas oficiais de referência;
- memória de cálculo validada por especialista;
- tabela de parâmetros por regime e vigência;
- regras municipais de ISS;
- regras de CCT e benefícios;
- fixtures com resultados esperados;
- parecer sobre a transição tributária;
- decisão sobre arredondamento intermediário.

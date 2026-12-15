# Fixtures de cálculo

As fixtures são a fonte determinística dos testes do motor. Cada arquivo deve conter entrada completa e resultados esperados por rubrica.

## Convenções

- valores monetários são strings decimais;
- percentuais são frações decimais;
- datas usam `YYYY-MM-DD`;
- resultados esperados devem ser atualizados somente após homologação;
- toda fixture deve indicar sua fonte normativa ou planilha de referência.

## Status

As fixtures abaixo são cenários de contrato para desenvolvimento e não devem ser tratados como valores oficiais até que sejam preenchidas e homologadas por especialista.

- `06-limpeza-44h-demonstrativo.json` e `07-vigilancia-12x36-demonstrativo.json`: fixtures **DEMONSTRATIVAS — NÃO HOMOLOGADAS** do Cenário 1 do PRD (limpeza 44h/semana com cobertura 1,0 e vigilância 12x36 com cobertura 2,0), com valores de mercado ilustrativos; a lacuna são os parâmetros oficiais por UF da série 2019 dos Cadernos Técnicos SEGES/MGI e os anexos em `.xlsx` do Compras.gov.

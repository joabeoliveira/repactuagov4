# Pesquisa — Cadernos Técnicos SEGES/MGI: parâmetros de referência para o Cenário 1 do PRD

**Data desta pesquisa:** 15/12/2026
**Escopo:** localizar os Cadernos Técnicos SEGES/MGI de **Limpeza de Áreas Internas (44h/semana)** e **Vigilância Patrimonial (12x36)** e extrair parâmetros numéricos públicos para o teste de aceite “Cenário 1 — reprodução dos Cadernos Técnicos SEGES”.
**Regra seguida:** nenhum número demonstrativo é apresentado como homologado. O que não está em fonte oficial está marcado como **NÃO CONFIRMADO — não usar em fixture**.

---

## 1. Resumo

- Os Cadernos Técnicos existem e são oficiais, mas são **por Unidade da Federação** (um PDF por UF, com CCT, piso, benefícios e CAGED daquele estado). Não existe um “Caderno Técnico nacional único” de limpeza 44h ou de vigilância 12x36.
- A série mais recente publicada é a de **2019** (Ministério da Economia / SEGES). O próprio Portal de Compras informa que os valores limites de 2016 a 2019 são **histórico** e não fundamentam mais renovações/prorrogações (IN nº 49/2020; Portaria nº 21.262/2020).
- Foram obtidos integralmente, e com texto conferível, os Cadernos de **Minas Gerais — 2019**: Limpeza (CCT MG000034/2019) e Vigilância (CCT MG000665/2019). Eles contêm todos os módulos M1–M6, com valores publicados por trabalhador/posto:
  - **Limpeza 44h — Servente:** R$ **4.056,73**/empregado/mês (Cenário Máximo). Cenário Mínimo: R$ 3.362,64.
  - **Vigilância 12x36 noturno:** R$ **16.188,01**/posto/mês (dois empregados × R$ 8.094,01), Cenário Máximo.
- Os PDFs no domínio `www.gov.br/compras` estão atualmente atrás de login/“Conteúdo Restrito” (HTTP 403 sem sessão). Foram usadas cópias oficiais publicadas pela **UFSJ (universidade federal)** com o mesmo cabeçalho “MINISTÉRIO DA ECONOMIA — SEGES – Caderno Técnico”, e registradas as URLs canônicas do gov.br.
- Há **divergências relevantes entre os cadernos e as fixtures atuais do repo** (perfis tributários trocados, dias trabalhados 12x36, insalubridade de 20% sem fonte, M3/M4/M5 com modelagem diferente da do motor). Detalhadas na seção 5.

---

## 2. O que já existe no repo (somente leitura)

- `prd.md` §6, item 1: “**Reprodução de Cadernos Técnicos SEGES:** Simulação de 1 posto de Limpeza 44h e 1 posto de Vigilância 12x36 reproduzindo os referenciais oficiais.”
- `tests/acceptance.test.ts` (linha 89):
  `test.todo("Cenário 1 — reprodução dos Cadernos Técnicos SEGES (limpeza 44h e vigilância 12x36): aguarda parâmetros oficiais homologados");`
- `fixtures/01-limpeza-44h.json` e `fixtures/02-vigilancia-12x36.json` já existem, ambos com `status: "DRAFT_NEEDS_HOMOLOGATION"`, `source.type: "PREENCHER"`, salário/benefícios `"PREENCHER"` e `expected.status: "PREENCHER_APOS_HOMOLOGACAO"`.
- `fixtures/README.md`: “resultados esperados devem ser atualizados somente após homologação” e “toda fixture deve indicar sua fonte normativa ou planilha de referência”.
- `src/app/demo-input.ts` usa a fonte “Exemplo técnico — não homologado”; `src/server/export-model.ts` usa o aviso “AMBIENTE DEMONSTRATIVO · Valores e parâmetros não homologados”.
- O motor (`src/engine/`) já tem: `benefits.other[]` (benefícios além de VT/VA), `allowances.other[]`, `nightBase`/`nightRate`, `coverageFactor` por posto e parâmetros versionados com `source`/`legalReference`/`status`.

---

## 3. Fontes oficiais encontradas

| Fonte | URL | Situação de acesso |
|---|---|---|
| Portal de Compras — “Cadernos Técnicos e Valores Limites” (página institucional) | https://www.gov.br/compras/pt-br/agente-publico/cadernos-tecnicos-e-valores-limites | Acessível (texto lido) |
| Série 2019 (índice) | https://www.gov.br/compras/pt-br/agente-publico/cadernos-tecnicos-e-valores-limites/cts-2019 | “Conteúdo Restrito”/login em 15/12/2026 |
| Caderno Técnico Limpeza — MG — 2019 (canônico, padrão por UF) | https://www.gov.br/compras/pt-br/agente-publico/cadernos-tecnicos-e-valores-limites/cts-2019/ct_lim_mg_2019.pdf | Não verificável sem sessão (403) |
| **Cópia oficial acessível** — Limpeza MG 2019 (repositório UFSJ) | https://ufsj.edu.br/portal2-repositorio/File/proad/CT_LIM_MG_2019.pdf | Baixado e extraído (1.435.998 bytes) |
| Caderno Técnico Vigilância — MG — 2019 (canônico, padrão por UF) | https://www.gov.br/compras/pt-br/agente-publico/cadernos-tecnicos-e-valores-limites/cts-2019/ct_vig_mg_2019.pdf | Não verificável sem sessão (403) |
| **Cópia oficial acessível** — Vigilância MG 2019 (repositório UFSJ) | https://ufsj.edu.br/portal2-repositorio/File/proad/CT_VIG_MG_2019%20(1).pdf | Baixado e extraído (1.632.515 bytes) |
| IN SEGES/ME nº 5/2017 (atualizada) — Anexo VII-D | https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-no-5-de-26-de-maio-de-2017-atualizada | Acessível (texto lido) |
| Portaria nº 21.262/2020 (escalas de vigilância e produtividades de limpeza) | https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/portarias/portaria-no-21-262-de-23-de-setembro-de-2020 | Acessível (texto lido) |
| IN SEGES/ME nº 65/2021 (pesquisa de preços) | https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-seges-me-no-65-de-7-de-julho-de-2021 | Acessível (texto lido) |
| Orientação 11 — modelo de planilha de custos (Anexo VII-D) | https://www.gov.br/compras/pt-br/agente-publico/orientacoes-e-procedimentos/11-orientacoes-gerais-para-planilha-de-custos-e-formacao-de-precos | Acessível (texto lido) |

### 3.1 Trechos literais que delimitam a validade dos cadernos

- Portal de Compras (página institucional):
  > “Com a edição da Instrução Normativa n° 49, de 30 de junho de 2020, que alterou a Instrução Normativa de Serviços, foram revogados os itens que direcionavam a divulgação dos valores referenciais, passando a tratar somente da disponibilização de Cadernos de Logística temáticos (...)”
  > “Como forma de manter o histórico disponível, abaixo estão elencados os valores limite s para a contratação dos serviços de vigilância, limpeza e conservação (...) divulgados entre 2016 e 2019 (...) Ressaltando que tal medida serve somente como histórico, não baseando mais as possíveis renovações e/ou prorrogações contratuais.”
- Caderno Técnico Limpeza MG 2019, Introdução (norma que instituiu os valores limites):
  > “Os valores limites para a contratação dos serviços limpeza e conservação, estabelecidos pela Secretaria de Gestão (SEGES), por meio da Portaria nº 213, de 25 de setembro de 2017 (...)”
- Portaria nº 21.262/2020, art. 3º:
  > “II - Posto de Vigilância: 12 (doze) horas diurnas, de segunda-feira a domingo, envolvendo 2 (dois) vigilantes, em turnos de 12 (doze) x 36 (trinta e seis) horas;”
- Portaria nº 21.262/2020, art. 4º:
  > “I - áreas internas com produtividade de 800 a 1200 m² (...)”
- Cabeçalho dos cadernos MG 2019:
  > “MINISTÉRIO DA ECONOMIA — SEGES – Caderno Técnico – Limpeza – Minas Gerais”
  > “MINISTÉRIO DA ECONOMIA — SEGES – Caderno Técnico – Vigilância – Minas Gerais”

---

## 4. Parâmetros confirmados

> Todos os valores abaixo são do **Caderno Técnico SEGES/ME — Minas Gerais — 2019**, **Cenário Máximo** (o “Cenário Mínimo” tem parâmetros reduzidos, ver 4.3). Data-base da CCT: **01/01/2019**. Não são valores de 2026.

### 4.1 Limpeza e Conservação — MG 2019 (CCT MG000034/2019)

Folha de rosto/valores: “LIMPEZA 2019 — Valores limites Mínimos e Máximos (...) 27/06/2019”.

| Item | Valor | Vigência / data-base | Fonte e trecho literal |
|---|---|---|---|
| Salário-base — Servente | R$ 1.124,50 | 01/01/2019 (CCT MG000034/2019) | “Faxineiro, Servente, Garçom, Camareira ou Arrumadeira — R$ 1.124,50”; “A partir de 1° de janeiro de 2019 (...)” |
| Salário-base — Servente de Fachada | R$ 1.231,43 | 01/01/2019 | “Limpador de vidros — R$ 1.231,43” |
| Salário-base — Encarregado | R$ 1.679,67 | 01/01/2019 | “Encarregado — R$ 1.679,67” |
| Dias efetivos/mês — jornada 44h | 22 dias | 2019 | “Dias efetivamente trabalhados: consideram-se os dias efetivos da jornada de trabalho: 22 (vinte e dois) dias para a jornada de 44 horas semanais.” |
| 13º salário (provisão mensal) | 8,33% (R$ 93,71 p/ Servente) | 2019 | “Provisionamento mensal: 8,33% que corresponde a 1 ÷ 12 = 8,3333.” |
| Férias (provisão mensal) | 8,33% (R$ 93,71) | 2019 | “Provisionamento mensal: 8,33% (...)” |
| Adicional de férias (1/3) | 33,33% × 8,33% (R$ 31,24) | 2019 | “Alíquota do Adicional: 33,33% (...) Valor: Base de Cálculo x Alíquota do Adicional x Provisionamento mensal.” |
| Submódulo 2.1 — total Servente | R$ 218,65 | 2019 | “Total do Submódulo 2.1: 13º Salário + Férias + Adicional de Férias (...) 93,71 + 93,71 + 31,24 = 218,65.” |
| INSS empregador | 20,00% | 2019 | “INSS - empregador 20,00%” |
| Salário-Educação | 2,50% | 2019 | “Salário-Educação 2,50%” |
| SAT/GIL-RAT | 3,00% | 2019 | “SAT- GIL/RAT 3,00%” |
| SESC / SENAC / SEBRAE / INCRA | 1,50% / 1,00% / 0,60% / 0,20% | 2019 | tabela “COMPOSIÇÃO DO GPS E FGTS” |
| FGTS | 8,00% | 2019 | “FGTS 8,00%” |
| Total encargos (GPS 28,80% + FGTS 8,00%) | 36,80% | 2019 | “TOTAL 36,80%”; GPS aplicado sobre “Módulo 1 + Submódulo 2.1” |
| GPS Servente (base R$ 1.343,15) | R$ 386,83 | 2019 | “1.343,15 x 28,80% = 386,83” |
| FGTS Servente | R$ 107,45 | 2019 | “Servente 1.343,15 8,00% 107,45” |
| Submódulo 2.2 — total Servente | R$ 494,28 | 2019 | “Servente 218,65 494,28 547,38 1.260,31” (M2 total) |
| Vale-transporte — tarifa unitária | R$ 4,50 | 2019 | “Valor unitário: valor da tarifa de ônibus na capital.” |
| VT — vales por dia / dias | 2 / 22 | 2019 | “Vales por dia: (...) 02 (dois) vales transportes (ida e volta).” |
| VT — custo bruto mensal | R$ 198,00 | 2019 | “4,50 x 2 vales x 22 dias = 198,00.” |
| Desconto de VT | 6% do salário-base = R$ 67,47 | 2019 | “Parágrafo único do art. 4º da Lei nº 7.418 (...)”; “Servente 1.124,50 6% 67,47” |
| VT — custo efetivo (líquido) | R$ 130,53 | 2019 | “198,00 – 67,47 = 130,53” |
| Vale-alimentação/refeição | R$ 20,80/dia × 22 = R$ 457,60 | 2019 | “Valor diário: previsto na cláusula décima segunda da CCT (...) R$ 20,80 (...) por dia efetivamente trabalhado”; “20,80 x 22 dias = 457,60” |
| Desconto do VA | 20% = R$ 91,52 | 2019 | “Faculta-se às empresas promoverem o desconto em folha do percentual de até 20% (...)”; “457,60 x 20% = 91,52” |
| VA — custo efetivo | R$ 366,08 | 2019 | “457,60 – 91,52 = 366,08” |
| Assistência familiar (PAF) | R$ 50,77/mês por empregado | 2019 | “as empresas pagarão, obrigatoriamente, ao SINDEAC, mensalmente, a importância de R$ 50,77 (...) por empregado” |
| Submódulo 2.3 — total Servente | R$ 547,38 | 2019 | “Servente 130,53 366,08 50,77 547,38” |
| Módulo 2 — total Servente | R$ 1.260,31 | 2019 | “Servente 218,65 494,28 547,38 1.260,31” |
| Rescisão — % demissão sem justa causa (MG) | 74,01% (37,01% API + 37,01% APT) | 2019 (CAGED MG) | “Demissão SEM justa Causa 74,01%”; “SEM justa Causa – AP INDENIZADO 37,01%” / “AP TRABALHADO 37,01%” |
| Multa do FGTS s/ aviso prévio | 50% do depósito mensal de FGTS (40% multa + 10% contribuição social) | 2019 | “Percentual da Multa: corresponde a 50% dos quais 40% refere-se à multa do FGTS e 10% à contribuição social” |
| Módulo 3 — total Servente | R$ 170,39 (81,49 + 93,42 − 4,53) | 2019 | tabela “MÓDULO 3 - PROVISÃO PARA RESCISÃO” |
| Módulo 4 — dias de reposição/ano | 29,4737 dias | 2019 (RAIS/PNAD/IBGE 2016) | “Total Para reposição 29,4737”; “255/365 = 69,86%” |
| Módulo 4 — custo diário / mensal Servente | R$ 85,17 / R$ 209,20 | 2019 | “2.555,20÷ 30 = 85,17”; “2.510,38 ÷ 12 meses = 209,20” |
| Módulo 5.1 — uniformes | 1,45% de (M1+M2+M3+M4) = R$ 40,08 | 2019 | “Servente – 1,45%”; “2.764,40 x 1,45% = 40,08” |
| Módulo 5.2 — materiais | 12% da base = R$ 336,54, menos COFINS 9,25% (R$ 31,13) = R$ 305,41 | 2019 | “Base de Cálculo x percentual de 12% (...) 2.804,49 x 12% = 336,54”; “9,25% x 336,54 = 31,13” |
| Módulo 5 — total Servente | R$ 345,49 | 2019 | “Servente 40,08 305,41 345,49” |
| Custos Indiretos (CI) | 3,00% | 2019 (metodologia FIA 2014/2015) | “Custos Indiretos (CI): 3,00%” |
| Tributos (T) | 14,25% = PIS 1,65% + COFINS 7,60% + ISS 5% | 2019 | “Tributos (T): 14,25% / PIS: 1,65% / COFINS: 7,60% / ISS: 5%” |
| Lucro (L) | 6,79% | 2019 | “Lucro antes do Imposto de Renda (L): 6,79%” |
| CITL (composto) | 30,45% | 2019 | “CITL = (1 + CI)/(1 − T − L) − 1 = (1 + 3,00%)/(1 − 14,25% − 6,79%) − 1 = 30,45%” |
| Módulo 6 — total Servente | R$ 946,83 | 2019 | “Servente 3.109,89 30,45% 946,83” |
| **VALOR TOTAL POR TRABALHADOR — Servente** | **R$ 4.056,73** | 2019 (27/06/2019) | “Servente ... VALOR TOTAL 4.056,73” |
| Valor limite área interna 800 m² (mín./máx.) | R$ 4,38 / R$ 5,28 por m² | 27/06/2019 | “Mínimo R$ 4,38 Máximo R$ 5,28” |
| Valor limite área interna 1.200 m² (mín./máx.) | R$ 2,92 / R$ 3,52 por m² | 27/06/2019 | “Mínimo R$ 2,92 Máximo R$ 3,52” |

### 4.2 Vigilância Patrimonial — MG 2019 (CCT MG000665/2019)

Folha de valores: “VIGILÂNCIA 2019 — Limites Mínimos e Máximo (...) 13/08/2019”. Escalas: 12x36 diurno e noturno envolvem **2 vigilantes** por posto; 44h envolve 1.

| Item | Valor | Vigência / data-base | Fonte e trecho literal |
|---|---|---|---|
| Salário-base — Vigilante | R$ 1.699,28 | 01/01/2019 (CCT MG000665/2019) | “O piso salarial dos VIGILANTES será, a partir de 1º de Janeiro de 2019, de R$ 1.699,28 (...) mensais.” |
| Salário-base — Supervisor | R$ 2.422,66 | 2019 | “Salário base do Supervisor (...) 2.422,66” (acréscimo calculado, não previsto em CCT) |
| Adicional de periculosidade | 30% do salário-base = R$ 509,78 | 2019 | “Vigilante 12x36 N 1.699,28 30% 509,78”; “1.699,28 x 30% = 509,78” |
| Adicional noturno | (salário + periculosidade) × 58,33% × 40% = R$ 515,45 | 2019 | “Vigilante 12x36 N 2.209,06 58,33% 40% 515,45”; “em 7/12 horas, ou seja, em 58,33% da escala de 12 horas, é devido o pagamento de adicional noturno”; “Percentual: Considerado o percentual de 20% previsto no art. 73 da CLT”; exemplo: “2.209,06 x 58,33% x 40% = 515,45” |
| Módulo 1 — 12x36 noturno | R$ 2.724,51 | 2019 | “Vigilante 12x36 N 1.699,28 509,78 515,45 2.724,51” |
| 13º / férias / 1/3 (12x36 noturno) | 227,04 / 227,04 / 75,68 (total 529,77) | 2019 | “Vigilante 12x36 N 227,04 227,04 75,68 529,77” |
| GPS (28,80%) sobre M1+2.1 | R$ 937,23 (base 3.254,28) | 2019 | “Vigilante 12x36 N 3.254,28 28,80% 937,23” |
| FGTS (8%) | R$ 260,34 | 2019 | “Vigilante 12x36 N 3.254,28 8,00% 260,34” |
| Submódulo 2.2 — 12x36 noturno | R$ 1.197,57 | 2019 | “Vigilante 12x36 N 1.197,57” |
| VT — tarifa, vales/dia, dias | R$ 5,10; 2; 15 dias (12x36) | 2019 | “Vigilante 12x36 N 5,10 2 15 153,00”; “22 (...) dias para a jornada de 44 horas semanais e 15 (...) dias para jornada 12x36” |
| VT — bruto / desconto / líquido (12x36) | 153,00 / 50,98 (6% × 50% do salário) / 102,02 | 2019 | “1.699,28 x 50% x 6% = 50,98”; “153,00 – 50,98 = 102,02” |
| Vale-refeição | R$ 19,00 × 15 = R$ 285,00; desconto 10% (28,50); líquido 256,50 | 2019 | “R$19,00 (...) por dia efetivamente trabalhado”; “As empresas poderão deduzir até 10% (...) R$ 17,10” |
| Assistência médica + odontológica | 96,84 + 14,48 = R$ 111,32 | 2019 | “valor fixo mensal de R$ 96,84 (...) por empregado”; “R$ 14,48 (...) plano odontológico” |
| Cesta básica + combate à vigilância clandestina | 119,69 + 4,00 = R$ 123,69 | 2019 | “valor mínimo da cesta básica será de R$119,69”; “mensalmente, a importância de R$ 4,00 (...) por empregado” |
| Submódulo 2.3 — 12x36 noturno | R$ 593,53 | 2019 | “Vigilante 12x36 N 102,02 256,50 111,32 123,69 593,53” |
| Módulo 2 — 12x36 noturno | R$ 2.320,87 | 2019 | “Vigilante 12x36 N 529,77 1.197,57 593,53 2.320,87” |
| Rescisão — % sem justa causa (MG) | 71,90% (64,71% API + 7,19% APT; 90%/10%) | 2019 (CAGED MG) | “Demissão SEM justa Causa 71,90%”; “percentual de 90% para o aviso prévio indenizado e de 10 % para aviso prévio trabalhado” |
| Módulo 3 — 12x36 noturno | R$ 338,36 | 2019 | “Vigilante 12x36 N 305,77 39,59 -6,99 338,36” |
| Módulo 4 — 12x36 noturno (4.1 + 4.2) | 319,38 + 367,07 = R$ 686,45 | 2019 | “Vigilante 12x36 N 319,38 367,07 686,45” |
| Módulo 5 — 12x36 noturno | 3,05% de (M1+M2+M3+M4) = R$ 185,14 | 2019 | “Vigilante 12x36 N 6.070,20 3,05% 185,14”; “Jornada 12x36h – 3,05%” |
| CI / T / L / CITL | 6,00% / 8,65% (PIS 0,65%; COFINS 3%; ISS 5%) / 6,79% / 25,35% | 2019 | “Custos Indiretos (CI): 6%”; “Tributos (T): 8,65%”; “CITL = ... = 25,35%” |
| Módulo 6 — 12x36 noturno | R$ 1.586,03 | 2019 | “Vigilante 12x36 N 6.255,34 25,35% 1.586,03” |
| Rateio da chefia de campo | R$ 252,64 (base 10.105,46 ÷ 40 subordinados) | 2019 | “Vigilante 12x36 N 10.105,46 40 252,64”; “número de subordinados por chefe de campo = 40” |
| **Valor por empregado — 12x36 noturno** | **R$ 8.094,01** | 2019 (13/08/2019) | “Vigilante 12x36 N ... Valor por Empregado 8.094,01” |
| **Valor por posto (×2) — 12x36 noturno** | **R$ 16.188,01** | 2019 (13/08/2019) | “Valor por Posto (x2) 16.188,01” |
| Valor limite 12x36 noturno (mín./máx.) | R$ 14.886,74 / R$ 16.188,01 | 13/08/2019 | “MG 12.397,90 13.479,96 14.886,74 16.188,01 6.780,84 7.447,73” |
| Valor limite 12x36 diurno (mín./máx.) | R$ 12.397,90 / R$ 13.479,96 | 13/08/2019 | idem |
| Valor limite 44h semanais (mín./máx.) | R$ 6.780,84 / R$ 7.447,73 | 13/08/2019 | idem |

### 4.3 Cenário Mínimo (referência, para não confundir com o Máximo)

Ambos os cadernos trazem um “Cenário de Atenção/Mínimo” que altera parâmetros: GPS 27,30% (em vez de 28,80%), percentuais de aviso prévio distintos, insumos a 50% e CITL 16,04% (limpeza) / 17,75% (vigilância). Total de limpeza (Servente) no Cenário Mínimo: **R$ 3.362,64**. Use sempre o Cenário Máximo se o objetivo for “valor limite máximo”; declare qual cenário a fixture reproduz.

---

## 5. Lacunas e divergências (importante)

| # | Ponto | Situação |
|---|---|---|
| 1 | **Não há caderno nacional único** | Limpeza e vigilância são por UF, com piso/CCT/benefícios/CAGED locais. Uma fixture “Brasil” não existe em fonte oficial. É preciso fixar a UF (aqui, MG/2019) ou manter DEMO. |
| 2 | **Vigência** | O último conjunto publicado é 2019. O Portal de Compras declara que esses valores são histórico e não servem a renovações/prorrogações (IN 49/2020; Portaria 21.262/2020). Não há valores oficiais 2026 localizados nesta pesquisa. `referenceDate: "2026-01-01"` nas fixtures atuais é incompatível com parâmetros de 2019. |
| 3 | **Acesso aos PDFs** | Os PDFs em `gov.br/compras/.../cts-2019/` responderam 403/“Conteúdo Restrito” sem login. As URLs canônicas de MG seguem o padrão da série (`ct_lim_mg_2019.pdf` / `ct_vig_mg_2019.pdf`), mas não foi possível confirmá-las por HTTP; o conteúdo foi lido das cópias oficiais da UFSJ. |
| 4 | **Perfis tributários das fixtures estão trocados** | O Caderno de Limpeza usa PIS 1,65% + COFINS 7,60% (não cumulativo = `LUCRO_REAL` no repo), mas `01-limpeza-44h.json` está como `LUCRO_PRESUMIDO` (0,65%/3,00%). O Caderno de Vigilância usa PIS 0,65% + COFINS 3,00% (cumulativo = `LUCRO_PRESUMIDO`), mas `02-vigilancia-12x36.json` está como `LUCRO_REAL`. Para reproduzir, inverter. |
| 5 | **Dias trabalhados 12x36** | O caderno usa **15 dias/mês** para VT e VR na escala 12x36; `02-vigilancia-12x36.json` tem `workingDaysPerMonth: "30"`. Com 30 dias o VT bruto sairia R$ 306,00 em vez de R$ 153,00. Ajustar para 15 (ou parametrizar dias por jornada). |
| 6 | **Insalubridade de 20% na limpeza** | **NÃO CONFIRMADO — não usar em fixture.** O Caderno de Limpeza MG 2019 calcula Módulo 1 apenas com salário-base (não há linha de insalubridade nem de periculosidade no M1). O `insalubrityRate: "0.20"` de `01-limpeza-44h.json` não tem fonte oficial localizada. |
| 7 | **Seguro de vida** | **NÃO CONFIRMADO — não usar em fixture.** Não há rubrica de “seguro de vida” em nenhum dos dois cadernos MG 2019. Os benefícios do 2.3 são: VT, VA/VR, assistência familiar (limpeza); VT, VR, assistência médica/odontológica, cesta básica + taxa de combate à vigilância clandestina (vigilância). |
| 8 | **Adicional noturno — fórmula** | O caderno aplica **proporção de 58,33%** (7/12 h) e **percentual de 40%** (20% × 2 pela hora reduzida), enquanto o texto diz “20% previsto no art. 73”. O motor não tem campo de “proporção”; para reproduzir R$ 515,45 é preciso compor a base (ex.: `nightBase = "883.62"` [2.209,06 × 40%] e `nightRate = "0.583333"`, ou `nightBase = "1288.54"` e `nightRate = "0.40"`). Documentar que é composição derivada, não o percentual literal. |
| 9 | **Módulo 3 não é reproduzível rubrica a rubrica** | O caderno tem multa de 50% do FGTS (40% multa + 10% contribuição social), provisões por CAGED e **crédito negativo** de justa causa (−R$ 4,53 na limpeza / −R$ 6,99 na vigilância). O motor só tem `AVISO_PREVIO_INDENIZADO`, `AVISO_PREVIO_TRABALHADO` e `MULTA_FGTS` (base salário/M1+M2.1, sem rubrica negativa). O total de M3 só fecha com parâmetros derivados ou ajuste do motor. |
| 10 | **Módulo 4 não é reproduzível na forma do caderno** | O caderno calcula por **dias de reposição** (29,4737 dias/ano) sobre M1+M2+M3. O motor calcula percentuais sobre M1. O total de R$ 209,20 (limpeza) / R$ 686,45 (vigilância) só fecha com percentual derivado (ex.: 209,20 ÷ 1.124,50 = 18,6038%) ou mudança do motor. Esse percentual é **derivado**, não publicado. |
| 11 | **Módulo 5 — percentuais do caderno vs. insumos mensalizados** | O caderno usa 1,45% de (M1..M4) para uniforme e 12% para materiais (com dedução de COFINS 9,25%). O motor só aceita itens mensalizados por vida útil. Dá para chegar aos totais (40,08 e 305,41) cadastrando insumos com vida útil 1 mês, mas a memória de cálculo não reproduz a fórmula oficial nem a dedução de COFINS. |
| 12 | **CITL x BDI do motor** | Caderno: `CITL = (1+CI)/(1−T−L) − 1` aplicado ao subtotal (lucro embutido no denominador). Motor: `(S×(1+CI)×(1+L))/(1−T)`. Para bater o total com CI e T oficiais, o `LUCRO` do motor precisa ser derivado: **8,5993%** (limpeza) e **8,0298%** (vigilância), e não 6,79%. Valores derivados por equivalência algébrica — não são o “L” oficial. |
| 13 | **Rateio de chefia de campo (vigilância)** | R$ 208,76 / R$ 252,64 por posto não existe no motor; pode ir como `globalInputs`/parâmetro, mas sem rubrica própria. |
| 14 | **PRD: API 0,42% / APT 1,94% / multa FGTS 3,20%** | **NÃO CONFIRMADO nos cadernos 2019.** Os cadernos MG 2019 usam provisões por CAGED (ex.: 37,01% × base ÷ 12, resultando em M3 de R$ 170,39 na limpeza), não esses percentuais. A origem provável é a metodologia posterior (Cadernos de Logística/Portaria 21.262/2020), que não foi localizada em PDF acessível nesta pesquisa. Não usar 0,42%/1,94% como “reprodução do Caderno 2019”. |
| 15 | **CCT e município** | `municipalityId: "PREENCHER"` e `cctId: "PREENCHER"` nas fixtures. Para MG 2019: CCT MG000034/2019 (limpeza) e MG000665/2019 (vigilância); ISS 5% (capital/regime adotado no caderno). |
| 16 | **Benefícios adicionais no fixture** | `benefits.other[]` existe no motor e é o lugar correto para assistência familiar (50,77), assistência médica/odontológica (111,32) e cesta básica + combate (123,69). |

---

## 6. Recomendação para o teste de aceite do Cenário 1

### 6.1 Caminho recomendado (curto prazo, sem alterar o motor)

1. **Manter** `02`/`01` como estão (rascunho) e **não** transformar `test.todo` em teste aprovado ainda.
2. Criar uma fixture nova (ex.: `fixtures/10-caderno-seges-mg-2019.json`), explicitamente rotulada:
   - `status: "REFERENCE_HISTORICAL_NEEDS_REVIEW"`
   - `source.type: "CADERNO_TECNICO_SEGES"`, `reference: "SEGES/ME — Caderno Técnico Limpeza/Vigilância — MG — 2019 (CCT MG000034/2019 e MG000665/2019)"`
   - aviso: “Referência histórica 2019; valores não vigentes para novas contratações. Não usar em contratos atuais.”
   - `referenceDate: "2019-01-01"`.
3. Preencher com os valores da seção 4 (MG, Cenário Máximo): limpeza `salaryBase 1124.50`, `workingDaysPerMonth 22`, `LUCRO_REAL` 1,65%/7,60%, VT 4,50×2×22, VA 457,60 com coparticipação 91,52, `benefits.other` assistência familiar 50,77; vigilância `salaryBase 1699.28`, `coverageFactor 2`, `dangerRate 0.30`, `nightBase/nightRate` compostos, `workingDaysPerMonth 15`, `LUCRO_PRESUMIDO` 0,65%/3,00%, VT 5,10×2×15, VR 285,00 com desconto 28,50, `other` 111,32 e 123,69.
4. **Escopo do assert:** para não forçar parâmetros derivados, comparar por módulo apenas onde a reprodução é direta e verificável:
   - M1, M2.1, M2.2, M2.3 e M5 (estes com insumos mensalizados) e o preço final M6 com `CUSTO_INDIRETO`, `LUCRO` e tributos de equivalência documentados;
   - totais-alvo: **R$ 4.056,73** (limpeza, por empregado) e **R$ 16.188,01** (vigilância noturno, por posto), tolerância R$ 0,01.
   - M3 e M4: assertir apenas o total do módulo com parâmetros derivados (documentando a derivação) **ou** deixá-los fora do assert até o motor ganhar rubricas específicas. Nunca apresentar os percentuais derivados como “valores oficiais”.
5. Atualizar `fixtures/README.md` com a nota de que a fixture 2019 é referência histórica e que a UF/CCT estão fixadas em MG.

### 6.2 Caminho de fidelidade (médio prazo, exige mudança no motor — fora do escopo desta pesquisa)

Para “reproduzir os Cadernos Técnicos” rubrica a rubrica, o motor precisaria de:
- M3: rubrica de multa de FGTS com base própria, provisão por CAGED e crédito negativo de justa causa;
- M4: cálculo por dias de reposição sobre M1+M2+M3 (em vez de % sobre M1);
- M5: modalidade “percentual sobre M1..M4” + dedução de COFINS;
- M6: opção de CITL pela fórmula FIA `(1+CI)/(1−T−L)`;
- adicional noturno: campo de proporção de horas noturnas (58,33%);
- benefícios adicionais (já suportados por `benefits.other`).

### 6.3 O que NÃO fazer

- Não usar `referenceDate: 2026-01-01` com valores de 2019 como se fossem vigentes.
- Não preencher `insalubrityRate: 0.20` na limpeza nem criar “seguro de vida” sem fonte.
- Não rotular os totais de 2019 como “homologados” para contratos atuais: o próprio Portal de Compras diz que são histórico.
- Não generalizar valores de MG para todo o Brasil.

---

## 7. Anexo — rastreabilidade da extração

- Limpeza MG 2019: PDF baixado de `ufsj.edu.br/portal2-repositorio/File/proad/CT_LIM_MG_2019.pdf` (1.435.998 bytes; 2.282 linhas de texto extraído). Trechos-chave: p. 5 (valores limites, 27/06/2019), p. 6 (M1/CCT), pp. 7–13 (M2), pp. 14–17 (M3), pp. 18–20 (M4), pp. 21–22 (M5), pp. 22–23 (M6 e valor total).
- Vigilância MG 2019: PDF baixado de `ufsj.edu.br/portal2-repositorio/File/proad/CT_VIG_MG_2019%20(1).pdf` (1.632.515 bytes; 2.257 linhas). Trechos-chave: p. 5 (valores limites, 13/08/2019), pp. 6–8 (M1, periculosidade e noturno), pp. 9–17 (M2), p. 22 (M3), p. 26 (M4), p. 28 (M5), pp. 29–31 (M6, rateio de chefia e valor por posto).
- Cópias oficialmente publicadas por universidade federal (UFSJ), com o mesmo cabeçalho e numeração “MINISTÉRIO DA ECONOMIA — SEGES – Caderno Técnico”. As URLs canônicas do gov.br constam da seção 3, com a ressalva de acesso restrito observada em 15/12/2026.

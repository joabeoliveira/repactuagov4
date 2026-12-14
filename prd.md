# PRD PlanilhaGov v2.4

*Sistema de Automação de Planilha de Custos e Formação de Preços, Repactuações e Reajustes para a Administração Pública. Versão 2.4 (Integral), consolidada em dezembro de 2026.*

---

## 0. Controle de Versão e Princípios de Governança

Esta versão consolida integralmente as revisões v2.0 a v2.4:

* **Princípio da Não Obstrução Operacional (v2.2):** O PlanilhaGov é uma ferramenta de apoio técnico à instrução processual. Divergências interpretativas ou escolhas administrativas do servidor **nunca bloqueiam** o preenchimento, o cálculo ou a exportação da planilha; o sistema pré-preenche os parâmetros mais seguros segundo TCU, CGU e SEGES/MGI, exibe alertas orientativos e permite prosseguir livremente mediante registro opcional de justificativa.
* **Catálogo de Modelos Pré-Configurados de PCFP — RF10 (v2.3):** Galeria de templates prontos para as contratações mais frequentes (Limpeza e Conservação, Vigilância Patrimonial Desarmada/Armada, Apoio Administrativo/Recepção, Brigadista Particular, Copeiragem e Manutenção Predial) para que o servidor parta de uma base estruturada e ajuste apenas quantitativos e pisos locais.
* **Interface Oficial de PCFP em Acordeão Recolhível no Passo 2 (v2.4):** Cada posto cadastrado exibe sua Planilha de Custos e Formação de Preços completa (Módulos 1 a 6 e Submódulos 2.1, 2.2, 2.3, 4.1 e 4.2) disposta verticalmente, módulo abaixo de módulo, com botões de expandir/recolher individualmente ou em lote.
* **Exportação Excel (`.xlsx`) Espelhada com Identidade Visual DSGov (Azul Institucional) e Abas Individuais (v2.4):** O arquivo exportado reflete exatamente a interface, com paleta azul do Governo Federal (`#071D41`, `#1351B4`, `#D4E5FF`), fórmulas dinâmicas interligadas e abas dedicadas para: `Resumo Geral`, `Nota Explicativa e Memória`, abas individuais por posto (`Posto 1 - ...`), `P. Aux. VT e VA`, `P. Aux. Uniformes`, `P. Aux. EPI e Materiais`, `Simulação Repact. e Reajuste` e `Conta Vinculada`.
* **Regras Tributárias e Trabalhistas Atualizadas (v2.0/v2.1):** Simples Nacional Anexo IV (INSS 20% + RAT devidos e contribuições a terceiros zeradas), transição tributária IBS/CBS (LC nº 214/2025), desoneração/reoneração gradual (CPRB — Lei nº 14.973/2024), fator de cobertura entre posto e empregado, triagem de cláusulas de CCT (art. 135, § 1º da Lei nº 14.133/2021) e derivação transparente dos percentuais dos Módulos 3 e 4.

---

## 1. Visão Geral e Objetivo

O **PlanilhaGov** é uma aplicação web voltada a servidores públicos das áreas de planejamento da contratação, licitações e gestão/fiscalização de contratos. O sistema automatiza:

1. A elaboração de **Planilhas de Custos e Formação de Preços (PCFP)** de referência para licitações e contratações diretas, tanto **com dedicação exclusiva de mão de obra (DEMO)** quanto **sem DEMO**;
2. A análise comparativa das propostas dos licitantes e verificação de indícios de exequibilidade;
3. Os fluxos de execução contratual: **repactuação por componente**, **reajuste em sentido estrito**, **Conta-Depósito Vinculada**, **medições/IMR** e **acréscimos/supressões**, com versionamento imutável, rastreabilidade e exportação pronta para processos eletrônicos (SEI).

> **Ressalva Institucional Obrigatória:** O PlanilhaGov é uma ferramenta de apoio à decisão administrativa. Seus resultados não substituem a análise técnica da equipe de planejamento nem a manifestação jurídica do órgão, devendo essa ressalva constar na interface e em todos os relatórios exportados.

---

## 2. Base Normativa e Jurisprudencial

### 2.1 Licitações e Contratos Administrativos
* **Lei nº 14.133/2021:**
  * Art. 23 (pesquisa de preços e valor estimado da contratação);
  * Art. 25, §§ 7º e 8º (índice de reajuste com data-base vinculada ao orçamento estimado; distinção entre reajuste em sentido estrito e repactuação);
  * Art. 59 (critérios de julgamento e exequibilidade das propostas);
  * Art. 106 e Art. 107 (contratos de serviços contínuos e prorrogações plurianuais);
  * Art. 121, § 3º (garantias de cumprimento das obrigações trabalhistas: conta vinculada e pagamento pelo fato gerador);
  * Art. 125 (limites de acréscimos e supressões contratuais);
  * Art. 131, parágrafo único (pedido de restabelecimento do equilíbrio econômico-financeiro antes da extinção ou prorrogação);
  * Art. 135, § 1º (repactuação e vedação à vinculação da Administração a disposições de CCT/ACT que tratem de matéria não trabalhista, PLR ou direitos não previstos em lei).
* **IN SEGES/MP nº 5/2017:** Anexo VII-D (estrutura dos Módulos 1 a 6), Anexo XII (Conta-Depósito Vinculada) e Anexos V e VI (Instrumento de Medição de Resultado — IMR).
* **IN SEGES/ME nº 98/2022:** Autoriza a aplicação da IN nº 5/2017, no que couber, às contratações regidas pela Lei nº 14.133/2021.
* **IN SEGES/ME nº 65/2021:** Pesquisa de preços para bens e serviços em geral.
* **IN SEGES/ME nº 73/2022:** Critério de julgamento por menor preço ou maior desconto, inclusive indícios de inexequibilidade.

### 2.2 Legislação Trabalhista, Previdenciária e Setorial
* **Constituição Federal de 1988:** Art. 7º (direitos dos trabalhadores urbanos e rurais).
* **CLT:** Art. 59-A (jornada 12x36), Art. 71, § 4º (intervalo intrajornada), Art. 73 (trabalho noturno e hora reduzida), Art. 192 (insalubridade), Art. 193 (periculosidade) e Art. 487/488 (aviso prévio).
* **Leis Trabalhistas e Previdenciárias:** Lei nº 7.418/1985 (Vale-Transporte e cota de 6%), Lei nº 8.036/1990 (FGTS), Lei nº 8.212/1991 e Decreto nº 3.048/1999 (INSS patronal, RAT por CNAE e FAP), Lei nº 12.506/2011 (aviso prévio proporcional) e Lei nº 13.932/2019 (extinção da contribuição social de 10% sobre o FGTS).
* **Normas Setoriais:** Lei nº 7.102/1983 (segurança privada e vigilância), Lei nº 11.901/2009 (bombeiro civil / brigadista particular) e Normas Regulamentadoras do MTE (NR-15, NR-16, NR-23).
* **Súmulas:** Súmula Vinculante nº 4 do STF (base de cálculo da insalubridade) e Súmula nº 60 do TST (prorrogação da jornada noturna).

### 2.3 Legislação Tributária e Reforma Tributária
* **LC nº 123/2006:** Art. 13, § 3º (isenção de contribuições a terceiros no Simples Nacional) e Art. 18, § 5º-C (Anexo IV — limpeza, vigilância e obras, com recolhimento de CPP patronal fora do DAS).
* **Lei nº 12.546/2011 e Lei nº 14.973/2024:** Desoneração da folha (CPRB) e cronograma de reoneração gradual.
* **LC nº 214/2025:** Instituição do IBS e da CBS, cronograma de transição (2026–2033) e regras específicas para compras governamentais e reequilíbrio de contratos vigentes.

### 2.4 Jurisprudência Consolidada do TCU e Orientações CGU/SEGES
* **Súmula TCU nº 254:** IRPJ e CSLL não podem compor o BDI/CITL.
* **Súmula TCU nº 262:** A desclassificação por inexequibilidade exige oportunidade prévia de demonstração pelo licitante.
* **Acórdão TCU nº 2.622/2013-Plenário:** Composição referencial do BDI e cálculo dos tributos sobre faturamento "por dentro".
* **Acórdão TCU nº 1.186/2017-Plenário:** Eliminação/redução do Aviso Prévio Trabalhado após os primeiros 12 meses de vigência contratual.
* **Cadernos Técnicos SEGES/MGI:** Metodologia de cálculo para serviços de limpeza, vigilância, portaria e apoio administrativo, incluindo adoção de alíquotas efetivas de PIS/COFINS no Lucro Real.

> **Regra de Parametrização Temporal:** Todos os parâmetros normativos (alíquotas previdenciárias, salário-mínimo, cronograma da transição IBS/CBS) residem na tabela `Parametros_Legais_Vigencia`, com `data_inicio`, `data_fim`, `fonte` e `usuario_homologacao`. Nenhum valor legal deve ser fixado diretamente no código-fonte.

---

## 3. Personas e Perfis de Acesso

1. **Equipe de Planejamento:** Cria planilhas de referência a partir do Catálogo de Modelos Pré-Configurados (RF10), da Biblioteca de CCTs ou do zero.
2. **Pregoeiro / Agente de Contratação:** Importa e compara propostas dos licitantes com a planilha de referência e instrui diligências de exequibilidade.
3. **Gestor / Fiscal de Contrato:** Consolida a planilha vencedora como **Base v1.0**, simula repactuações e reajustes, gerencia Conta Vinculada, medições/IMR e termos aditivos.
4. **Controle Interno / Auditoria / Parecerista Jurídico:** Acesso de consulta à memória de cálculo, premissas, fundamentos legais, justificativas registradas e trilha de auditoria.
5. **Administrador de Parâmetros:** Mantém `Parametros_Legais_Vigencia`, `Modelos_PCFP` e a `Biblioteca de CCTs`.

---

## 4. Requisitos Funcionais

### RF01 — Assistente Guiado em 4 Passos com Resumo Financeiro em Tempo Real

A criação de planilhas ocorre em 4 etapas lineares, acompanhadas por um **painel lateral fixo ("Resumo Financeiro em Tempo Real")** exibindo valor mensal estimado, valor global, BDI efetivo e gráfico de composição por módulos.

#### Passo 1 — Escopo, Modelo Prévio e Parâmetros Gerais
* **Atalho Inicial:** Botão **"Iniciar a partir de Modelo Pré-Configurado"** (RF10) ou **"Clonar Planilha Existente"**.
* **Identificação:** Objeto, número do processo SEI, finalidade (*Licitação*, *Contratação Direta*, *Aditivo*) e **data do orçamento estimado** (marco inicial para reajuste).
* **Chave DEMO / Sem DEMO:** Alterna entre o regime completo com dedicação exclusiva (Anexo VII-D) e o regime enxuto por unidade de serviço/demanda.
* **Localidade e Prazo:** Município de prestação (autopreenche ISS e tarifa padrão de VT, ambos editáveis) e vigência em meses. Suporta ISS diferenciado por item em contratos multimunicipais.
* **Perfil Tributário:** *Lucro Real* (com campo para alíquota efetiva de PIS/COFINS e justificativa), *Lucro Presumido*, *Simples Nacional Anexo IV* e *Desonerado/CPRB* (com alíquota e percentual de reoneração vigente no ano).
* **RAT Ajustado (SAT × FAP):** Seleção de CNAE (1%, 2% ou 3%) e FAP (0,50 a 2,00), calculando automaticamente o RAT ajustado.
* **Parâmetros de Reposição (Módulo 4):** Opções para prever substituto na cobertura de férias (Submódulo 4.1.A) e rendição de intervalo intrajornada (Submódulo 4.2).

#### Passo 2 — Postos de Trabalho (DEMO) ou Itens de Serviço (Sem DEMO)
* **Modo DEMO (Layout Oficial de PCFP em Acordeão Recolhível):**
  * **Cards de Postos no Topo:** Permite adicionar, editar, duplicar, remover e alternar rapidamente entre os postos cadastrados (ex.: *Servente de Limpeza*, *Encarregado*, *Vigilante*).
  * **Grade Vertical de PCFP (Módulos 1 a 6 Recolhíveis):** Logo abaixo do posto ativo, a interface exibe a **Planilha de Custos e Formação de Preços completa** organizada verticalmente, **módulo abaixo de módulo** (*Módulo 1*, *Módulo 2 [Submódulos 2.1, 2.2 e 2.3]*, *Módulo 3*, *Módulo 4 [Submódulos 4.1 e 4.2]*, *Módulo 5* e *Módulo 6*). Cada módulo possui controle de **recolher/expandir individualmente** e botões globais **"Expandir Todos" / "Recolher Todos"**, mostrando código, discriminação, percentual/parâmetro, fundamento legal, valor unitário e valor total do posto.
  * **Escala e Fator de Cobertura:** Cada posto define escala (`40h seg-sex`, `44h seg-sex`, `44h seg-sáb`, `12x36 diurno`, `12x36 noturno`, `posto 24h`, `personalizada`) e calcula o **fator de empregados por posto** (ex.: `1` para 40h ou 44h, `2` para 12x36 em 7 dias, `4` para 24h), editável pelo servidor.
  * **Adicionais e Benefícios:** Insalubridade (10%, 20% ou 40% sobre salário-mínimo ou base da CCT), periculosidade (30% sobre salário-base), adicional noturno (20% + hora reduzida 52'30" + prorrogação Súmula 60 TST), Vale-Transporte com dedução legal de 6% sobre o salário-base, Vale-Alimentação com coparticipação e outros benefícios da CCT.
* **Modo Sem DEMO:**
  * Tabela dinâmica de itens de serviço com descrição, unidade de medida (*Hora Técnica, m², Chamado, Unidade, Km*), quantidade mensal e custo direto unitário.

#### Passo 3 — Insumos, Uniformes, EPIs e Equipamentos (Módulo 5)
* Abas organizadas: `Uniformes e EPIs`, `Materiais de Consumo` e `Equipamentos e Depreciação`.
* Fórmulas de mensalização por tipo: materiais de consumo = quantidade mensal × preço unitário; equipamentos = quantidade × max(preço unitário − valor residual, 0) ÷ vida útil em meses; uniformes e EPIs = quantidade × preço unitário ÷ intervalo de reposição em meses. Na interface, equipamentos começam com valor residual zero e esse campo não é solicitado.
* Vinculação **por posto** (multiplicada pela quantidade de postos) ou **rateio global** no contrato, com atalho **"Importar Kit Padrão"** e registro da fonte/data da pesquisa de preços (IN nº 65/2021).

#### Passo 4 — Auditoria Orientativa, Visualização Analítica e Exportação
* **Semáforo Orientativo (Não Bloqueante):** Classifica verificações em *Pontos de Atenção Relevantes* (ex.: salário abaixo do piso da CCT, IRPJ/CSLL no BDI, VT sem desconto de 6%, ISS divergente, vigência cruzando marcos da Reforma Tributária) e *Conferências Aprovadas*. Permite ao servidor registrar justificativa e concluir a exportação sem travas.
* **Alternador de Visão:** *Visão Gerencial* (quadro-resumo por posto/item) e *Visão Analítica* (grade completa dos Módulos 1 a 6 com filtro por posto e modal de memória de cálculo detalhada ao clicar em qualquer rubrica).

---

### RF02 — Motor de Cálculo Puro (Anexo VII-D da IN SEGES/MP nº 5/2017)

Implementado como módulo TypeScript isolado (`src/engine/`), sem acoplamento com a interface, utilizando aritmética decimal exata (`decimal.js`):

* **Módulo 1 — Composição da Remuneração:** Salário-base + periculosidade + insalubridade + adicional noturno/hora reduzida + adicionais previstos em CCT.
* **Módulo 2 — Encargos e Benefícios:**
  * *Submódulo 2.1:* 13º salário ($1/12 = 8,3333\%$) e férias + $1/3$ constitucional ($1/12 + 1/36 = 11,1111\%$) incidentes sobre o Módulo 1 ($19,4444\%$).
  * *Submódulo 2.2:* INSS patronal ($20\%$), Salário-Educação ($2,5\%$), RAT Ajustado ($\text{SAT} \times \text{FAP}$), Sistema S + INCRA ($3,3\%$) e FGTS ($8\%$), aplicados sobre o Módulo 1 e **em cascata sobre o Submódulo 2.1**. No **Simples Nacional — Anexo IV**, INSS ($20\%$) e RAT são mantidos e terceiros são zerados. Na **Desoneração/CPRB**, aplica-se a alíquota reduzida conforme o cronograma da Lei nº 14.973/2024.
  * *Submódulo 2.3:* Vale-Transporte líquido ($\max(0, \text{VT}_{\text{bruto}} - 0,06 \times \text{Salário-Base})$), Vale-Alimentação líquido e benefícios da CCT.
* **Módulo 3 — Provisão para Rescisão:** Percentuais derivados de premissas editáveis (taxa de rotatividade, proporção entre aviso indenizado e trabalhado, proporcionalidade da Lei nº 12.506/2011), reproduzindo por padrão os referenciais dos Cadernos Técnicos (API $0,42\%$, FGTS/multa s/ API, APT $1,94\%$ + encargos Submódulo 2.2, multa de $40\%$ do FGTS $= 3,20\%$, sem a extinta contribuição de $10\%$ da Lei nº 13.932/2019). Na simulação de prorrogação após 12 meses, o APT e seus encargos são zerados/reduzidos conforme Acórdão TCU nº 1.186/2017.
* **Módulo 4 — Reposição do Profissional Ausente:**
  * *Submódulo 4.1:* Substituto em férias ($0,93\%$, opcional e com aviso de não cumulatividade com o Submódulo 2.1 quando não houver substituição efetiva), ausências legais ($0,28\%$), paternidade ($0,02\%$), acidente de trabalho ($0,03\%$), maternidade ($0,07\%$) e incidência do Submódulo 2.2.
  * *Submódulo 4.2:* Substituto na intrajornada ($6,82\%$, opcional) + incidência do Submódulo 2.2.
* **Módulo 5 — Insumos Diversos:** Soma mensalizada de uniformes, EPIs, materiais e depreciação de equipamentos alocados ao posto.
* **Módulo 6 — Custos Indiretos, Tributos e Lucro (CITL / BDI):**
  * Custos Indiretos: $\text{CI} = \text{Subtotal}_{\text{M1..M5}} \times \%\text{CI}$
  * Lucro Bruto: $\text{Lucro} = (\text{Subtotal}_{\text{M1..M5}} + \text{CI}) \times \%\text{Lucro}$
  * Preço com Tributos "Por Dentro" (PIS, COFINS, ISS, CPRB):
    $$\text{Preço}_{\text{Base}} = \frac{\text{Subtotal}_{\text{M1..M5}} + \text{CI} + \text{Lucro}}{1 - (\%\text{PIS} + \%\text{COFINS} + \%\text{ISS} + \%\text{CPRB})}$$
  * Transição Reforma Tributária (IBS/CBS "Por Fora" conforme LC nº 214/2025):
    $$\text{Preço}_{\text{Final}} = \text{Preço}_{\text{Base}} \times (1 + \%\text{CBS} + \%\text{IBS})$$
  * Quando a vigência atravessa marcos da transição tributária, o motor apura o valor mensal por competência.

---

### RF03 — Simulador de Repactuação por Componente e Reajuste por Índice

* **Repactuação:** Permite atualizar separadamente mão de obra (nova CCT, data-base, pisos, adicionais e benefícios por posto ou reajuste em lote) e insumos/materiais, respeitando datas-base próprias, múltiplas CCTs no mesmo contrato e alertas de preclusão (art. 131, parágrafo único da Lei nº 14.133/2021).
* **Reajuste em Sentido Estrito:** Aplicação de índices (`IPCA`, `INPC`, `IGP-M` ou setorial) após o interregno mínimo de 12 meses contado do orçamento estimado (art. 25, § 7º). Em contratos DEMO, incide por padrão apenas sobre o Módulo 5 (+ BDI), alertando sobre bis in idem caso habilitado manualmente para mão de obra.
* **Cálculo de Retroativos:** Apura diferenças mês a mês (integral ou pro-rata, e integrado às medições reais de RF06).
* **Promoção de Versão:** Converte a simulação aprovada em nova versão vigente (`v2.0`, `v3.0`...), gravando registro imutável em `Historico_Versoes`.

---

### RF04 — Análise de Propostas de Licitantes e Exequibilidade

* Importa a planilha do licitante (`.xlsx` padrão do sistema ou digitação) e compara rubrica por rubrica com a planilha de referência.
* Sinaliza divergências (piso salarial inferior à CCT, Submódulo 2.2 incompatível com o regime tributário, lucro/CI zerados ou negativos, tributos incorretos) e calcula o patamar referencial da IN nº 73/2022, gerando **minuta de diligência** (Súmula TCU nº 262) sem desclassificação automática.

---

### RF05 — Conta-Depósito Vinculada e Pagamento pelo Fato Gerador

* Calcula automaticamente os percentuais de retenção mensal (13º salário, férias + $1/3$, multa do FGTS e incidência do Submódulo 2.2) conforme o Anexo XII da IN nº 5/2017.
* Registra retenções mensais, liberações (férias, 13º e rescisões) e saldos por posto/empregado, além de suportar a alternativa de **pagamento pelo fato gerador** (art. 121, § 3º da Lei nº 14.133/2021).

---

### RF06 — Medição Mensal, IMR e Glosas

* Registro mensal de postos efetivamente ocupados, faltas sem cobertura e pontuação do Instrumento de Medição de Resultado (IMR), calculando glosas automáticas e alimentando a base real de cálculo de retroativos (RF03).

---

### RF07 — Biblioteca de CCTs e Triagem Orientativa de Cláusulas

* Cadastro centralizado de Convenções Coletivas com número de registro no Mediador/MTE, vigência e classificação orientativa das cláusulas econômicas conforme o **art. 135, § 1º da Lei nº 14.133/2021**:
  1. *Obrigatória trabalhista* (incorporada automaticamente);
  2. *Depende de análise / justificativa* (incorporada com campo de motivação);
  3. *Vedada / não vinculante à Administração* (sinalizada com alerta orientativo, podendo ser habilitada apenas mediante justificativa expressa).

---

### RF08 — Alterações Contratuais (Acréscimos e Supressões)

* Simula inclusão ou supressão de postos/itens, monitora o percentual acumulado frente aos limites do **art. 125 da Lei nº 14.133/2021** (25% para serviços/compras; 50% para reforma de edifício/equipamento) e gera o quadro comparativo do termo aditivo.

---

### RF09 — Exportação Excel (`.xlsx`) com Identidade DSGov e Memória PDF/A

* **Arquivo Excel (`.xlsx`) Espelhado:**
  * **Paleta Visual Institucional (Governo Federal / DSGov):** Cabeçalho principal em Azul Marinho (`#071D41`), barras de módulos em Azul Gov.br (`#1351B4`), submódulos e totais em Azul Suave (`#D4E5FF` / `#EDF5FF`) com texto escuro de alto contraste e bordas padronizadas.
  * **Abas Interligadas por Fórmulas (`ARRED` / `SOMA`):**
    1. `Resumo Geral`: Dados da contratação e quadro consolidado vinculado por fórmula às abas de cada posto;
    2. `Nota Explicativa e Memória`: Notas metodológicas, justificativas e memória de cálculo rubrica por rubrica com fundamento legal;
    3. `Posto 1 - [Cargo]`, `Posto 2 - [Cargo]`...: Uma aba individual por posto espelhando fielmente os Módulos 1 a 6 e vinculada às planilhas auxiliares;
    4. `P. Aux. VT e VA`: Detalhamento de tarifas, dias úteis, cota de 6%, VA e benefícios CCT;
    5. `P. Aux. Uniformes`: Rateio mensal por vida útil de uniformes e vestimentas;
    6. `P. Aux. EPI e Materiais`: Rateio mensal de EPIs, materiais e depreciação de equipamentos;
    7. `Simulação Repact. e Reajuste`: Comparativo Base × Simulado e memória de parcelas retroativas;
    8. `Conta Vinculada` (quando habilitada).
* **Relatório PDF/A para SEI:** Documento formatado com premissas, resumo gerencial, tabela analítica com fundamentos legais, notas registradas pelo servidor e ressalva institucional.

---

### RF10 — Catálogo de Modelos Pré-Configurados de PCFP

Galeria acessível no início da criação da planilha com modelos baseados nos Cadernos Técnicos da SEGES/MGI e legislação setorial, pré-preenchidos para rápida adaptação pelo usuário:

| Modelo Pré-Configurado | Regime | Postos / Itens Típicos | Parâmetros Pré-Carregados |
| :--- | :--- | :--- | :--- |
| **1. Limpeza, Asseio e Conservação** | DEMO | Servente 44h, Encarregado 44h | Insalubridade 20%, kit de uniformes/EPIs, saneantes e enceradeiras. |
| **2. Vigilância Patrimonial Desarmada** | DEMO | Vigilante 12x36 Diurno, Vigilante 12x36 Noturno | Periculosidade 30% (Lei nº 7.102/83), adicional noturno/hora reduzida, fator cobertura 2x, uniformes e rádio comunicador. |
| **3. Vigilância Patrimonial Armada** | DEMO | Vigilante Armado 12x36 Diurno/Noturno | Periculosidade 30%, depreciação de armamento/colete balístico e reciclagem periódica. |
| **4. Apoio Administrativo / Recepção** | DEMO | Recepcionista 44h, Assistente Administrativo 44h | Sem adicionais de risco, uniformes sociais, VT/VA padrão. |
| **5. Brigadista Particular (Prevenção e Combate a Incêndio)** | DEMO | Brigadista 12x36 Diurno/Noturno, Chefe de Brigada | Periculosidade 30% (Lei nº 11.901/2009), EPIs antichama e equipamentos de primeiros socorros. |
| **6. Copeiragem e Garçom** | DEMO | Copeira 44h, Garçom 44h | Uniformes específicos, utensílios e insumos de copa. |
| **7. Manutenção Predial sob Demanda** | Sem DEMO | Eletricista, Encanador, Pedreiro (Hora Técnica) | Modo enxuto sem encargos DEMO, composição de hora técnica, materiais e BDI. |

---

## 5. Requisitos Não Funcionais

* **Precisão Matemática:** Uso obrigatório de aritmética decimal (`decimal.js`), com arredondamento padronizado em 2 casas decimais (`ROUND_HALF_UP`) por rubrica antes das totalizações, replicado identicamente nas fórmulas `ARRED` do Excel.
* **Versionamento e Auditabilidade:** Snapshots imutáveis a cada versão aprovada e trilha de auditoria (`usuario`, `data_hora`, `campo`, `valor_anterior`, `valor_novo`, `justificativa`).
* **Acessibilidade e Identidade Visual:** Conformidade com o Padrão Digital de Governo (**DSGov / Gov.br**) e diretrizes **eMAG**, layout responsivo e feedback financeiro instantâneo sem necessidade de digitação de fórmulas.
* **Stack Tecnológica Recomendada:** Frontend em **React + TypeScript + Tailwind CSS**; Motor de Cálculo isolado em **TypeScript + decimal.js**; Exportação via **ExcelJS** (com estilos e fórmulas); Backend/Persistência em **PostgreSQL** (`Parametros_Legais_Vigencia`, `Modelos_PCFP`, `CCTs_Categorias`, `Planilhas`, `Postos`, `Insumos`, `Medicoes`, `Conta_Vinculada`, `Historico_Versoes`).

---

## 6. Critérios de Aceite e Casos de Teste Automatizados

O motor de cálculo deve validar todos os 9 cenários abaixo com tolerância máxima de $\text{R\$ } 0,01$ por rubrica:

1. **Reprodução de Cadernos Técnicos SEGES:** Simulação de 1 posto de Limpeza 44h e 1 posto de Vigilância 12x36 reproduzindo os referenciais oficiais.
2. **Simples Nacional — Anexo IV:** INSS ($20\%$) e RAT presentes; terceiros (Salário-Educação, Sistema S, SEBRAE, INCRA) zerados; tributos do Módulo 6 restritos às parcelas de PIS, COFINS e ISS do DAS.
3. **Fator de Cobertura por Escala:** Posto 12x36 (7 dias) multiplica o custo individual por 2 empregados; posto 24h multiplica por 4 empregados.
4. **Prorrogação após 12 Meses:** Versão gerada para prorrogação zera/reduz o Aviso Prévio Trabalhado e seus reflexos (Acórdão TCU nº 1.186/2017) mantendo intactas as demais rubricas.
5. **Transição Tributária Plurianual (LC nº 214/2025):** Contratos cuja vigência atravessa janeiro de 2027 (transição PIS/COFINS $\rightarrow$ CBS) e janeiro de 2029 (transição ISS $\rightarrow$ IBS) calculam preços mensais diferenciados por competência.
6. **Paridade Excel (`.xlsx`):** O arquivo exportado, ao ser recalculado no Excel/LibreOffice, apresenta exatamente os mesmos totais do motor.
7. **Não Obstrução com Alertas Orientativos:** Planilhas com parâmetros atípicos exibem alertas claros e permitem exportação mediante confirmação/justificativa.
8. **Teto Legal de Vale-Transporte:** Quando $6\%$ do salário-base supera o custo mensal das passagens, o Vale-Transporte líquido da planilha resulta em $\text{R\$ } 0,00$ (nunca negativo).
9. **Carregamento de Modelo Pré-Configurado (RF10):** Selecionar qualquer modelo do catálogo popula instantaneamente escopo, postos, adicionais e kit de insumos com cálculo válido.

---

## 7. Roadmap de Implementação

1. **Fase 1 — Motor de Cálculo e Suíte de Testes:** Módulo TypeScript puro com `decimal.js`, parâmetros versionados por vigência e painel visual executando os 9 casos de teste da Seção 6.
2. **Fase 2 — Assistente (Passos 1 a 3), Catálogo de Modelos e PCFP Recolhível:** Interface DSGov com painel financeiro lateral, Catálogo de Modelos (RF10), Biblioteca de CCTs com triagem orientativa (RF07) e grade vertical recolhível dos Módulos 1 a 6 no Passo 2.
3. **Fase 3 — Auditoria Orientativa e Exportações DSGov:** Passo 4 com semáforo não bloqueante, visão analítica com modal de memória por rubrica, exportação `.xlsx` completa (abas individuais por posto e planilhas auxiliares) e relatório PDF/A para SEI.
4. **Fase 4 — Gestão Contratual:** Simulador de repactuação por componente e reajuste por índice (RF03), medições/IMR (RF06), Conta-Depósito Vinculada (RF05) e aditivos de acréscimo/supressão (RF08).
5. **Fase 5 — Julgamento de Licitação:** Análise comparativa de propostas e diligência de exequibilidade (RF04).

---

## 8. Prompts Faseados para a LLM

Utilize um prompt por etapa na **LLM**, mantendo este PRD anexado:

* **Prompt da Fase 1 (Motor + Testes Visuais):**
  > "Atue como engenheiro de software sênior especialista em contratações públicas brasileiras. Com base no PRD PlanilhaGov v2.4 anexo, implemente o motor de cálculo puro descrito na Seção 4 (RF02) em TypeScript utilizando `decimal.js`, buscando todos os percentuais normativos de uma tabela de parâmetros com vigência temporal (nunca hardcoded). Cada rubrica deve retornar valor, base, percentual, fórmula e fundamento legal. Crie também uma tela inicial simples que execute e exiba o resultado (Pass/Fail e valores apurados) dos 9 casos de teste da Seção 6."

* **Prompt da Fase 2 (Assistente, Modelos Pré-Configurados e PCFP Recolhível):**
  > "Mantendo intacto o motor de cálculo da Fase 1, construa a interface em React + TypeScript com identidade visual do Governo Federal (DSGov — azul institucional `#071D41` e `#1351B4`), contendo o assistente dos Passos 1 a 3 (RF01), o painel lateral fixo de resumo financeiro em tempo real, o Catálogo de Modelos Pré-Configurados (RF10), a Biblioteca de CCTs com triagem orientativa (RF07) e a exibição da Planilha de Custos e Formação de Preços completa (Módulos 1 a 6) em acordeão vertical recolhível dentro do Passo 2."

* **Prompt da Fase 3 (Auditoria Orientativa e Exportação Excel/PDF):**
  > "Implemente o Passo 4 (semáforo orientativo não bloqueante, visão gerencial e visão analítica com modal de memória de cálculo por rubrica) e as exportações do RF09: arquivo Excel (`.xlsx`) com identidade visual azul do Governo Federal, fórmulas dinâmicas (`SOMA`/`ARRED`) e abas separadas para `Resumo Geral`, `Nota Explicativa e Memória`, abas individuais por posto (`Posto 1 - ...`), `P. Aux. VT e VA`, `P. Aux. Uniformes` e `P. Aux. EPI e Materiais`, além da memória de cálculo formatada para impressão/PDF no SEI."

* **Prompt da Fase 4 (Gestão Contratual):**
  > "Implemente o simulador de repactuação por componente e reajuste por índice (RF03), medições mensais e IMR (RF06), Conta-Depósito Vinculada (RF05) e alterações contratuais de acréscimo/supressão (RF08), com histórico imutável de versões."

* **Prompt da Fase 5 (Análise de Propostas):**
  > "Implemente o módulo de análise de propostas de licitantes e verificação de indícios de exequibilidade (RF04), utilizando o motor existente para recalcular a proposta e gerar minuta de diligência."

---

## 9. Parâmetros Referenciais Consolidados (TCU / CGU / SEGES)

Para garantir agilidade sem travar o servidor, o sistema inicia com os seguintes valores referenciais pré-configurados (todos editáveis pelo usuário):

* **Salário-Mínimo Nacional Base (Insalubridade):** Atualizado via `Parametros_Legais_Vigencia` (Súmula Vinculante nº 4/STF).
* **Aviso Prévio Proporcional e Multa FGTS:** Premissas padrão alinhadas aos Cadernos Técnicos SEGES/MGI (API $0,42\%$, APT $1,94\%$, Multa FGTS $3,20\%$ — Lei nº 13.932/2019), com redução automática do APT após 12 meses na prorrogação (Acórdão TCU nº 1.186/2017).
* **Faixas Orientativas de BDI/CITL:** Custos Indiretos de referência entre $2,00\%$ e $5,00\%$ e Lucro Bruto de referência entre $5,00\%$ e $8,00\%$ (Acórdão TCU nº 2.622/2013), gerando apenas alerta informativo caso o usuário adote percentuais fora da faixa.
* **Indício de Inexequibilidade (IN nº 73/2022):** Parâmetro configurável (padrão $75\%$ do valor orçado para obras/engenharia e $50\%$ a $70\%$ configurável pelo órgão para serviços comuns), sempre encaminhando para diligência (Súmula TCU nº 262).
* **Transição Reforma Tributária (LC nº 214/2025):** Tabela parametrizada por ano-calendário (`2026` alíquota-teste $0,9\%$ CBS e $0,1\%$ IBS compensáveis; `2027` entrada plena da CBS e extinção de PIS/COFINS; `2029–2033` transição gradual ISS $\rightarrow$ IBS), com cálculo por fora nas compras governamentais.

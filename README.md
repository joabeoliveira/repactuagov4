# PlanilhaGov

Aplicação demonstrativa para elaboração de planilhas de custos e formação de preços. A interface Next.js usa o motor TypeScript existente para o cenário DEMO.

## Requisitos

- Node.js 26
- npm 11

## Desenvolvimento e validação

```bash
npm ci
npm run dev
```

O servidor local fica disponível em `http://localhost:3000`. Os comandos de validação são:

```bash
npm run typecheck
npm test
npm run build
npm start
```

## Insumos no cenário DEMO

O Passo 3 cadastra uniformes e EPIs, materiais e equipamentos. O custo mensal de cada item é a quantidade multiplicada pela diferença entre valor unitário e residual, dividida pela vida útil em meses. Se o valor residual superar o preço, a diferença é limitada a zero e um alerta é exibido.

Escolha a alocação por empregado (quantidade de postos × fator de cobertura), por posto (quantidade de postos) ou global. No rateio global, selecione os postos elegíveis: o peso é a quantidade de postos × fator de cobertura, sem exclusões automáticas. O total mensal é distribuído proporcionalmente, com os centavos restantes atribuídos aos maiores restos, respeitando a ordem dos postos em empates. A memória mostra os valores por posto antes de custos indiretos, lucro e tributos. Informe também a fonte, data e fundamento da alocação; a ausência de fonte gera alerta.

Os valores de insumos são mensalizados e arredondados por item; a parcela de custos indiretos, lucro e tributos é calculada sobre o valor alocado a cada grupo de postos. Os valores por empregado são aproximações quando um rateio não pode ser representado em centavos por empregado. Critérios e arredondamentos são demonstrativos e devem ser conferidos contra o edital e homologados por especialista.

## Auditoria orientativa

O Passo 4 apresenta os alertas já emitidos pelo motor e permite registrar justificativas opcionais durante a sessão. Mensagens idênticas são agrupadas; se o cenário mudar, as justificativas devem ser revisadas. Justificativas de alertas ausentes do resultado atual permanecem disponíveis para consulta até o reinício ou fechamento da sessão.

Esta auditoria é parcial: a ausência de alertas não comprova conformidade, e um cálculo inválido pode impedir a execução de verificações. A visão analítica e as exportações ainda não estão disponíveis.

## Implantação no EasyPanel

Crie um serviço **App** apontando para a raiz do repositório e selecione o `Dockerfile`. Configure o domínio para a porta interna `3000`; o container escuta em `0.0.0.0` e possui healthcheck em `/api/health`.

Esta versão é um protótipo: não possui autenticação, API de negócio, banco de dados ou persistência. Os valores do modelo inicial são demonstrativos e não homologados; dados inseridos ficam somente na sessão do navegador e desaparecem ao recarregar ou fechar a página. Não use resultados para instruir processos sem revisão e homologação.

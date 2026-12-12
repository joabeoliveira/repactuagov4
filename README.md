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

## Implantação no EasyPanel

Crie um serviço **App** apontando para a raiz do repositório e selecione o `Dockerfile`. Configure o domínio para a porta interna `3000`; o container escuta em `0.0.0.0` e possui healthcheck em `/api/health`.

Esta versão é um protótipo: não possui autenticação, API de negócio, banco de dados ou persistência. Os valores do modelo inicial são demonstrativos e não homologados; dados inseridos ficam somente na sessão do navegador e desaparecem ao recarregar ou fechar a página. Não use resultados para instruir processos sem revisão e homologação.

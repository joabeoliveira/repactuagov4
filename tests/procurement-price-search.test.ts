import assert from 'node:assert/strict';
import test from 'node:test';
import { searchProcurementPrices, type ProcurementFetcher } from '../src/server/procurement-price-search';

const base = {
  idCompraItem: '7893210600069202500001',
  idContratacaoPNCP: '00394502000144-1-014363/2025',
  descricaodetalhada: 'Serviço de limpeza e conservação predial',
  unidadeMedida: 'm²',
  quantidadeResultado: 100,
  valorUnitarioResultado: 12.5,
  valorUnitarioEstimado: 15,
  dataResultado: '2025-03-04 00:00:00.0000000',
  dataInclusaoPncp: '2025-03-03T00:00:00',
  situacaoCompraItemNome: 'Homologado',
  temResultado: true,
  municipioNome: 'Feira de Santana/BA',
};

function fakeFetcher(rows: unknown[], seen: URL[]): ProcurementFetcher {
  return async (input) => {
    seen.push(input);
    return new Response(JSON.stringify({ resultado: rows, totalPaginas: 1 }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
}

test('queries item endpoint and maps descriptions, units and structured result prices', async () => {
  const seen: URL[] = [];
  const records = await searchProcurementPrices({ query: 'limpeza predial', dateFrom: '2025-01-01', dateTo: '2025-12-31', municipality: 'Feira de Santana' }, fakeFetcher([base], seen));
  assert.ok(seen[0]);
  assert.equal(seen[0].origin + seen[0].pathname, 'https://dadosabertos.compras.gov.br/modulo-contratacoes/2_consultarItensContratacoes_PNCP_14133');
  assert.equal(seen[0].searchParams.get('dataInclusaoPncpInicial'), '2025-01-01');
  assert.equal(seen[0].searchParams.get('tamanhoPagina'), '100');
  assert.equal(records.length, 1);
  assert.equal(records[0]?.price, 12.5);
  assert.equal(records[0]?.priceKind, 'homologated');
  assert.equal(records[0]?.quantity, 100);
  assert.equal(records[0]?.unit, 'm²');
  assert.equal(records[0]?.municipality, 'Feira de Santana/BA');
  assert.equal(records[0]?.url, 'https://pncp.gov.br/app/editais/00394502000144/2025/14363');
});

test('marks estimated values distinctly and filters out canceled, undated, and unlinked rows', async () => {
  const rows = [
    { ...base, valorUnitarioResultado: null },
    { ...base, situacaoCompraItemNome: 'Cancelado' },
    { ...base, dataResultado: null, dataInclusaoPncp: null },
    { ...base, idContratacaoPNCP: 'invalid-id' },
    { ...base, dataResultado: '2024-12-31' },
  ];
  const results = await searchProcurementPrices({ query: 'limpeza', dateFrom: '2025-01-01', dateTo: '2025-12-31' }, fakeFetcher(rows, []));
  assert.equal(results.length, 1);
  assert.equal(results[0]?.price, 15);
  assert.equal(results[0]?.priceKind, 'estimated');
});

test('rejects invalid date ranges without making a request', async () => {
  let requested = false;
  const fetcher: ProcurementFetcher = async () => { requested = true; throw new Error('unexpected request'); };
  await assert.rejects(searchProcurementPrices({ query: 'limpeza', dateFrom: '2025-12-31', dateTo: '2025-01-01' }, fetcher), /intervalo de datas/);
  await assert.rejects(searchProcurementPrices({ query: 'limpeza', dateFrom: '2024-12-13', dateTo: '2025-12-14' }, fetcher), /não pode exceder 365 dias/);
  assert.equal(requested, false);
});

test('samples pages across the full API result set when text search is local', async () => {
  const seen: URL[] = [];
  const fetcher: ProcurementFetcher = async (input) => {
    seen.push(input);
    return new Response(JSON.stringify({ resultado: [base], totalPaginas: 100 }), { status: 200 });
  };
  await searchProcurementPrices({ query: 'limpeza predial', dateFrom: '2025-01-01', dateTo: '2025-12-31', maxPages: 5 }, fetcher);
  assert.deepEqual(seen.map((url) => url.searchParams.get('pagina')).sort((a, b) => Number(a) - Number(b)), ['1', '25', '50', '75', '100']);
});

test('matches common item wording variants for uniforms and hearing-protection EPIs', async () => {
  const rows = [
    { ...base, idCompraItem: 'uniforme-polo', descricaodetalhada: 'Camisa polo branca, manga curta, para uniforme profissional' },
    { ...base, idCompraItem: 'epi-auditivo', descricaodetalhada: 'Protetor auditivo tipo plug para proteção auricular' },
  ];
  const polo = await searchProcurementPrices({ query: 'Blusa polo branca', dateFrom: '2025-01-01', dateTo: '2025-12-31' }, fakeFetcher(rows, []));
  const hearing = await searchProcurementPrices({ query: 'Protetor auricular', dateFrom: '2025-01-01', dateTo: '2025-12-31' }, fakeFetcher(rows, []));
  assert.deepEqual(polo.map(({ id }) => id), ['uniforme-polo:item']);
  assert.deepEqual(hearing.map(({ id }) => id), ['epi-auditivo:item']);
});

test('permits a bounded ten-page sample for broad national item searches', async () => {
  const seen: URL[] = [];
  const fetcher: ProcurementFetcher = async (input) => {
    seen.push(input);
    return new Response(JSON.stringify({ resultado: [base], totalPaginas: 100 }), { status: 200 });
  };
  await searchProcurementPrices({ query: 'limpeza predial', dateFrom: '2025-01-01', dateTo: '2025-12-31', maxPages: 10 }, fetcher);
  assert.equal(seen.length, 10);
  assert.equal(seen[0]?.searchParams.get('pagina'), '1');
  assert.equal(seen.at(-1)?.searchParams.get('pagina'), '100');
});

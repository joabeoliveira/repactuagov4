if (typeof window !== 'undefined') {
  throw new Error('procurement-price-search só pode ser carregado no servidor.');
}

/** Structured public purchase records from Compras.gov.br's PNCP open-data API. */
export type ProcurementPriceRecord = {
  id: string;
  source: 'Compras.gov.br / PNCP';
  description: string;
  unit: string | null;
  price: number;
  priceKind: 'homologated' | 'estimated';
  quantity: number | null;
  date: string;
  municipality: string | null;
  url: string;
};

export type ProcurementPriceSearchOptions = {
  query: string;
  dateFrom: string;
  dateTo: string;
  municipality?: string;
  maxPages?: number;
};

type JsonRecord = Record<string, unknown>;
export type ProcurementFetcher = (input: URL, init?: RequestInit) => Promise<Response>;

const API = 'https://dadosabertos.compras.gov.br/modulo-contratacoes/2_consultarItensContratacoes_PNCP_14133';
const PAGE_SIZE = 100;

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
function num(value: unknown): number | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}
function sourceDay(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(value)) return null;
  const day = value.slice(0, 10);
  const parsed = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === day ? day : null;
}
function validDate(value: string): boolean {
  return sourceDay(value) === value.slice(0, 10);
}
function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
}
const SEARCH_EQUIVALENTS: Record<string, string[]> = {
  blusa: ['camisa', 'camiseta'],
  camisa: ['blusa', 'camiseta'],
  camiseta: ['blusa', 'camisa'],
  auricular: ['auditivo', 'auditiva', 'abafador', 'plug'],
  auditivo: ['auricular', 'abafador', 'plug'],
  auditiva: ['auricular', 'abafador', 'plug'],
  abafador: ['auricular', 'auditivo', 'auditiva'],
  plug: ['auricular', 'auditivo', 'auditiva'],
  branca: ['branco'],
  branco: ['branca'],
};

function queryGroups(query: string): string[][] {
  return [...new Set(normalize(query).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 2))]
    .map((word) => [word, ...(SEARCH_EQUIVALENTS[word] ?? [])]);
}
function pncpUrl(record: JsonRecord): string | null {
  const raw = str(record.idContratacaoPNCP);
  // Current Compras.gov.br item rows publish CNPJ-modality-sequencial/year.
  const match = raw?.match(/^(\d{14})-\d+-(\d+)\/(\d{4})$/);
  if (!match?.[1] || !match[2] || !match[3]) return null;
  const sequence = match[2].replace(/^0+(?=\d)/, '');
  const url = new URL(`/app/editais/${match[1]}/${match[3]}/${sequence}`, 'https://pncp.gov.br');
  return url.href;
}
function mapRecord(value: unknown): ProcurementPriceRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as JsonRecord;
  const situation = normalize(str(row.situacaoCompraItemResultadoNome) ?? str(row.situacaoCompraItemNome) ?? '');
  if (situation.includes('cancel') || situation.includes('anulad') || Number(row.situacaoCompraItemResultadoId) === 2 || str(row.dataCancelamentoPncp) || str(row.dataCancelamento)) return null;
  const description = str(row.descricaodetalhada) ?? str(row.descricaoResumida);
  const resultDate = sourceDay(row.dataResultadoPncp) ?? sourceDay(row.dataResultado);
  const inclusionDate = sourceDay(row.dataInclusaoPncp);
  const date = resultDate ?? inclusionDate;
  const url = pncpUrl(row);
  if (!description || !date || !url) return null;
  const price = num(row.valorUnitarioHomologado) ?? num(row.valorUnitarioResultado);
  const priceKind = price ? 'homologated' : 'estimated';
  const finalPrice = price ?? num(row.valorUnitarioEstimado);
  if (!finalPrice) return null;
  return {
    id: `${str(row.idCompraItem) ?? row.idContratacaoPNCP}:${String(row.sequencialResultado ?? 'item')}`,
    source: 'Compras.gov.br / PNCP',
    description,
    unit: str(row.unidadeMedida),
    price: finalPrice,
    priceKind,
    quantity: num(row.quantidadeHomologada) ?? num(row.quantidadeResultado) ?? num(row.quantidade),
    date,
    municipality: str(row.municipioNome) ?? str(row.unidadeOrgaoMunicipioNome) ?? str(row.municipio),
    url,
  };
}

/**
 * Query the item endpoint, which joins descriptions, units and result values.
 * Pages are sampled across the filtered date range because this national API
 * does not offer a free-text item-description filter.
 */
export async function searchProcurementPrices(
  options: ProcurementPriceSearchOptions,
  fetcher: ProcurementFetcher = fetch,
): Promise<ProcurementPriceRecord[]> {
  const query = options.query.trim();
  if (!query) return [];
  if (!validDate(options.dateFrom) || !validDate(options.dateTo) || options.dateFrom > options.dateTo) {
    throw new Error('Informe um intervalo de datas válido.');
  }
  const periodDays = (Date.parse(`${options.dateTo.slice(0, 10)}T00:00:00Z`) - Date.parse(`${options.dateFrom.slice(0, 10)}T00:00:00Z`)) / 86_400_000;
  if (periodDays > 365) throw new Error('O intervalo de consulta não pode exceder 365 dias.');
  const requestedPages = options.maxPages ?? 3;
  const maxPages = Number.isFinite(requestedPages) ? Math.max(1, Math.min(10, Math.floor(requestedPages))) : 3;
  const groups = queryGroups(query);
  const ranked = new Map<string, { record: ProcurementPriceRecord; matches: number }>();
  const getPage = async (page: number) => {
    const url = new URL(API);
    url.searchParams.set('pagina', String(page));
    url.searchParams.set('tamanhoPagina', String(PAGE_SIZE));
    url.searchParams.set('dataInclusaoPncpInicial', options.dateFrom.slice(0, 10));
    url.searchParams.set('dataInclusaoPncpFinal', options.dateTo.slice(0, 10));
    const response = await fetcher(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error(`A consulta ao Compras.gov.br falhou (HTTP ${response.status}).`);
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object' || !Array.isArray((body as JsonRecord).resultado)) return { result: [], totalPages: 1 };
    return {
      result: (body as JsonRecord).resultado as unknown[],
      totalPages: Math.max(1, Math.floor(Number((body as JsonRecord).totalPaginas) || 1)),
    };
  };
  const firstPage = await getPage(1);
  const pageNumbers = firstPage.totalPages <= maxPages || maxPages === 1
    ? Array.from({ length: Math.min(firstPage.totalPages, maxPages) }, (_, index) => index + 1)
    : Array.from({ length: maxPages }, (_, index) => 1 + Math.floor(index * (firstPage.totalPages - 1) / (maxPages - 1)));
  const pages = [firstPage, ...await Promise.all(pageNumbers.slice(1).map(getPage))];
  for (const { result } of pages) {
    for (const raw of result) {
      const record = mapRecord(raw);
      if (!record) continue;
      const recordDay = record.date;
      if (recordDay < options.dateFrom || recordDay > options.dateTo) continue;
      const descWords = new Set(normalize(record.description).split(/[^\p{L}\p{N}]+/u).filter(Boolean));
      const matchedWords = groups.filter((group) => group.some((word) => descWords.has(word))).length;
      if (groups.length && matchedWords < Math.min(2, groups.length)) continue;
      if (options.municipality && (!record.municipality || !normalize(record.municipality).includes(normalize(options.municipality)))) continue;
      const previous = ranked.get(record.id);
      if (!previous || matchedWords > previous.matches) ranked.set(record.id, { record, matches: matchedWords });
    }
  }
  return [...ranked.values()]
    .sort((left, right) => right.matches - left.matches || right.record.date.localeCompare(left.record.date))
    .map(({ record }) => record);
}

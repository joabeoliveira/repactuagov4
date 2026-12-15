import { POST as exportPost } from "../xlsx/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Exportação do relatório em PDF (A4). Reaproveita exatamente a mesma rota, o
 * mesmo modelo de dados e as mesmas validações da planilha XLSX: o caminho da
 * requisição (/api/export/pdf) é que define o formato de saída.
 */
export async function POST(request: Request): Promise<Response> {
  return exportPost(request);
}

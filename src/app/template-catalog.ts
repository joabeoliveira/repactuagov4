import type { CalculationInput, InputItem, PostInput, ServiceItemInput } from "@/engine/types";
import { createDemoInput } from "./demo-input";

export type PcfpTemplate = {
  id: string;
  title: string;
  description: string;
  regime: "DEMO" | "SEM_DEMO";
  roles: Array<{ code: string; role: string; schedule: string; coverageFactor: string }>;
  /** Itens de serviço do modelo Sem DEMO (unidade, quantidade e custo direto unitário). */
  serviceItems?: Array<Pick<ServiceItemInput, "code" | "description" | "unit" | "monthlyQuantity" | "directUnitCost">>;
  kit: Array<Pick<InputItem, "code" | "label" | "category" | "unit" | "usefulLifeMonths" | "replacementFrequencyMonths" | "technicalSpecification">>;
  status: "DISPONIVEL" | "EM_DESENVOLVIMENTO";
};

const kit = {
  cleaning: [
    { code: "UNIF-BASE", label: "Uniforme operacional", category: "UNIFORMES", unit: "conjunto", usefulLifeMonths: "6", replacementFrequencyMonths: "6", technicalSpecification: "Definir composição, grade e frequência conforme contratação." },
    { code: "EPI-BASE", label: "Calçado de proteção", category: "EPI", unit: "par", usefulLifeMonths: "12", replacementFrequencyMonths: "12", technicalSpecification: "Especificar o EPI e conferir CA aplicável antes do uso." },
    { code: "MAT-SANEANTE", label: "Saneante de limpeza", category: "MATERIAIS", unit: "litro", usefulLifeMonths: "1", technicalSpecification: "Informar produto, concentração, unidade de compra e consumo." },
  ],
  security: [
    { code: "UNIF-VIG", label: "Uniforme de vigilância", category: "UNIFORMES", unit: "conjunto", usefulLifeMonths: "12", replacementFrequencyMonths: "12", technicalSpecification: "Definir composição e frequência conforme instrumento e contrato." },
    { code: "EQ-RADIO", label: "Rádio comunicador", category: "EQUIPAMENTOS", unit: "unidade", usefulLifeMonths: "36", technicalSpecification: "Definir especificação e quantidade conforme estudo da contratação." },
  ],
  admin: [
    { code: "UNIF-ADM", label: "Vestuário de identificação", category: "UNIFORMES", unit: "conjunto", usefulLifeMonths: "12", replacementFrequencyMonths: "12", technicalSpecification: "Opcional; descrever somente se previsto no contrato." },
  ],
  brigade: [
    { code: "UNIF-BRIG", label: "Uniforme operacional de brigada", category: "UNIFORMES", unit: "conjunto", usefulLifeMonths: "12", replacementFrequencyMonths: "12", technicalSpecification: "Especificar tecido e proteção conforme análise de risco." },
    { code: "EPI-BRIG", label: "EPI de brigada", category: "EPI", unit: "conjunto", usefulLifeMonths: "12", replacementFrequencyMonths: "12", technicalSpecification: "Definir itens após análise de risco e requisitos aplicáveis." },
  ],
  catering: [
    { code: "UNIF-COPE", label: "Uniforme de copa", category: "UNIFORMES", unit: "conjunto", usefulLifeMonths: "12", replacementFrequencyMonths: "12", technicalSpecification: "Definir composição, grade e frequência conforme contratação." },
    { code: "MAT-COPA", label: "Utensílios e materiais de copa", category: "MATERIAIS", unit: "kit", usefulLifeMonths: "12", technicalSpecification: "Especificar itens, consumo e forma de reposição." },
  ],
} satisfies Record<string, PcfpTemplate["kit"]>;

export const PCFP_TEMPLATES: PcfpTemplate[] = [
  {
    id: "limpeza-conservacao",
    title: "Limpeza, asseio e conservação",
    description: "Estrutura de servente e encarregado, com uniforme, EPI e saneante para detalhamento.",
    regime: "DEMO",
    roles: [
      { code: "LIM-44", role: "Servente de limpeza", schedule: "44H_SEG_SAB", coverageFactor: "1" },
      { code: "ENC-44", role: "Encarregado de limpeza", schedule: "44H_SEG_SAB", coverageFactor: "1" },
    ],
    kit: kit.cleaning,
    status: "DISPONIVEL",
  },
  {
    id: "vigilancia-desarmada",
    title: "Vigilância patrimonial desarmada",
    description: "Postos 12x36 diurno e noturno; revisar adicionais e dimensionamento conforme documentos aplicáveis.",
    regime: "DEMO",
    roles: [
      { code: "VIG-DIA", role: "Vigilante desarmado · diurno", schedule: "12X36_DIURNO", coverageFactor: "2" },
      { code: "VIG-NOITE", role: "Vigilante desarmado · noturno", schedule: "12X36_NOTURNO", coverageFactor: "2" },
    ],
    kit: kit.security,
    status: "DISPONIVEL",
  },
  {
    id: "vigilancia-armada",
    title: "Vigilância patrimonial armada",
    description: "Estrutura 12x36 com campos de equipamento; não inclui custo, arma, munição ou adicional pré-preenchido.",
    regime: "DEMO",
    roles: [
      { code: "VIGA-DIA", role: "Vigilante armado · diurno", schedule: "12X36_DIURNO", coverageFactor: "2" },
      { code: "VIGA-NOITE", role: "Vigilante armado · noturno", schedule: "12X36_NOTURNO", coverageFactor: "2" },
    ],
    kit: [
      ...kit.security,
      { code: "EQ-PROTECAO", label: "Equipamento de proteção balística", category: "EQUIPAMENTOS", unit: "unidade", usefulLifeMonths: "36", technicalSpecification: "Especificar e validar requisitos, quantidade e vida útil." },
    ],
    status: "DISPONIVEL",
  },
  {
    id: "apoio-administrativo",
    title: "Apoio administrativo e recepção",
    description: "Estrutura de recepcionista e assistente administrativo em jornadas diurnas.",
    regime: "DEMO",
    roles: [
      { code: "REC-44", role: "Recepcionista", schedule: "44H_SEG_SEX", coverageFactor: "1" },
      { code: "ADM-44", role: "Assistente administrativo", schedule: "44H_SEG_SEX", coverageFactor: "1" },
    ],
    kit: kit.admin,
    status: "DISPONIVEL",
  },
  {
    id: "brigadista",
    title: "Brigadista particular",
    description: "Estrutura diurna e noturna 12x36 com campos de uniforme e EPI para especificação.",
    regime: "DEMO",
    roles: [
      { code: "BRIG-DIA", role: "Brigadista · diurno", schedule: "12X36_DIURNO", coverageFactor: "2" },
      { code: "BRIG-NOITE", role: "Brigadista · noturno", schedule: "12X36_NOTURNO", coverageFactor: "2" },
      { code: "CHEF-BRIG", role: "Chefe de brigada", schedule: "12X36_DIURNO", coverageFactor: "2" },
    ],
    kit: kit.brigade,
    status: "DISPONIVEL",
  },
  {
    id: "copeiragem",
    title: "Copeiragem e garçom",
    description: "Estrutura de copeira e garçom com vestuário e utensílios a especificar.",
    regime: "DEMO",
    roles: [
      { code: "COP-44", role: "Copeira", schedule: "44H_SEG_SEX", coverageFactor: "1" },
      { code: "GAR-44", role: "Garçom", schedule: "44H_SEG_SEX", coverageFactor: "1" },
    ],
    kit: kit.catering,
    status: "DISPONIVEL",
  },
  {
    id: "manutencao-predial",
    title: "Manutenção predial sob demanda",
    description: "Regime sem dedicação exclusiva: hora técnica de eletricista, encanador e pedreiro sob demanda. Abra na planilha Sem DEMO.",
    regime: "SEM_DEMO",
    roles: [],
    serviceItems: [
      { code: "HT-ELET", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "1", directUnitCost: "0.00" },
      { code: "HT-ENCAN", description: "Hora técnica de encanador", unit: "HORA_TECNICA", monthlyQuantity: "1", directUnitCost: "0.00" },
      { code: "HT-PEDR", description: "Hora técnica de pedreiro", unit: "HORA_TECNICA", monthlyQuantity: "1", directUnitCost: "0.00" },
    ],
    kit: [],
    status: "DISPONIVEL",
  },
];

function createPost(templateId: string, index: number, role: PcfpTemplate["roles"][number], kitItems: PcfpTemplate["kit"]): PostInput {
  const id = `${templateId}-post-${index + 1}`;
  const inputs = kitItems.map((item, itemIndex): InputItem => ({
    ...item,
    id: `${id}-item-${itemIndex + 1}`,
    postId: id,
    allocation: "EMPLOYEE",
    quantity: "1",
    unitValue: "0",
    residualValue: "0",
    priceSource: "",
    allocationReason: "Quantidade, especificação, fonte e preço a definir pelo usuário.",
  }));
  return {
    id,
    code: role.code,
    role: role.role,
    quantity: "1",
    schedule: role.schedule,
    coverageFactor: role.coverageFactor,
    salaryBase: "0",
    allowances: { insalubrityRate: "0", dangerRate: "0", nightRate: "0" },
    benefits: { transportFare: "0", transportTripsPerDay: "2", foodAllowance: "0", employeeCoparticipation: "0" },
    replacement: { vacationSubstitute: false, intradaySubstitute: false },
    inputs,
  };
}

export function buildTemplateInput(templateId: string): CalculationInput {
  const template = PCFP_TEMPLATES.find((item) => item.id === templateId);
  if (!template || template.status !== "DISPONIVEL" || template.regime !== "DEMO") {
    throw new Error(template?.regime === "SEM_DEMO" ? "Este modelo usa a planilha Sem DEMO." : "Este modelo ainda não está disponível.");
  }
  const input = createDemoInput();
  input.calculationId = `modelo-${template.id}`;
  input.posts = template.roles.map((role, index) => createPost(template.id, index, role, template.kit));
  input.globalInputs = [];
  return input;
}

/** Itens de serviço do modelo Sem DEMO. Quantidade inicial 1 e custo direto zerado. */
export function buildServiceTemplate(templateId: string): ServiceItemInput[] {
  const template = PCFP_TEMPLATES.find((item) => item.id === templateId);
  if (!template || template.status !== "DISPONIVEL" || template.regime !== "SEM_DEMO" || !template.serviceItems?.length) {
    throw new Error("Este modelo ainda não está disponível.");
  }
  return template.serviceItems.map((item, index) => ({ id: `sd-${template.id}-${index + 1}`, ...item }));
}

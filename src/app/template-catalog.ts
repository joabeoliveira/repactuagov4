import type {
  AllowancesInput,
  CalculationInput,
  InputItem,
  PostInput,
  ReplacementInput,
  ServiceItemInput,
} from "@/engine/types";
import { createDemoInput } from "./demo-input";

export type PcfpTemplateRole = {
  code: string;
  role: string;
  schedule: string;
  coverageFactor: string;
  quantity: string;
  salaryBase: string;
  allowances?: Partial<AllowancesInput>;
  benefits: {
    transportFare: string;
    transportTripsPerDay: string;
    foodAllowance: string;
    employeeCoparticipation?: string;
  };
  replacement?: Partial<ReplacementInput>;
};

export type PcfpTemplateKitItem = Pick<
  InputItem,
  | "code"
  | "label"
  | "category"
  | "unit"
  | "quantity"
  | "unitValue"
  | "usefulLifeMonths"
  | "replacementFrequencyMonths"
  | "technicalSpecification"
>;

export type PcfpTemplate = {
  id: string;
  title: string;
  description: string;
  referenceNote: string;
  regime: "DEMO" | "SEM_DEMO";
  roles: PcfpTemplateRole[];
  /** Itens de serviço do modelo Sem DEMO (unidade, quantidade e custo direto unitário). */
  serviceItems?: Array<Pick<ServiceItemInput, "code" | "description" | "unit" | "monthlyQuantity" | "directUnitCost">>;
  kit: PcfpTemplateKitItem[];
  status: "DISPONIVEL" | "EM_DESENVOLVIMENTO";
};

const DEMO_REFERENCE_NOTE =
  "Valor de referência estimado para demonstração (2026); substitua pelo piso da CCT aplicável e confirme preços em pesquisa de mercado.";

const kit = {
  cleaning: [
    {
      code: "UNIF-BASE",
      label: "Uniforme operacional",
      category: "UNIFORMES",
      unit: "conjunto",
      quantity: "2",
      unitValue: "145.00",
      usefulLifeMonths: "6",
      replacementFrequencyMonths: "6",
      technicalSpecification: "Calça, jaleco/camisa e meias operacionais; definir composição e grade conforme contratação.",
    },
    {
      code: "EPI-BASE",
      label: "Calçado de proteção",
      category: "EPI",
      unit: "par",
      quantity: "1",
      unitValue: "110.00",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      technicalSpecification: "Calçado antiderrapante com CA válido; conferir especificação antes da aquisição.",
    },
    {
      code: "MAT-SANEANTE",
      label: "Saneante de limpeza",
      category: "MATERIAIS",
      unit: "litro",
      quantity: "8",
      unitValue: "18.50",
      usefulLifeMonths: "1",
      technicalSpecification: "Saneante concentrado de uso institucional; informar rendimento e consumo real.",
    },
  ],
  security: [
    {
      code: "UNIF-VIG",
      label: "Uniforme de vigilância",
      category: "UNIFORMES",
      unit: "conjunto",
      quantity: "2",
      unitValue: "190.00",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      technicalSpecification: "Conjunto operacional completo; definir composição e frequência conforme contrato.",
    },
    {
      code: "EQ-RADIO",
      label: "Rádio comunicador",
      category: "EQUIPAMENTOS",
      unit: "unidade",
      quantity: "1",
      unitValue: "650.00",
      usefulLifeMonths: "36",
      technicalSpecification: "Transceptor portátil com carregador e bateria; ajustar quantidade conforme posto.",
    },
  ],
  admin: [
    {
      code: "UNIF-ADM",
      label: "Vestuário de identificação",
      category: "UNIFORMES",
      unit: "conjunto",
      quantity: "2",
      unitValue: "160.00",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      technicalSpecification: "Conjunto social ou crachá/camisa; manter somente se exigido no contrato.",
    },
  ],
  brigade: [
    {
      code: "UNIF-BRIG",
      label: "Uniforme operacional de brigada",
      category: "UNIFORMES",
      unit: "conjunto",
      quantity: "2",
      unitValue: "280.00",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      technicalSpecification: "Tecido resistente a calor conforme análise de risco da edificação.",
    },
    {
      code: "EPI-BRIG",
      label: "EPI de brigada",
      category: "EPI",
      unit: "conjunto",
      quantity: "1",
      unitValue: "420.00",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      technicalSpecification: "Capacete, luvas, botas e lanterna com CA aplicável após análise de risco.",
    },
  ],
  catering: [
    {
      code: "UNIF-COPE",
      label: "Uniforme de copa",
      category: "UNIFORMES",
      unit: "conjunto",
      quantity: "2",
      unitValue: "140.00",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      technicalSpecification: "Avental, camisa e calça operacional; definir grade conforme contratação.",
    },
    {
      code: "MAT-COPA",
      label: "Utensílios e materiais de copa",
      category: "MATERIAIS",
      unit: "kit",
      quantity: "1",
      unitValue: "120.00",
      usefulLifeMonths: "12",
      technicalSpecification: "Bandejas, panos e utensílios básicos; ajustar conforme demanda das copas.",
    },
  ],
  accessControl: [
    {
      code: "UNIF-PORT",
      label: "Uniforme de portaria",
      category: "UNIFORMES",
      unit: "conjunto",
      quantity: "2",
      unitValue: "155.00",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      technicalSpecification: "Calça, camisa social e calçado padronizado conforme contrato.",
    },
    {
      code: "MAT-PORT",
      label: "Crachás e controle de acesso",
      category: "MATERIAIS",
      unit: "kit",
      quantity: "1",
      unitValue: "65.00",
      usefulLifeMonths: "1",
      technicalSpecification: "Cordões, crachás de visitantes e material de registro.",
    },
  ],
  gardening: [
    {
      code: "UNIF-JARD",
      label: "Uniforme e perneira de proteção",
      category: "UNIFORMES",
      unit: "conjunto",
      quantity: "2",
      unitValue: "175.00",
      usefulLifeMonths: "6",
      replacementFrequencyMonths: "6",
      technicalSpecification: "Conjunto operacional em brim reforçado e perneira para áreas externas.",
    },
    {
      code: "EPI-JARD",
      label: "Kit EPI para jardinagem",
      category: "EPI",
      unit: "conjunto",
      quantity: "1",
      unitValue: "95.00",
      usefulLifeMonths: "6",
      replacementFrequencyMonths: "6",
      technicalSpecification: "Óculos de proteção, protetor auricular, luvas e calçado com CA.",
    },
    {
      code: "EQ-ROC",
      label: "Roçadeira costal e insumos de corte",
      category: "EQUIPAMENTOS",
      unit: "unidade",
      quantity: "1",
      unitValue: "1450.00",
      usefulLifeMonths: "24",
      technicalSpecification: "Equipamento motorizado para poda e roçagem; conferir vida útil e manutenção.",
    },
  ],
  driver: [
    {
      code: "UNIF-MOT",
      label: "Traje social de motorista",
      category: "UNIFORMES",
      unit: "conjunto",
      quantity: "2",
      unitValue: "260.00",
      usefulLifeMonths: "12",
      replacementFrequencyMonths: "12",
      technicalSpecification: "Terno ou conjunto social completo quando previsto em termo de referência.",
    },
  ],
} satisfies Record<string, PcfpTemplateKitItem[]>;

export const PCFP_TEMPLATES: PcfpTemplate[] = [
  {
    id: "limpeza-conservacao",
    title: "Limpeza, asseio e conservação",
    description: "Equipe de serventes e encarregado com uniforme, EPI, saneantes e estimativa editável de insalubridade.",
    referenceNote: `${DEMO_REFERENCE_NOTE} Insalubridade de 20% em servente é estimativa editável (ex.: limpeza de sanitários de uso coletivo); confirme por laudo técnico.`,
    regime: "DEMO",
    roles: [
      {
        code: "LIM-44",
        role: "Servente de limpeza",
        schedule: "44H_SEG_SAB",
        coverageFactor: "1",
        quantity: "4",
        salaryBase: "1680.00",
        allowances: { insalubrityRate: "0.20" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
      {
        code: "ENC-44",
        role: "Encarregado de limpeza",
        schedule: "44H_SEG_SAB",
        coverageFactor: "1",
        quantity: "1",
        salaryBase: "2450.00",
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
    ],
    kit: kit.cleaning,
    status: "DISPONIVEL",
  },
  {
    id: "vigilancia-desarmada",
    title: "Vigilância patrimonial desarmada",
    description: "Postos 12x36 diurno e noturno com periculosidade (30%) e adicional noturno (20%) pré-configurados.",
    referenceNote: `${DEMO_REFERENCE_NOTE} Periculosidade de 30% conforme Lei nº 7.102/1983 c/c art. 193, II, da CLT (Lei nº 12.740/2012); adicional noturno de 20% na escala noturna (art. 73 da CLT).`,
    regime: "DEMO",
    roles: [
      {
        code: "VIG-DIA",
        role: "Vigilante desarmado · diurno",
        schedule: "12X36_DIURNO",
        coverageFactor: "2",
        quantity: "2",
        salaryBase: "2380.00",
        allowances: { dangerRate: "0.30" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "720.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
      {
        code: "VIG-NOITE",
        role: "Vigilante desarmado · noturno",
        schedule: "12X36_NOTURNO",
        coverageFactor: "2",
        quantity: "2",
        salaryBase: "2380.00",
        allowances: { dangerRate: "0.30", nightRate: "0.20" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "720.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
    ],
    kit: kit.security,
    status: "DISPONIVEL",
  },
  {
    id: "vigilancia-armada",
    title: "Vigilância patrimonial armada",
    description: "Postos 12x36 diurno e noturno com periculosidade (30%), adicional noturno (20%) e proteção balística estimada.",
    referenceNote: `${DEMO_REFERENCE_NOTE} Periculosidade de 30% conforme Lei nº 7.102/1983 c/c art. 193, II, da CLT (Lei nº 12.740/2012); adicional noturno de 20% na escala noturna (art. 73 da CLT).`,
    regime: "DEMO",
    roles: [
      {
        code: "VIGA-DIA",
        role: "Vigilante armado · diurno",
        schedule: "12X36_DIURNO",
        coverageFactor: "2",
        quantity: "1",
        salaryBase: "2520.00",
        allowances: { dangerRate: "0.30" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "720.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
      {
        code: "VIGA-NOITE",
        role: "Vigilante armado · noturno",
        schedule: "12X36_NOTURNO",
        coverageFactor: "2",
        quantity: "1",
        salaryBase: "2520.00",
        allowances: { dangerRate: "0.30", nightRate: "0.20" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "720.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
    ],
    kit: [
      ...kit.security,
      {
        code: "EQ-PROTECAO",
        label: "Equipamento de proteção balística",
        category: "EQUIPAMENTOS",
        unit: "unidade",
        quantity: "1",
        unitValue: "1850.00",
        usefulLifeMonths: "36",
        technicalSpecification: "Colete balístico com certificação e validade vigentes; validar quantidade por posto.",
      },
    ],
    status: "DISPONIVEL",
  },
  {
    id: "apoio-administrativo",
    title: "Apoio administrativo e recepção",
    description: "Recepcionista e assistente administrativo em jornadas diurnas com benefícios e vestuário estimados.",
    referenceNote: DEMO_REFERENCE_NOTE,
    regime: "DEMO",
    roles: [
      {
        code: "REC-44",
        role: "Recepcionista",
        schedule: "44H_SEG_SEX",
        coverageFactor: "1",
        quantity: "2",
        salaryBase: "1980.00",
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
      {
        code: "ADM-44",
        role: "Assistente administrativo",
        schedule: "44H_SEG_SEX",
        coverageFactor: "1",
        quantity: "2",
        salaryBase: "2650.00",
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
    ],
    kit: kit.admin,
    status: "DISPONIVEL",
  },
  {
    id: "brigadista",
    title: "Brigadista particular",
    description: "Brigadistas diurno, noturno e chefe de brigada em 12x36 com periculosidade (30%) e EPIs estimados.",
    referenceNote: `${DEMO_REFERENCE_NOTE} Periculosidade de 30% conforme art. 6º, III, da Lei nº 11.901/2009; adicional noturno de 20% na escala noturna (art. 73 da CLT).`,
    regime: "DEMO",
    roles: [
      {
        code: "BRIG-DIA",
        role: "Brigadista · diurno",
        schedule: "12X36_DIURNO",
        coverageFactor: "2",
        quantity: "1",
        salaryBase: "2450.00",
        allowances: { dangerRate: "0.30" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "720.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
      {
        code: "BRIG-NOITE",
        role: "Brigadista · noturno",
        schedule: "12X36_NOTURNO",
        coverageFactor: "2",
        quantity: "1",
        salaryBase: "2450.00",
        allowances: { dangerRate: "0.30", nightRate: "0.20" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "720.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
      {
        code: "CHEF-BRIG",
        role: "Chefe de brigada",
        schedule: "12X36_DIURNO",
        coverageFactor: "2",
        quantity: "1",
        salaryBase: "3200.00",
        allowances: { dangerRate: "0.30" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "720.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
    ],
    kit: kit.brigade,
    status: "DISPONIVEL",
  },
  {
    id: "copeiragem",
    title: "Copeiragem e garçom",
    description: "Copeira e garçom em jornada comercial com vestuário e utensílios de copa estimados.",
    referenceNote: DEMO_REFERENCE_NOTE,
    regime: "DEMO",
    roles: [
      {
        code: "COP-44",
        role: "Copeira",
        schedule: "44H_SEG_SEX",
        coverageFactor: "1",
        quantity: "2",
        salaryBase: "1720.00",
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
      {
        code: "GAR-44",
        role: "Garçom",
        schedule: "44H_SEG_SEX",
        coverageFactor: "1",
        quantity: "1",
        salaryBase: "1950.00",
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
    ],
    kit: kit.catering,
    status: "DISPONIVEL",
  },
  {
    id: "portaria-controle-acesso",
    title: "Portaria e controle de acesso",
    description: "Porteiros diurno e noturno em 12x36 com adicional noturno (20%) e materiais de identificação.",
    referenceNote: `${DEMO_REFERENCE_NOTE} Adicional noturno de 20% na escala noturna conforme art. 73 da CLT.`,
    regime: "DEMO",
    roles: [
      {
        code: "PORT-DIA",
        role: "Porteiro · diurno",
        schedule: "12X36_DIURNO",
        coverageFactor: "2",
        quantity: "2",
        salaryBase: "1960.00",
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
      {
        code: "PORT-NOITE",
        role: "Porteiro · noturno",
        schedule: "12X36_NOTURNO",
        coverageFactor: "2",
        quantity: "1",
        salaryBase: "1960.00",
        allowances: { nightRate: "0.20" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: true },
      },
    ],
    kit: kit.accessControl,
    status: "DISPONIVEL",
  },
  {
    id: "jardinagem-areas-verdes",
    title: "Jardinagem e áreas verdes",
    description: "Jardineiro e operador de roçadeira com uniforme, EPIs, equipamento de corte e insalubridade editável.",
    referenceNote: `${DEMO_REFERENCE_NOTE} Insalubridade de 20% é estimativa editável para atividades com exposição a agentes/ruído/produtos; confirme por laudo técnico.`,
    regime: "DEMO",
    roles: [
      {
        code: "JARD-44",
        role: "Jardineiro",
        schedule: "44H_SEG_SEX",
        coverageFactor: "1",
        quantity: "2",
        salaryBase: "1890.00",
        allowances: { insalubrityRate: "0.20" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
      {
        code: "ROC-44",
        role: "Operador de roçadeira",
        schedule: "44H_SEG_SEX",
        coverageFactor: "1",
        quantity: "1",
        salaryBase: "2080.00",
        allowances: { insalubrityRate: "0.20" },
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "660.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
    ],
    kit: kit.gardening,
    status: "DISPONIVEL",
  },
  {
    id: "motorista-executivo",
    title: "Motorista executivo",
    description: "Motoristas em jornada comercial com salário-base, benefícios e traje social estimados.",
    referenceNote: DEMO_REFERENCE_NOTE,
    regime: "DEMO",
    roles: [
      {
        code: "MOT-44",
        role: "Motorista executivo",
        schedule: "44H_SEG_SEX",
        coverageFactor: "1",
        quantity: "2",
        salaryBase: "2950.00",
        benefits: { transportFare: "5.50", transportTripsPerDay: "2", foodAllowance: "720.00" },
        replacement: { vacationSubstitute: true, intradaySubstitute: false },
      },
    ],
    kit: kit.driver,
    status: "DISPONIVEL",
  },
  {
    id: "manutencao-predial",
    title: "Manutenção predial sob demanda",
    description: "Regime sem dedicação exclusiva: hora técnica estimada de eletricista, encanador e pedreiro sob demanda.",
    referenceNote: "Custos diretos por hora técnica e quantidades mensais estimados para demonstração (2026); substitua por pesquisa de preços.",
    regime: "SEM_DEMO",
    roles: [],
    serviceItems: [
      { code: "HT-ELET", description: "Hora técnica de eletricista", unit: "HORA_TECNICA", monthlyQuantity: "40", directUnitCost: "125.00" },
      { code: "HT-ENCAN", description: "Hora técnica de encanador", unit: "HORA_TECNICA", monthlyQuantity: "32", directUnitCost: "115.00" },
      { code: "HT-PEDR", description: "Hora técnica de pedreiro", unit: "HORA_TECNICA", monthlyQuantity: "24", directUnitCost: "105.00" },
    ],
    kit: [],
    status: "DISPONIVEL",
  },
];

function createPost(templateId: string, index: number, role: PcfpTemplateRole, kitItems: PcfpTemplateKitItem[]): PostInput {
  const id = `${templateId}-post-${index + 1}`;
  const inputs = kitItems.map((item, itemIndex): InputItem => ({
    ...item,
    id: `${id}-item-${itemIndex + 1}`,
    postId: id,
    allocation: "EMPLOYEE",
    quantity: item.quantity ?? "1",
    unitValue: item.unitValue ?? "0.00",
    residualValue: "0",
    priceSource: "",
    allocationReason: "Estimativa do modelo para demonstração; confirmar quantidade, especificação e preço por pesquisa de preços.",
  }));
  return {
    id,
    code: role.code,
    role: role.role,
    quantity: role.quantity,
    schedule: role.schedule,
    coverageFactor: role.coverageFactor,
    salaryBase: role.salaryBase,
    allowances: {
      insalubrityRate: role.allowances?.insalubrityRate ?? "0",
      dangerRate: role.allowances?.dangerRate ?? "0",
      nightRate: role.allowances?.nightRate ?? "0",
    },
    benefits: {
      transportFare: role.benefits.transportFare,
      transportTripsPerDay: role.benefits.transportTripsPerDay,
      foodAllowance: role.benefits.foodAllowance,
      employeeCoparticipation: role.benefits.employeeCoparticipation ?? "0",
    },
    replacement: {
      vacationSubstitute: role.replacement?.vacationSubstitute ?? true,
      intradaySubstitute: role.replacement?.intradaySubstitute ?? false,
      legalAbsence: role.replacement?.legalAbsence ?? true,
      paternity: role.replacement?.paternity ?? true,
      accident: role.replacement?.accident ?? true,
      maternity: role.replacement?.maternity ?? true,
    },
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

/** Itens de serviço do modelo Sem DEMO com quantidades e custos diretos estimados. */
export function buildServiceTemplate(templateId: string): ServiceItemInput[] {
  const template = PCFP_TEMPLATES.find((item) => item.id === templateId);
  if (!template || template.status !== "DISPONIVEL" || template.regime !== "SEM_DEMO" || !template.serviceItems?.length) {
    throw new Error("Este modelo ainda não está disponível.");
  }
  return template.serviceItems.map((item, index) => ({ id: `sd-${template.id}-${index + 1}`, ...item }));
}

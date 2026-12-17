import assert from "node:assert/strict";
import test from "node:test";
import { generatePlanDraft, parsePlanDraft } from "../src/server/plan-draft.js";
import { applyPlanDraftPosts, convertPlanDraftToPosts } from "../src/app/plan-draft-apply.js";

const originalEnv = {
  OPENAI_API_KEY: process.env.OPENAI_API_KEY,
  DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
};

function restoreEnv() {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function responsesPayload(content: unknown) {
  return new Response(
    JSON.stringify({
      output: [
        {
          content: [
            {
              type: "output_text",
              text: typeof content === "string" ? content : JSON.stringify(content),
            },
          ],
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

const validRawDraft = {
  posts: [
    {
      code: "LIM-44",
      role: "Servente de limpeza",
      quantity: "10",
      schedule: "44H_SEG_SAB",
      salaryBase: "1518.00",
      insalubrityRate: "0.20",
      dangerRate: "0",
      nightRate: "0",
      foodAllowance: "450.00",
      transportFare: "5.20",
      transportTripsPerDay: "2",
      employeeCoparticipation: "0",
      vacationSubstitute: false,
      intradaySubstitute: false,
      inputs: [
        {
          label: "Conjunto de uniforme operacional",
          category: "UNIFORMES",
          unit: "conjunto",
          quantity: "2",
          unitValue: "140.00",
          usefulLifeMonths: "6",
          replacementFrequencyMonths: "6",
        },
      ],
    },
    {
      code: "VIG-12",
      role: "Vigilante diurno",
      quantity: "2",
      schedule: "12X36_DIURNO",
      salaryBase: "2100.00",
      insalubrityRate: "0",
      dangerRate: "0.30",
      nightRate: "0",
      foodAllowance: "500.00",
      transportFare: "5.20",
      transportTripsPerDay: "2",
      employeeCoparticipation: "0",
      inputs: [],
    },
  ],
  notes: [
    "Valores preliminares estimados por IA; conferir CCT e pesquisa de preços.",
  ],
};

test("generatePlanDraft retorna proposta válida via OpenAI", async () => {
  process.env.OPENAI_API_KEY = "openai-test";
  delete process.env.DEEPSEEK_API_KEY;
  process.env.GEMINI_API_KEY = "gemini-should-not-be-used";

  const urlsCalled: string[] = [];
  const result = await generatePlanDraft(
    "10 serventes de limpeza 44h e 2 vigilantes 12x36",
    { municipality: "Salvador-BA", referenceDate: "2026-01-01" },
    async (input) => {
      urlsCalled.push(String(input));
      return responsesPayload(validRawDraft);
    },
  );

  assert.equal(result.provider, "OpenAI");
  assert.deepEqual(urlsCalled, ["https://api.openai.com/v1/responses"]);
  assert.equal(result.draft.posts.length, 2);
  assert.equal(result.draft.posts[0]?.role, "Servente de limpeza");
  assert.equal(result.draft.posts[0]?.insalubrityRate, "0.20");
  assert.equal(result.draft.posts[1]?.dangerRate, "0.30");
});

test("generatePlanDraft faz fallback para DeepSeek quando OpenAI falha", async () => {
  process.env.OPENAI_API_KEY = "openai-test";
  process.env.DEEPSEEK_API_KEY = "deepseek-test";
  process.env.GEMINI_API_KEY = "gemini-should-not-be-used";

  const urlsCalled: string[] = [];
  const result = await generatePlanDraft(
    "10 serventes de limpeza 44h em Salvador-BA",
    {},
    async (input) => {
      const url = String(input);
      urlsCalled.push(url);
      if (url.includes("openai.com")) {
        return new Response("", { status: 503 });
      }
      return responsesPayload(validRawDraft);
    },
  );

  assert.equal(result.provider, "DeepSeek");
  assert.deepEqual(urlsCalled, [
    "https://api.openai.com/v1/responses",
    "https://api.deepseek.com/responses",
  ]);
  assert.equal(result.draft.posts.length, 2);
});

test("generatePlanDraft não usa Gemini mesmo com GEMINI_API_KEY configurada", async () => {
  delete process.env.OPENAI_API_KEY;
  delete process.env.DEEPSEEK_API_KEY;
  process.env.GEMINI_API_KEY = "gemini-only-key";

  await assert.rejects(
    generatePlanDraft("10 serventes de limpeza 44h", {}, async () => {
      throw new Error("Não deveria chamar nenhum provedor");
    }),
    /Nenhuma chave de IA foi configurada/,
  );
});

test("generatePlanDraft rejeita JSON inválido e resposta acima do limite", async () => {
  process.env.OPENAI_API_KEY = "openai-test";
  delete process.env.DEEPSEEK_API_KEY;

  await assert.rejects(
    generatePlanDraft("10 serventes de limpeza 44h", {}, async () =>
      responsesPayload("isto-nao-e-json"),
    ),
    /Não foi possível gerar uma proposta válida/,
  );

  await assert.rejects(
    generatePlanDraft("10 serventes de limpeza 44h", {}, async () =>
      new Response("", { status: 200, headers: { "content-length": "600000" } }),
    ),
    /excedeu o limite permitido/,
  );
});

test("parsePlanDraft rejeita escala inválida, categoria inválida, URL inventada e limites excedidos", () => {
  assert.throws(
    () =>
      parsePlanDraft({
        posts: [{ ...validRawDraft.posts[0], schedule: "ESCALA_INEXISTENTE" }],
      }),
    /Escala inválida/,
  );

  assert.throws(
    () =>
      parsePlanDraft({
        posts: [
          {
            ...validRawDraft.posts[0],
            inputs: [
              {
                label: "Luva",
                category: "OUTROS",
                unit: "par",
                quantity: "1",
                unitValue: "10.00",
                usefulLifeMonths: "6",
              },
            ],
          },
        ],
      }),
    /Categoria inválida/,
  );

  assert.throws(
    () =>
      parsePlanDraft({
        posts: [
          {
            ...validRawDraft.posts[0],
            role: "Servente https://fonte-inventada.exemplo",
          },
        ],
      }),
    /Função inválida/,
  );

  const twentyOnePosts = Array.from({ length: 21 }, (_, idx) => ({
    ...validRawDraft.posts[0],
    code: `P-${idx + 1}`,
  }));
  assert.throws(() => parsePlanDraft({ posts: twentyOnePosts }), /entre 1 e 20 postos/);
});

test("convertPlanDraftToPosts preenche coverageFactor pela escala e marca insumos com estimativa por IA", () => {
  const parsed = parsePlanDraft(validRawDraft);
  const converted = convertPlanDraftToPosts(parsed.posts, {
    idPrefix: "teste",
    appliedDate: "2026-12-16",
  });

  assert.equal(converted.length, 2);
  assert.equal(converted[0]?.id, "teste-post-1");
  assert.equal(converted[0]?.coverageFactor, "1");
  assert.equal(converted[1]?.id, "teste-post-2");
  assert.equal(converted[1]?.coverageFactor, "2");

  const firstInput = converted[0]?.inputs?.[0];
  assert.ok(firstInput);
  assert.equal(firstInput.allocation, "EMPLOYEE");
  assert.equal(firstInput.priceSource, "");
  assert.equal(
    firstInput.allocationReason,
    "Valor estimado por IA em 16/12/2026; confirme com pesquisa de preços.",
  );
  assert.equal(firstInput.postId, "teste-post-1");
});

test("applyPlanDraftPosts substitui ou acrescenta evitando colisão de IDs", () => {
  const parsed = parsePlanDraft(validRawDraft);
  const existing = convertPlanDraftToPosts(parsed.posts, {
    idPrefix: "teste",
    appliedDate: "2026-12-16",
  });
  const incomingSameIds = convertPlanDraftToPosts([parsed.posts[0]!], {
    idPrefix: "teste",
    appliedDate: "2026-12-16",
  });

  const replaced = applyPlanDraftPosts(existing, incomingSameIds, "replace");
  assert.equal(replaced.length, 1);

  const appended = applyPlanDraftPosts(existing, incomingSameIds, "append");
  assert.equal(appended.length, 3);
  const ids = new Set(appended.map((post) => post.id));
  assert.equal(ids.size, 3);
});

test.after(() => {
  restoreEnv();
});

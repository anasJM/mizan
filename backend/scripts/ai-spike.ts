/**
 * Day 1 AI spike (throwaway, not part of the app build).
 * Tests NVIDIA models on French + Arabic samples:
 *   1. chat   2. embeddings (incl. cross-language retrieval)   3. structured output
 *
 * Run from backend/:
 *   npx tsx scripts/ai-spike.ts --chat a,b --embed x,y [--only chat|embed|json] [--dims 1024]
 * All names and cases below are fictional.
 */
import { JsonOutputParser } from '@langchain/core/output_parsers';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import { RetrievalEmbeddings } from '../src/modules/ai/retrieval-embeddings.js';

process.loadEnvFile('.env');

const apiKey = process.env.NVIDIA_API_KEY ?? '';
const baseURL =
  process.env.NVIDIA_BASE_URL ?? 'https://integrate.api.nvidia.com/v1';
if (!apiKey) throw new Error('NVIDIA_API_KEY missing in backend/.env');

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const list = (v: string | undefined) => (v ? v.split(',').filter(Boolean) : []);
const chatModels = list(arg('chat'));
const embedModels = list(arg('embed'));
const only = arg('only');

// ---------------------------------------------------------------- samples
const FR_CONVOCATION = `ROYAUME DU MAROC — Tribunal de commerce de Casablanca
CONVOCATION À L'AUDIENCE
Dossier n° 2026/8201/1123
Madame Salma Bennani, gérante de la société Atlas Textiles SARL, est convoquée à l'audience du jeudi 14 janvier 2027 à 10h00, salle 3, dans l'affaire l'opposant à la société Médina Logistique au sujet du non-paiement de factures d'un montant de 240 000 dirhams.
Les parties sont invitées à produire leurs pièces au plus tard le 7 janvier 2027.`;

const AR_CONVOCATION = `المملكة المغربية
المحكمة الابتدائية بالرباط
استدعاء للجلسة
يُستدعى السيد كريم الفاسي بصفته مدعى عليه في الملف المدني رقم 2026/1201/455 للحضور إلى جلسة يوم الأربعاء 03 فبراير 2027 على الساعة التاسعة صباحا بالقاعة رقم 4، في الدعوى التي رفعتها ضده شركة النور للتوزيع بشأن أداء مبلغ 85.000 درهم.
وفي حالة عدم الحضور، ستبت المحكمة في القضية بناء على الوثائق المتوفرة.`;

const PASSAGES: Record<string, string> = {
  p1_fr_bail:
    'Le présent contrat de bail commercial est conclu pour une durée de trois ans. Le loyer mensuel est fixé à 12 000 dirhams, payable d’avance le premier de chaque mois.',
  p2_ar_audience:
    'يُستدعى السيد كريم الفاسي للحضور إلى جلسة يوم الأربعاء 03 فبراير 2027 على الساعة التاسعة صباحا بالمحكمة الابتدائية بالرباط.',
  p3_fr_facture:
    'Facture d’honoraires n° 2026-045 : frais de consultation et de rédaction de la requête, total 15 000 dirhams TTC, payable sous 30 jours.',
  p4_ar_licenciement:
    'يطالب الأجير بالتعويض عن الطرد التعسفي بعد أن قامت المشغلة بإنهاء عقد عمله دون احترام أجل الإخطار.',
  p5_fr_divorce:
    'Le tribunal prononce le divorce pour discorde (chiqaq) et fixe la pension alimentaire des enfants à 2 500 dirhams par mois.',
  p6_ar_loyer:
    'يلتزم المكتري بأداء الوجيبة الكرائية الشهرية المحددة في 12.000 درهم في بداية كل شهر.',
};

const QUERIES: { q: string; expected: string[]; note: string }[] = [
  {
    q: 'Quand a lieu l’audience de Karim El Fassi ?',
    expected: ['p2_ar_audience'],
    note: 'FR → AR',
  },
  {
    q: 'كم هو مبلغ الكراء الشهري؟',
    expected: ['p6_ar_loyer', 'p1_fr_bail'],
    note: 'AR → AR/FR',
  },
  {
    q: 'Le salarié a-t-il été licencié sans préavis ?',
    expected: ['p4_ar_licenciement'],
    note: 'FR → AR',
  },
  {
    q: 'Combien coûtent les honoraires de l’avocat ?',
    expected: ['p3_fr_facture'],
    note: 'FR → FR',
  },
];

// ---------------------------------------------------------------- helpers
const ms = (start: number) => `${((Date.now() - start) / 1000).toFixed(1)}s`;
const short = (s: string, n = 220) => s.replace(/\s+/g, ' ').trim().slice(0, n);
const errMsg = (e: unknown) =>
  short(e instanceof Error ? e.message : String(e), 200);

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function makeChat(model: string) {
  return new ChatOpenAI({
    model,
    apiKey,
    configuration: { baseURL },
    temperature: 0,
    maxRetries: 1,
  });
}

// ---------------------------------------------------------------- 1. chat
async function testChat(model: string) {
  const llm = makeChat(model);
  for (const q of [
    'En deux phrases, qu’est-ce qu’une requête introductive d’instance au Maroc ?',
    'في جملتين، ما هو الاستدعاء للجلسة في المحاكم المغربية؟',
  ]) {
    const t = Date.now();
    try {
      const res = await llm.invoke(q);
      const text =
        typeof res.content === 'string'
          ? res.content
          : JSON.stringify(res.content);
      console.log(`  [${ms(t)}] ${short(text)}`);
    } catch (e) {
      console.log(`  ERROR: ${errMsg(e)}`);
    }
  }
}

// ---------------------------------------------------------------- 2. embeddings
async function testEmbeddings(model: string) {
  const dims = arg('dims');
  const emb = new RetrievalEmbeddings({
    provider: 'nvidia',
    apiKey,
    model,
    baseUrl: baseURL,
    dimensions: dims ? Number(dims) : undefined,
  });
  const ids = Object.keys(PASSAGES);
  const t = Date.now();
  let vectors: number[][];
  try {
    vectors = await emb.embedDocuments(Object.values(PASSAGES));
  } catch (e) {
    console.log(`  ERROR (passages): ${errMsg(e)}`);
    return;
  }
  console.log(
    `  passages embedded in ${ms(t)}, dimensions = ${vectors[0].length}`,
  );
  let hits = 0;
  for (const { q, expected, note } of QUERIES) {
    const qv = await emb.embedQuery(q);
    const ranked = ids
      .map((id, i) => ({ id, score: cosine(qv, vectors[i]) }))
      .sort((a, b) => b.score - a.score);
    const hit = expected.includes(ranked[0].id);
    if (hit) hits++;
    console.log(
      `  ${hit ? 'OK  ' : 'MISS'} (${note}) "${short(q, 50)}" → ` +
        ranked
          .slice(0, 3)
          .map((r) => `${r.id} ${r.score.toFixed(3)}`)
          .join(' | '),
    );
  }
  console.log(`  hit@1: ${hits}/${QUERIES.length}`);
}

// ---------------------------------------------------------------- 3. structured output
const CATEGORIES = [
  'Contrat',
  'Jugement / Décision',
  'Requête / Assignation',
  'Convocation',
  'Procès-verbal',
  'Correspondance',
  'Pièce administrative',
  'Facture',
  'Autre',
] as const;

const analysisSchema = z.object({
  language: z
    .enum(['fr', 'ar', 'other'])
    .describe('Langue principale du document'),
  category: z.enum(CATEGORIES).describe('Catégorie du document'),
  categoryConfidence: z
    .number()
    .min(0)
    .max(1)
    .describe('Confiance entre 0 et 1'),
  summary: z
    .string()
    .describe('Résumé en 2 à 4 phrases, dans la langue du document'),
  keyPoints: z.array(z.string()).describe('3 à 5 points clés'),
  extractedDates: z
    .array(
      z.object({
        date: z.string().describe('Date au format AAAA-MM-JJ'),
        label: z.string().describe('À quoi correspond cette date'),
        suggestedEventType: z.enum([
          'HEARING',
          'MEETING',
          'DEADLINE',
          'REMINDER',
        ]),
      }),
    )
    .describe('Dates importantes trouvées dans le document'),
});
type Analysis = z.infer<typeof analysisSchema>;

const SYSTEM = `Tu es un assistant juridique pour un cabinet d'avocats marocain.
Analyse le document fourni : détecte sa langue, classe-le dans une catégorie, résume-le et extrais les dates importantes.
Rédige le résumé et les points clés dans la langue du document.`;

const JSON_FALLBACK_SYSTEM = `${SYSTEM}
Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, avec les clés :
language ("fr" | "ar" | "other"), category (une de : ${CATEGORIES.join(', ')}),
categoryConfidence (nombre entre 0 et 1), summary (texte), keyPoints (liste de textes),
extractedDates (liste d'objets avec date au format AAAA-MM-JJ, label, suggestedEventType parmi HEARING, MEETING, DEADLINE, REMINDER).`;

function describe(a: Analysis): string {
  const dates = a.extractedDates
    .map((d) => `${d.date} ${d.suggestedEventType} (${short(d.label, 40)})`)
    .join('; ');
  return `lang=${a.language} cat="${a.category}" (${a.categoryConfidence}) dates=[${dates}]\n      summary: ${short(a.summary, 160)}`;
}

async function testStructured(model: string) {
  const llm = makeChat(model);
  const samples = [
    { name: 'FR convocation', text: FR_CONVOCATION, expect: '2027-01-14' },
    { name: 'AR convocation', text: AR_CONVOCATION, expect: '2027-02-03' },
  ];

  // A) native structured output (tool calling)
  const prompt = ChatPromptTemplate.fromMessages([
    ['system', SYSTEM],
    ['human', 'Document :\n{document}'],
  ]);
  const toolChain = prompt.pipe(
    llm.withStructuredOutput(analysisSchema, {
      name: 'analyse_document',
      method: 'functionCalling',
    }),
  );

  // B) fallback: plain JSON in the text + parser + zod validation
  const jsonPrompt = ChatPromptTemplate.fromMessages([
    ['system', JSON_FALLBACK_SYSTEM],
    ['human', 'Document :\n{document}'],
  ]);
  const jsonChain = jsonPrompt.pipe(llm).pipe(new JsonOutputParser());

  for (const s of samples) {
    for (const [label, run] of [
      ['functionCalling', async () => toolChain.invoke({ document: s.text })],
      [
        'json fallback',
        async () =>
          analysisSchema.parse(await jsonChain.invoke({ document: s.text })),
      ],
    ] as const) {
      const t = Date.now();
      try {
        const out = await run();
        const dateOk = out.extractedDates.some((d) => d.date === s.expect);
        console.log(
          `  ${s.name} · ${label} [${ms(t)}] ${dateOk ? 'DATE OK' : 'DATE MISSING'}\n      ${describe(out)}`,
        );
      } catch (e) {
        console.log(`  ${s.name} · ${label} [${ms(t)}] ERROR: ${errMsg(e)}`);
      }
    }
  }
}

// ---------------------------------------------------------------- main
async function main() {
  for (const model of chatModels) {
    if (!only || only === 'chat') {
      console.log(`\n=== CHAT · ${model}`);
      await testChat(model);
    }
    if (!only || only === 'json') {
      console.log(`\n=== STRUCTURED OUTPUT · ${model}`);
      await testStructured(model);
    }
  }
  if (!only || only === 'embed') {
    for (const model of embedModels) {
      console.log(`\n=== EMBEDDINGS · ${model}`);
      await testEmbeddings(model);
    }
  }
}

await main();

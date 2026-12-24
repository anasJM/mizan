import type { EventType } from '../modules/calendar/events.types.js';
import type { CaseStatus, CaseType } from '../modules/cases/cases.types.js';
import type { ClientValues } from '../modules/clients/clients.types.js';
import type { DocumentCategory } from '../modules/documents/documents.types.js';
import type { Role } from '../modules/users/users.types.js';

/**
 * The data of `npm run seed:volume`: a busy firm, to check the lists, the calendar and mixed
 * French / Arabic text at a realistic size. Everything is FICTIONAL. Long on purpose: names and
 * titles near the longest ones a real firm would type.
 *
 * Built by index, never at random: two runs give the same cases, only the dates follow today.
 */

export const CLIENT_COUNT = 50;
export const CASE_COUNT = 200;

/** The accounts the Playwright tests sign in with (password: E2E_PASSWORD). */
export const VOLUME_USERS = {
  admin: {
    name: 'Admin Test E2E',
    email: 'e2e-admin@mizan.test',
    role: 'ADMIN',
  },
  lawyer: {
    name: 'Maître Test E2E',
    email: 'e2e-avocat@mizan.test',
    role: 'LAWYER',
  },
  otherLawyer: {
    name: 'Maître Abderrahmane-Mohammed El Exemple de la Fictive',
    email: 'e2e-avocat-2@mizan.test',
    role: 'LAWYER',
  },
  assistant: {
    name: 'Assistante Test E2E',
    email: 'e2e-assistant@mizan.test',
    role: 'ASSISTANT',
  },
} as const satisfies Record<
  string,
  { name: string; email: string; role: Role }
>;
export type VolumeUserKey = keyof typeof VOLUME_USERS;

const FRENCH_FIRST_NAMES = [
  'Abdelkader',
  'Fatima-Zahra',
  'Marie-Charlotte',
  'Mohammed-Amine',
  'Khadija',
  'Jean-Christophe',
  'Oum Keltoum',
  'Noureddine',
];
const FRENCH_LAST_NAMES = [
  'El Fictif',
  'Exemple-Benmoussa',
  'Bensouda Exemple',
  'de la Villefictive-Exemple',
  'Aït Fictif',
  'Sidi Mohammed Exemple',
];
const ARABIC_FIRST_NAMES = [
  'عبد الرحمان',
  'فاطمة الزهراء',
  'محمد أمين',
  'خديجة',
  'نور الدين',
];
const ARABIC_LAST_NAMES = ['المثال', 'بن المثال', 'الخيالي', 'آيت المثال'];
const COMPANIES = [
  'Société Marocaine Fictive de Distribution et de Transport International SARL',
  'Exemple Industries SA',
  'Coopérative Agricole Exemple du Souss-Massa et des Régions Avoisinantes',
  'Groupe Immobilier Exemple & Associés',
  'Pharmacie Exemple Centrale SARL AU',
  'Établissements Fictifs Benjelloun Frères et Fils, Matériaux de Construction',
];
const ARABIC_COMPANIES = [
  'شركة المثال للنقل واللوجستيك ش.م.م',
  'مؤسسة الخيال للأشغال العمومية والبناء ش.م',
];
const CITIES = [
  'Casablanca',
  'Rabat',
  'Marrakech',
  'Sidi Slimane Echcharraa',
  'Tanger',
  'Fès',
];
const ARABIC_CITIES = ['الدار البيضاء', 'سيدي سليمان الشراعة', 'مراكش'];

/** Client n°`index`: two companies and one Arabic name in every five. */
export function volumeClient(index: number): ClientValues {
  const arabic = index % 5 === 1 || index % 10 === 3;
  const city = pick(arabic ? ARABIC_CITIES : CITIES, index);
  const common = {
    city,
    phone: `+212 6 00 00 ${pad(Math.floor(index / 10), 2)} ${pad(index, 2)}`,
    ...(index % 3 !== 0 && { email: `client${index}@volume-exemple.test` }),
  };
  if (index % 5 === 0 || index % 5 === 3) {
    const base = pick(
      arabic ? ARABIC_COMPANIES : COMPANIES,
      Math.floor(index / 2),
    );
    return {
      ...common,
      type: 'COMPANY',
      companyName: `${base} ${index}`,
      ice: `000888${pad(index, 9)}`,
    };
  }
  return {
    ...common,
    type: 'PERSON',
    firstName: pick(arabic ? ARABIC_FIRST_NAMES : FRENCH_FIRST_NAMES, index),
    lastName: pick(
      arabic ? ARABIC_LAST_NAMES : FRENCH_LAST_NAMES,
      Math.floor(index / 3),
    ),
    // "VV" = volume; digits only up to 8, so it stays a valid CIN.
    cin: `VV${pad(index, 6)}`,
  };
}

const FRENCH_TITLES: [string, CaseType][] = [
  ['Recouvrement de créances', 'COMMERCIAL'],
  [
    'Contestation de la résiliation anticipée d’un contrat de bail commercial et demande de dommages-intérêts pour perte d’exploitation',
    'COMMERCIAL',
  ],
  ['Licenciement sans indemnité', 'LABOR'],
  [
    'Partage successoral d’un immeuble indivis entre héritiers résidant au Maroc et à l’étranger',
    'FAMILY',
  ],
  ['Refus d’autorisation de construire', 'ADMINISTRATIVE'],
  ['Escroquerie et abus de confiance', 'PENAL'],
  ['Trouble de jouissance : infiltrations et défaut d’entretien', 'CIVIL'],
  ['Consultation : statuts et pacte d’associés', 'OTHER'],
];
const ARABIC_TITLES: [string, CaseType][] = [
  ['دعوى الأداء والإفراغ بسبب عدم أداء واجبات الكراء', 'COMMERCIAL'],
  ['التعويض عن حادثة شغل', 'LABOR'],
  ['قسمة عقار مشاع بين الورثة وتصفية التركة', 'FAMILY'],
  ['نزاع حول ملكية قطعة أرضية بضواحي الدار البيضاء', 'CIVIL'],
];
const COURTS = [
  'Tribunal de commerce de Casablanca',
  'Tribunal de première instance de Sidi Slimane, section des affaires sociales et de la famille',
  'Cour d’appel de commerce de Marrakech',
];
const ARABIC_COURTS = [
  'المحكمة الابتدائية بالدار البيضاء',
  'محكمة الاستئناف التجارية بمراكش',
];
const ROOMS = [
  'Salle 4',
  'Salle n° 12, 2e étage, bâtiment B',
  'القاعة رقم 5',
  'Salle 1',
];

export type VolumeCase = {
  clientIndex: number;
  title: string;
  type: CaseType;
  status: CaseStatus;
  court?: string;
  opposingParty?: string;
  lawyers: VolumeUserKey[];
  assistants: VolumeUserKey[];
  /** Days before today. */
  openedDaysAgo: number;
  /** `day`: from today, negative = past. */
  deadlines: { title: string; day: number; done: boolean }[];
  events: {
    title: string;
    type: EventType;
    day: number;
    time: string;
    location: string;
  }[];
  documentCount: number;
};

/** Case n°`index`, oldest first. One in four is in Arabic, two in three have no document. */
export function volumeCase(index: number): VolumeCase {
  const arabic = index % 4 === 1;
  const [title, type] = pick(
    arabic ? ARABIC_TITLES : FRENCH_TITLES,
    Math.floor(index / 4) + index,
  );
  const status = statusOf(index);
  const active = status !== 'CLOSED' && status !== 'ARCHIVED';
  return {
    clientIndex: (index * 7) % CLIENT_COUNT,
    title: `${title} (${index + 1})`,
    type,
    status,
    ...(type !== 'OTHER' && {
      court: pick(arabic ? ARABIC_COURTS : COURTS, index),
      opposingParty: pick(
        arabic ? ARABIC_COMPANIES : COMPANIES,
        Math.floor(index / 3),
      ),
    }),
    // Half for the tests' lawyer, the rest for the other one: what the access tests need. By pairs,
    // because the Arabic titles are all on odd numbers: both lawyers get some.
    lawyers:
      index % 10 === 0
        ? ['lawyer', 'otherLawyer']
        : [Math.floor(index / 2) % 2 === 0 ? 'lawyer' : 'otherLawyer'],
    assistants: index % 3 === 0 ? ['assistant'] : [],
    openedDaysAgo: Math.round(((CASE_COUNT - index) * 540) / CASE_COUNT) + 1,
    deadlines: deadlinesOf(index, active, arabic),
    events: eventsOf(index, active, arabic),
    documentCount: index % 3 === 0 ? 1 + (index % 4) : 0,
  };
}

/** Out of 20: 3 open, 8 in progress, 4 awaiting a hearing, 4 closed, 1 archived. */
function statusOf(index: number): CaseStatus {
  const slot = (index * 7) % 20;
  if (slot < 3) return 'OPEN';
  if (slot < 11) return 'IN_PROGRESS';
  if (slot < 15) return 'AWAITING_HEARING';
  return slot < 19 ? 'CLOSED' : 'ARCHIVED';
}

function deadlinesOf(
  index: number,
  active: boolean,
  arabic: boolean,
): VolumeCase['deadlines'] {
  if (!active) {
    return [{ title: 'Remettre le jugement au client', day: -40, done: true }];
  }
  if (index % 5 === 4) return []; // no deadline at all
  const main = arabic
    ? 'إيداع المذكرة الجوابية لدى كتابة الضبط'
    : pick(
        [
          'Déposer les conclusions en réponse et le bordereau des pièces communiquées',
          'Payer la taxe judiciaire',
          'Transmettre les justificatifs',
        ],
        index,
      );
  const deadlines = [
    // One active case in four is late.
    {
      title: main,
      day: index % 4 === 2 ? -2 - (index % 25) : 1 + (index % 45),
      done: false,
    },
  ];
  if (index % 6 === 2)
    deadlines.push({ title: 'Relancer l’expert', day: -5, done: false });
  if (index % 3 === 0)
    deadlines.push({
      title: 'Demander les pièces au client',
      day: -15,
      done: true,
    });
  return deadlines;
}

function eventsOf(
  index: number,
  active: boolean,
  arabic: boolean,
): VolumeCase['events'] {
  if (!active) return [];
  const events: VolumeCase['events'] = [];
  if (index % 2 === 0) {
    events.push({
      title: arabic
        ? 'جلسة المرافعة'
        : pick(
            [
              'Audience de plaidoirie',
              'Audience de mise en état et échange des conclusions entre les parties',
            ],
            index / 2,
          ),
      type: 'HEARING',
      // Every tenth case on the same day: a full day in the month view.
      day: index % 10 === 0 ? 8 : (index % 50) - 12,
      time: `${pad(9 + (index % 7), 2)}:${index % 4 === 0 ? '30' : '00'}`,
      location: pick(ROOMS, index / 2),
    });
  }
  if (index % 7 === 0) {
    events.push({
      title: 'Rendez-vous client',
      type: 'MEETING',
      day: index % 30,
      time: '15:00',
      location: 'Cabinet',
    });
  }
  return events;
}

/** The demo files copied for the volume documents (docs/demo-documents). */
export const SOURCE_FILES = {
  frenchPdf: 'contrat-bail-commercial.pdf',
  frenchDocx: 'requete-introductive-instance.docx',
  arabicDocx: 'مقال-افتتاحي-للدعوى.docx',
} as const;
export type SourceFileKey = keyof typeof SOURCE_FILES;

export type VolumeDocument = {
  source: SourceFileKey;
  title: string;
  originalName: string;
  category: DocumentCategory;
  summary: string;
  keyPoints: string[];
  failed: boolean;
};

const FRENCH_FILES: Pick<
  VolumeDocument,
  'title' | 'originalName' | 'category'
>[] = [
  {
    title: 'Contrat de bail commercial',
    originalName: 'contrat-bail.pdf',
    category: 'CONTRACT',
  },
  {
    title:
      'Conclusions en réponse après expertise et demande de renvoi à une audience ultérieure',
    originalName:
      'conclusions-en-reponse-apres-expertise-et-demande-de-renvoi_version-definitive-signee.docx',
    category: 'PETITION',
  },
  {
    title: 'Avenant n° 2 au contrat',
    originalName: 'Avenant n° 2 (signé).pdf',
    category: 'CONTRACT',
  },
];
const ARABIC_FILES: typeof FRENCH_FILES = [
  {
    title: 'مذكرة جوابية مع طلب إجراء خبرة',
    originalName: 'مذكرة-جوابية-مع-طلب-إجراء-خبرة.docx',
    category: 'PETITION',
  },
  {
    title: 'مقال افتتاحي',
    originalName: 'مقال افتتاحي (نسخة نهائية) 2026.docx',
    category: 'PETITION',
  },
];

/** Document n°`position` of a case. Its analysis is written here: seeding calls no AI. */
export function volumeDocument(
  caseIndex: number,
  position: number,
): VolumeDocument {
  const arabic = (caseIndex + position) % 3 === 1;
  const file = pick(
    arabic ? ARABIC_FILES : FRENCH_FILES,
    Math.floor(caseIndex / 3) + position,
  );
  return {
    ...file,
    source: arabic
      ? 'arabicDocx'
      : file.originalName.endsWith('.pdf')
        ? 'frenchPdf'
        : 'frenchDocx',
    summary: arabic
      ? 'مقال افتتاحي يطلب فيه المدعي الحكم على المدعى عليها بأداء تعويضات. يعرض المقال الوقائع والطلبات والوثائق المرفقة.'
      : 'Document de procédure présentant les faits, les obligations des parties et les demandes. Il précise les montants réclamés et les pièces jointes.',
    keyPoints: arabic
      ? ['طلب التعويض عن الضرر', 'إرفاق الوثائق المثبتة']
      : [
          'Rappel des faits et de la procédure',
          'Montants réclamés détaillés par poste',
          'Pièces jointes listées en annexe',
        ],
    failed: caseIndex % 45 === 6 && position === 0,
  };
}

function pick<T>(values: readonly T[], index: number): T {
  return values[Math.floor(index) % values.length];
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

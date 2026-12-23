import type { EventType } from '../modules/calendar/events.types.js';
import type { CaseType, SettableStatus } from '../modules/cases/cases.types.js';
import type { ClientValues } from '../modules/clients/clients.types.js';
import type { Role } from '../modules/users/users.types.js';
import { DEMO_CASELOAD } from './demo-caseload.js';
import type { DemoDay } from './demo-days.js';

/**
 * The demo data of `npm run seed:demo`. Every person, company and case is FICTIONAL and matches
 * the files of docs/demo-documents (see its README), or comes from demo-caseload.ts. No password
 * here: the repository is public.
 */

type LawyerKey = 'lawyer' | 'secondLawyer' | 'thirdLawyer';

/** `.test` addresses can never belong to anyone (reserved domain). */
export const DEMO_USERS: Record<
  LawyerKey | 'assistant',
  { name: string; email: string; role: Role }
> = {
  lawyer: {
    name: 'Maître Salma Démo',
    email: 'salma.demo@mizan.test',
    role: 'LAWYER',
  },
  secondLawyer: {
    name: 'Maître Yassine Démo',
    email: 'yassine.demo@mizan.test',
    role: 'LAWYER',
  },
  thirdLawyer: {
    name: 'Maître Hicham Démo',
    email: 'hicham.demo@mizan.test',
    role: 'LAWYER',
  },
  assistant: {
    name: 'Imane Démo',
    email: 'imane.demo@mizan.test',
    role: 'ASSISTANT',
  },
};

export type DemoCase = {
  /** Found again by its CIN or ICE. */
  client: ClientValues;
  title: string;
  type: CaseType;
  /** Set once, right after the case is created. */
  status: SettableStatus | 'ARCHIVED';
  court?: string;
  opposingParty?: string;
  description: string;
  /** The first one opens the case. */
  lawyers: [LawyerKey, ...LawyerKey[]];
  assistant: boolean;
  /**
   * Only for the cases of demo-caseload.ts: opened that long ago, and all their dates follow today
   * at every run (demo-redate.ts). Without it, a case keeps the dates of its first run.
   */
  openedDaysAgo?: number;
  documents: { file: string; title: string; tags: string[] }[];
  /** `doneDay`: when it was marked done (needs `openedDaysAgo`). Left out = still to do. */
  deadlines: { title: string; day: DemoDay; doneDay?: number }[];
  events: {
    title: string;
    type: EventType;
    day: DemoDay;
    /** Morocco's clock (UTC+0), `HH:mm`. */
    start: string;
    end?: string;
    location: string;
    /** The document that announces it: one of `documents`. */
    sourceFile?: string;
  }[];
};

/** The cases of the demo script (docs/presentation/script-demo.md), with their documents. */
const SCRIPT_CASES: DemoCase[] = [
  {
    client: {
      type: 'COMPANY',
      companyName: 'Immobilière Anfa Exemple SA',
      ice: '000123456000078',
      firstName: 'Karim',
      lastName: 'Exemple',
      email: 'contact@anfa-exemple.test',
      address: '45, avenue des Exemples',
      city: 'Casablanca',
    },
    title: 'Bail commercial : loyers impayés et expulsion',
    type: 'COMMERCIAL',
    status: 'AWAITING_HEARING',
    court: 'Tribunal de commerce de Casablanca',
    opposingParty: 'Café Les Arcades Exemple SARL',
    description:
      'Loyers impayés de juin à novembre 2026 (90 000 DH). Demande de paiement, de résiliation du bail et d’expulsion.\nDossier du tribunal n° 2026/8206/4517.',
    lawyers: ['lawyer'],
    assistant: true,
    // convocation-audience.pdf is left out ON PURPOSE: it is uploaded live during the demo, and
    // its date becomes the hearing of 21 January 2027.
    documents: [
      {
        file: 'contrat-bail-commercial.pdf',
        title: 'Contrat de bail commercial',
        tags: ['bail'],
      },
      {
        file: 'requete-introductive-instance.docx',
        title: 'Requête introductive d’instance',
        tags: ['procédure', 'loyers impayés'],
      },
      {
        file: 'facture-honoraires.pdf',
        title: 'Facture d’honoraires n° 2026-045',
        tags: ['honoraires'],
      },
      {
        file: 'correspondance-client.docx',
        title: 'Lettre au client : audience du 21 janvier 2027',
        tags: ['client'],
      },
    ],
    deadlines: [{ title: 'Vérifier le relevé des loyers impayés', day: -3 }],
    events: [
      {
        title: 'Rendez-vous client : préparation de l’audience',
        type: 'MEETING',
        day: 12,
        start: '15:00',
        end: '16:00',
        location: 'Cabinet, salle de réunion',
      },
    ],
  },
  {
    client: {
      type: 'PERSON',
      firstName: 'يوسف',
      lastName: 'المثال',
      cin: 'XX000000',
      address: '7 زنقة الأمثلة',
      city: 'الدار البيضاء',
      notes: 'Youssef El Mithal. Documents en arabe.',
    },
    title: 'Licenciement abusif',
    type: 'LABOR',
    status: 'AWAITING_HEARING',
    court: 'المحكمة الابتدائية الاجتماعية بالدار البيضاء',
    opposingParty: 'شركة النسيج المثالية ش.م.م',
    description:
      'Technicien de maintenance licencié le 15 octobre 2026. Demande d’indemnités pour licenciement abusif.\nDossier du tribunal n° 2026/1501/2290.',
    lawyers: ['lawyer'],
    assistant: true,
    documents: [
      {
        file: 'مقال-افتتاحي-للدعوى.docx',
        title: 'مقال افتتاحي للدعوى',
        tags: ['procédure'],
      },
      {
        file: 'استدعاء-للجلسة.docx',
        title: 'استدعاء للجلسة',
        tags: ['audience'],
      },
    ],
    deadlines: [
      { title: 'Rassembler les bulletins de paie du client', day: 4 },
    ],
    events: [
      {
        title: 'Audience : licenciement abusif',
        type: 'HEARING',
        day: '2027-01-28',
        start: '10:00',
        location: 'المحكمة الابتدائية الاجتماعية بالدار البيضاء، القاعة رقم 5',
        sourceFile: 'استدعاء-للجلسة.docx',
      },
    ],
  },
  {
    client: {
      type: 'PERSON',
      firstName: 'Nadia',
      lastName: 'Exemple',
      cin: 'ZZ999999',
      email: 'nadia@exemple.test',
      address: '9, rue des Exemples',
      city: 'Rabat',
    },
    title: 'Accident de la circulation : dommages-intérêts',
    type: 'CIVIL',
    status: 'CLOSED',
    court: 'Tribunal de première instance de Rabat',
    opposingParty: 'Hamid Fictif et Assurances Exemple SA',
    description:
      'Piétonne renversée le 3 mars 2025. Jugement favorable du 14 novembre 2026.\nDossier du tribunal n° 2026/1201/0388.',
    // The assistant can't see it: this is what shows the access rule during the demo.
    lawyers: ['lawyer', 'secondLawyer'],
    assistant: false,
    documents: [
      {
        file: 'jugement-premiere-instance.pdf',
        title: 'Jugement de première instance n° 1452',
        tags: ['jugement'],
      },
    ],
    deadlines: [],
    events: [],
  },
];

export const DEMO_CASES: DemoCase[] = [...SCRIPT_CASES, ...DEMO_CASELOAD];

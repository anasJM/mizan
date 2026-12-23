import type { ClientValues } from '../modules/clients/clients.types.js';
import type { DemoCase } from './demo-data.js';

/**
 * A year of ordinary cases around the three of the demo script, so the dashboard has something to
 * show: every status and type, three lawyers, deadlines and hearings around today. All FICTIONAL.
 *
 * No documents on purpose: the assistant and the search keep answering from the demo documents
 * only, and seeding costs no AI call. Days are counted from today (demo-redate.ts).
 */

const TEXTILES: ClientValues = {
  type: 'COMPANY',
  companyName: 'Textiles Atlas Exemple SARL',
  ice: '000999000000011',
  firstName: 'Hind',
  lastName: 'Exemple',
  email: 'contact@textiles-exemple.test',
  city: 'Casablanca',
};
const TRANSPORTS: ClientValues = {
  type: 'COMPANY',
  companyName: 'Transports Rif Exemple SA',
  ice: '000999000000022',
  email: 'contact@transports-exemple.test',
  city: 'Tanger',
};
const HOTEL: ClientValues = {
  type: 'COMPANY',
  companyName: 'Hôtel Jardin Exemple SA',
  ice: '000999000000033',
  firstName: 'Mehdi',
  lastName: 'Fictif',
  email: 'direction@hotel-exemple.test',
  city: 'Marrakech',
};
const PROMOTION: ClientValues = {
  type: 'COMPANY',
  companyName: 'Promotion Souss Exemple SARL',
  ice: '000999000000044',
  email: 'contact@promotion-exemple.test',
  city: 'Agadir',
};
const SAMIRA: ClientValues = {
  type: 'PERSON',
  firstName: 'Samira',
  lastName: 'Exemple',
  cin: 'XX000011',
  city: 'Rabat',
};
const OMAR: ClientValues = {
  type: 'PERSON',
  firstName: 'Omar',
  lastName: 'Fictif',
  cin: 'XX000022',
  city: 'Casablanca',
};
const RACHID: ClientValues = {
  type: 'PERSON',
  firstName: 'Rachid',
  lastName: 'Fictif',
  cin: 'XX000033',
  city: 'Mohammedia',
};
const LEILA: ClientValues = {
  type: 'PERSON',
  firstName: 'Leïla',
  lastName: 'Exemple',
  cin: 'XX000044',
  email: 'leila@exemple.test',
  city: 'Casablanca',
};
const SOUAD: ClientValues = {
  type: 'PERSON',
  firstName: 'سعاد',
  lastName: 'المثال',
  cin: 'XX000055',
  city: 'الدار البيضاء',
  notes: 'Souad El Mithal.',
};

/** Oldest first: the case references then follow the opening dates. */
export const DEMO_CASELOAD: DemoCase[] = [
  {
    client: TEXTILES,
    title: 'Recouvrement de factures impayées',
    type: 'COMMERCIAL',
    status: 'CLOSED',
    court: 'Tribunal de commerce de Casablanca',
    opposingParty: 'Boutique Lina Exemple SARL',
    description:
      'Quatre factures de tissu impayées. Accord trouvé avec un paiement en trois fois.',
    lawyers: ['lawyer'],
    assistant: true,
    openedDaysAgo: 338,
    documents: [],
    deadlines: [
      { title: 'Vérifier le dernier versement', day: -120, doneDay: -121 },
    ],
    events: [],
  },
  {
    client: PROMOTION,
    title: 'Refus d’un permis de construire',
    type: 'ADMINISTRATIVE',
    status: 'ARCHIVED',
    court: 'Tribunal administratif d’Agadir',
    opposingParty: 'Commune fictive de Tamdint',
    description:
      'Recours contre un refus de permis. Le permis a été accordé en cours de procédure.',
    lawyers: ['thirdLawyer'],
    assistant: false,
    openedDaysAgo: 295,
    documents: [],
    deadlines: [],
    events: [],
  },
  {
    client: SAMIRA,
    title: 'Divorce et garde des enfants',
    type: 'FAMILY',
    status: 'CLOSED',
    court: 'Tribunal de première instance de Rabat, section de la famille',
    opposingParty: 'Tarik Exemple',
    description: 'Divorce par consentement mutuel, garde des deux enfants.',
    lawyers: ['secondLawyer'],
    assistant: false,
    openedDaysAgo: 280,
    documents: [],
    deadlines: [
      { title: 'Remettre le jugement à la cliente', day: -70, doneDay: -72 },
    ],
    events: [],
  },
  {
    client: OMAR,
    title: 'Vices cachés dans un appartement neuf',
    type: 'CIVIL',
    status: 'IN_PROGRESS',
    court: 'Tribunal de première instance de Casablanca',
    opposingParty: 'Résidences Exemple SARL',
    description:
      'Infiltrations dans un appartement livré récemment. Demande de réparation.',
    lawyers: ['thirdLawyer'],
    assistant: true,
    openedDaysAgo: 255,
    documents: [],
    deadlines: [
      { title: 'Obtenir le rapport de l’expert', day: -45, doneDay: -20 },
      { title: 'Répondre au devis de réparation', day: 13 },
    ],
    events: [
      {
        title: 'Visite de l’appartement avec l’expert',
        type: 'MEETING',
        day: 10,
        start: '11:00',
        end: '12:00',
        location: 'Résidence Exemple, Casablanca',
      },
    ],
  },
  {
    client: HOTEL,
    title: 'Plainte pour abus de confiance',
    type: 'PENAL',
    status: 'IN_PROGRESS',
    court: 'Tribunal de première instance de Marrakech',
    opposingParty: 'Adil Fictif, ancien comptable',
    description:
      'Des recettes de l’hôtel n’ont pas été versées. Plainte avec constitution de partie civile.',
    lawyers: ['secondLawyer', 'thirdLawyer'],
    assistant: false,
    openedDaysAgo: 200,
    documents: [],
    deadlines: [
      { title: 'Déposer la liste des témoins', day: -38, doneDay: -26 },
      { title: 'Préparer l’audition du gérant', day: 20 },
    ],
    events: [
      {
        title: 'Audience : audition des témoins',
        type: 'HEARING',
        day: 15,
        start: '09:00',
        location: 'Salle 2',
      },
    ],
  },
  {
    client: RACHID,
    title: 'Heures supplémentaires non payées',
    type: 'LABOR',
    status: 'CLOSED',
    court: 'Tribunal social de Casablanca',
    opposingParty: 'Imprimerie Exemple SARL',
    description:
      'Deux ans d’heures supplémentaires non payées. Conciliation réussie.',
    lawyers: ['lawyer'],
    assistant: true,
    openedDaysAgo: 190,
    documents: [],
    deadlines: [
      {
        title: 'Signer le procès-verbal de conciliation',
        day: -100,
        doneDay: -100,
      },
    ],
    events: [],
  },
  {
    client: TRANSPORTS,
    title: 'Rupture d’un contrat de transport',
    type: 'COMMERCIAL',
    status: 'IN_PROGRESS',
    court: 'Tribunal de commerce de Tanger',
    opposingParty: 'Agrumes Exemple SA',
    description:
      'Contrat de transport rompu sans préavis. Demande de réparation du préjudice.',
    lawyers: ['lawyer'],
    assistant: true,
    openedDaysAgo: 163,
    documents: [],
    deadlines: [
      { title: 'Répondre aux conclusions adverses', day: -6 },
      { title: 'Payer la provision de l’expert', day: 16, doneDay: -1 },
    ],
    events: [
      {
        title: 'Audience : rupture de contrat',
        type: 'HEARING',
        day: 6,
        start: '09:30',
        location: 'Salle 4',
      },
    ],
  },
  {
    client: SOUAD,
    title: 'نفقة الأبناء',
    type: 'FAMILY',
    status: 'AWAITING_HEARING',
    court: 'المحكمة الابتدائية بالدار البيضاء، قسم قضاء الأسرة',
    opposingParty: 'حميد المثال',
    description:
      'Demande de révision de la pension alimentaire de deux enfants.',
    lawyers: ['secondLawyer'],
    assistant: true,
    openedDaysAgo: 108,
    documents: [],
    deadlines: [{ title: 'Réunir les justificatifs de revenus', day: 5 }],
    events: [
      {
        title: 'Audience : pension alimentaire',
        type: 'HEARING',
        day: 0,
        start: '09:30',
        location: 'القاعة رقم 3',
      },
    ],
  },
  {
    client: LEILA,
    title: 'Trouble de voisinage : travaux sans autorisation',
    type: 'CIVIL',
    status: 'IN_PROGRESS',
    court: 'Tribunal de première instance de Casablanca',
    opposingParty: 'Syndic fictif de la résidence Les Oliviers',
    description:
      'Travaux bruyants et ouverture d’un mur porteur sans autorisation.',
    lawyers: ['thirdLawyer'],
    assistant: false,
    openedDaysAgo: 95,
    documents: [],
    deadlines: [{ title: 'Faire établir un constat', day: -2 }],
    events: [],
  },
  {
    client: TEXTILES,
    title: 'Contestation d’un redressement fiscal',
    type: 'ADMINISTRATIVE',
    status: 'AWAITING_HEARING',
    court: 'Tribunal administratif de Casablanca',
    opposingParty: 'Administration fiscale',
    description:
      'Redressement sur la TVA de deux exercices, contesté en partie.',
    lawyers: ['lawyer'],
    assistant: false,
    openedDaysAgo: 82,
    documents: [],
    deadlines: [{ title: 'Déposer le mémoire en réplique', day: 7 }],
    events: [
      {
        title: 'Audience : redressement fiscal',
        type: 'HEARING',
        day: 9,
        start: '10:30',
        location: 'Salle 1',
      },
    ],
  },
  {
    client: RACHID,
    title: 'Accident du travail : indemnisation',
    type: 'LABOR',
    status: 'AWAITING_HEARING',
    court: 'Tribunal social de Casablanca',
    opposingParty: 'Assurances Exemple SA',
    description: 'Chute sur un chantier. Le taux d’incapacité est contesté.',
    lawyers: ['secondLawyer'],
    assistant: true,
    openedDaysAgo: 61,
    documents: [],
    deadlines: [{ title: 'Transmettre le certificat médical', day: 9 }],
    events: [
      {
        title: 'Audience de conciliation',
        type: 'HEARING',
        day: -7,
        start: '10:00',
        location: 'Salle 6',
      },
      {
        title: 'Audience : accident du travail',
        type: 'HEARING',
        day: 1,
        start: '10:00',
        location: 'Salle 6',
      },
    ],
  },
  {
    client: HOTEL,
    title: 'Litige entre associés',
    type: 'COMMERCIAL',
    status: 'IN_PROGRESS',
    court: 'Tribunal de commerce de Marrakech',
    opposingParty: 'Reda Fictif, associé minoritaire',
    description:
      'Désaccord sur la répartition des bénéfices et la gestion de l’hôtel.',
    lawyers: ['lawyer', 'thirdLawyer'],
    assistant: true,
    openedDaysAgo: 44,
    documents: [],
    deadlines: [
      { title: 'Déposer les conclusions en réponse', day: 1 },
      { title: 'Convoquer l’assemblée des associés', day: 21 },
    ],
    events: [
      {
        title: 'Réunion avec les associés',
        type: 'MEETING',
        day: 1,
        start: '15:00',
        end: '16:30',
        location: 'Cabinet, salle de réunion',
      },
    ],
  },
  {
    client: TRANSPORTS,
    title: 'Chèque sans provision',
    type: 'PENAL',
    status: 'OPEN',
    court: 'Tribunal de première instance de Tanger',
    opposingParty: 'Négoce Exemple SARL',
    description: 'Chèque de 42 000 DH revenu impayé.',
    lawyers: ['thirdLawyer'],
    assistant: false,
    openedDaysAgo: 27,
    documents: [],
    deadlines: [
      { title: 'Obtenir l’attestation de la banque', day: 8, doneDay: -1 },
    ],
    events: [
      {
        title: 'Rappeler le greffe',
        type: 'REMINDER',
        day: 5,
        start: '09:00',
        location: 'Téléphone',
      },
    ],
  },
  {
    client: LEILA,
    title: 'Succession : partage d’un terrain',
    type: 'CIVIL',
    status: 'OPEN',
    court: 'Tribunal de première instance de Casablanca',
    opposingParty: 'Cohéritiers',
    description:
      'Terrain en indivision entre quatre héritiers. Partage amiable recherché.',
    lawyers: ['lawyer'],
    assistant: true,
    openedDaysAgo: 18,
    documents: [],
    deadlines: [{ title: 'Demander le certificat de propriété', day: 2 }],
    events: [
      {
        title: 'Rendez-vous avec les héritiers',
        type: 'MEETING',
        day: 0,
        start: '15:00',
        end: '16:00',
        location: 'Cabinet',
      },
    ],
  },
  {
    client: TEXTILES,
    title: 'Résiliation d’un contrat de distribution',
    type: 'COMMERCIAL',
    status: 'IN_PROGRESS',
    court: 'Tribunal de commerce de Casablanca',
    opposingParty: 'Distribution Exemple SA',
    description:
      'Le distributeur n’atteint plus les ventes minimales prévues au contrat.',
    lawyers: ['secondLawyer'],
    assistant: true,
    openedDaysAgo: 10,
    documents: [],
    deadlines: [
      { title: 'Envoyer la mise en demeure', day: 0, doneDay: -1 },
      { title: 'Chiffrer les stocks invendus', day: 17 },
    ],
    events: [],
  },
  {
    client: PROMOTION,
    title: 'Relecture des statuts d’une société',
    type: 'OTHER',
    status: 'OPEN',
    description: 'Mission de conseil : relire les statuts avant leur dépôt.',
    lawyers: ['lawyer'],
    assistant: true,
    openedDaysAgo: 3,
    documents: [],
    deadlines: [
      { title: 'Réunir les pièces des associés', day: 0, doneDay: 0 },
      { title: 'Remettre la version corrigée', day: 19 },
    ],
    events: [],
  },
];

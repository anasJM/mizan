/**
 * Generates the fake FR/AR demo documents in docs/demo-documents/ (committed), plus their README.
 * Every name, number and case below is FICTIONAL ("Exemple", "Démo", "المثال" = "the example").
 *
 * Run from backend/:  npx tsx scripts/generate-demo-documents.ts
 *
 * French documents: PDF (pdfkit) and DOCX. Arabic documents: DOCX only, because pdfkit
 * doesn't shape Arabic letters. The script ends by reading every file back with the app's own
 * text extraction, so we know Day 6 will get text out of them.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AlignmentType, Document, Packer, Paragraph, TextRun } from 'docx';
import PDFDocument from 'pdfkit';
import { extractText } from '../src/modules/documents/text-extraction.js';

const OUT_DIR = join(import.meta.dirname, '..', '..', 'docs', 'demo-documents');

const FOOTER_FR = 'Document fictif généré pour la démonstration de Mizan AI. Toute ressemblance avec des personnes ou sociétés réelles serait fortuite.';
const FOOTER_AR = 'وثيقة وهمية أنشئت لأغراض العرض التوضيحي لتطبيق ميزان. أي تشابه مع أشخاص أو شركات حقيقية هو محض صدفة.';

type Block =
  | { kind: 'center'; text: string } // letterhead lines
  | { kind: 'title'; text: string }
  | { kind: 'heading'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'item'; text: string }
  | { kind: 'right'; text: string }; // date / signature

type DemoDocument = {
  file: string;
  format: 'pdf' | 'docx';
  lang: 'fr' | 'ar';
  title: string;
  /** Which fictional case it belongs to (see CASES). */
  caseKey: 'A' | 'B' | 'C';
  /** Dates the Day 6 AI should find. */
  keyDates: string;
  blocks: Block[];
};

const center = (text: string): Block => ({ kind: 'center', text });
const title = (text: string): Block => ({ kind: 'title', text });
const heading = (text: string): Block => ({ kind: 'heading', text });
const p = (text: string): Block => ({ kind: 'p', text });
const item = (text: string): Block => ({ kind: 'item', text });
const right = (text: string): Block => ({ kind: 'right', text });

const CASES = {
  A: {
    label: 'Bail commercial : loyers impayés et expulsion',
    type: 'COMMERCIAL',
    status: 'AWAITING_HEARING',
    client: 'Immobilière Anfa Exemple SA (société, ICE 000123456000078), représentée par M. Karim Exemple',
    opposing: 'Café Les Arcades Exemple SARL',
    court: 'Tribunal de commerce de Casablanca, dossier n° 2026/8206/4517',
  },
  B: {
    label: 'Licenciement abusif (Arabic documents)',
    type: 'LABOR',
    status: 'AWAITING_HEARING',
    client: 'يوسف المثال / Youssef El Mithal (personne, CIN XX000000)',
    opposing: 'شركة النسيج المثالية ش.م.م (Textiles Exemple SARL)',
    court: 'المحكمة الابتدائية الاجتماعية بالدار البيضاء, dossier n° 2026/1501/2290',
  },
  C: {
    label: 'Accident de la circulation : dommages-intérêts (jugé)',
    type: 'CIVIL',
    status: 'CLOSED',
    client: 'Nadia Exemple (personne, CIN ZZ999999)',
    opposing: 'Hamid Fictif et Assurances Exemple SA',
    court: 'Tribunal de première instance de Rabat, dossier n° 2026/1201/0388',
  },
} as const;

const LAWYER_FR = 'Maître Salma Démo, avocate au Barreau de Casablanca';
const FIRM_FR = 'Cabinet Mizan Démo, 3, rue des Exemples, 20000 Casablanca';

const DOCUMENTS: DemoDocument[] = [
  {
    file: 'contrat-bail-commercial.pdf',
    format: 'pdf',
    lang: 'fr',
    title: 'Contrat de bail commercial',
    caseKey: 'A',
    keyDates: 'signé le 1er mars 2022 ; durée 3 ans à compter du 1er mars 2022 ; loyer payable avant le 5 de chaque mois',
    blocks: [
      title('CONTRAT DE BAIL COMMERCIAL'),
      center('(Loi n° 49-16 relative aux baux des immeubles ou des locaux loués à usage commercial, industriel ou artisanal)'),
      heading('ENTRE LES SOUSSIGNÉS'),
      p("Immobilière Anfa Exemple SA, société anonyme au capital de 5 000 000 dirhams, dont le siège est au 45, avenue des Exemples, Casablanca, ICE 000123456000078, représentée par son président-directeur général, M. Karim Exemple, ci-après dénommée « le Bailleur »,"),
      p("ET Café Les Arcades Exemple SARL, société à responsabilité limitée au capital de 100 000 dirhams, dont le siège est au 12, boulevard des Exemples, Casablanca, ICE 000987654000021, représentée par son gérant, M. Omar Fictif, ci-après dénommée « le Preneur »."),
      heading('Article 1 - Objet'),
      p("Le Bailleur donne à bail commercial au Preneur, qui accepte, un local situé au rez-de-chaussée de l'immeuble sis 12, boulevard des Exemples, Casablanca, d'une superficie de 120 m², destiné exclusivement à l'exploitation d'un café-restaurant."),
      heading('Article 2 - Durée'),
      p("Le présent bail est consenti pour une durée de trois (3) ans à compter du 1er mars 2022. Il se renouvelle par tacite reconduction, sauf congé donné dans les formes et délais prévus par la loi n° 49-16."),
      heading('Article 3 - Loyer'),
      p("Le loyer mensuel est fixé à quinze mille dirhams (15 000 DH) hors taxes, payable d'avance avant le 5 de chaque mois par virement bancaire sur le compte du Bailleur. Le loyer pourra être révisé dans les conditions prévues par la loi n° 07-03."),
      heading('Article 4 - Dépôt de garantie'),
      p("Le Preneur verse ce jour au Bailleur la somme de quarante-cinq mille dirhams (45 000 DH), correspondant à trois mois de loyer, à titre de dépôt de garantie. Cette somme sera restituée en fin de bail, déduction faite des sommes dues."),
      heading('Article 5 - Obligations du Preneur'),
      p("Le Preneur s'engage à payer le loyer aux échéances convenues, à user des lieux conformément à leur destination, à les entretenir en bon état et à ne pas céder le bail sans l'accord écrit du Bailleur."),
      heading('Article 6 - Clause résolutoire'),
      p("À défaut de paiement d'un seul terme de loyer à son échéance, et quinze jours après une mise en demeure restée sans effet, le Bailleur pourra saisir le tribunal compétent afin de faire constater la résiliation du bail et ordonner l'expulsion du Preneur."),
      heading('Article 7 - Juridiction'),
      p('Tout litige relatif au présent contrat relève de la compétence du Tribunal de commerce de Casablanca.'),
      right('Fait à Casablanca, le 1er mars 2022, en deux exemplaires originaux.'),
      right('Pour le Bailleur : M. Karim Exemple          Pour le Preneur : M. Omar Fictif'),
    ],
  },
  {
    file: 'requete-introductive-instance.docx',
    format: 'docx',
    lang: 'fr',
    title: "Requête introductive d'instance",
    caseKey: 'A',
    keyDates: 'déposée le 2 décembre 2026 ; loyers impayés de juin à novembre 2026 ; mise en demeure du 15 septembre 2026',
    blocks: [
      center('À Monsieur le Président du Tribunal de commerce de Casablanca'),
      title("REQUÊTE INTRODUCTIVE D'INSTANCE"),
      center('Objet : recouvrement de loyers commerciaux impayés, résiliation du bail et expulsion'),
      heading('POUR'),
      p(`Immobilière Anfa Exemple SA, ICE 000123456000078, dont le siège est au 45, avenue des Exemples, Casablanca, agissant par son président-directeur général, M. Karim Exemple, ayant pour avocat ${LAWYER_FR}, en son cabinet sis 3, rue des Exemples, Casablanca, où domicile est élu.`),
      heading('CONTRE'),
      p("Café Les Arcades Exemple SARL, ICE 000987654000021, dont le siège est au 12, boulevard des Exemples, Casablanca, prise en la personne de son gérant, M. Omar Fictif."),
      heading('EXPOSÉ DES FAITS'),
      p("Par contrat du 1er mars 2022, la requérante a donné à bail commercial à la défenderesse un local sis 12, boulevard des Exemples, Casablanca, moyennant un loyer mensuel de 15 000 dirhams."),
      p("Depuis le mois de juin 2026, la défenderesse a cessé tout paiement. Les loyers de juin, juillet, août, septembre, octobre et novembre 2026 demeurent impayés, soit un arriéré de 90 000 dirhams."),
      p("Par lettre du 15 septembre 2026, notifiée par huissier de justice, la requérante a mis la défenderesse en demeure de régler les sommes dues dans un délai de quinze jours. Cette mise en demeure est restée sans effet."),
      heading('DISCUSSION'),
      p("Le défaut de paiement du loyer constitue un manquement grave du preneur à son obligation principale. Conformément à la loi n° 49-16 et à l'article 6 du contrat, la requérante est fondée à solliciter la résiliation du bail et l'expulsion de la défenderesse."),
      heading('PAR CES MOTIFS'),
      p("La requérante sollicite qu'il plaise au Tribunal :"),
      item('condamner la défenderesse à lui payer la somme de 90 000 DH au titre des loyers impayés de juin à novembre 2026, ainsi que les loyers échus jusqu’à la libération des lieux ;'),
      item('condamner la défenderesse à lui payer la somme de 10 000 DH à titre de dommages-intérêts ;'),
      item("prononcer la résiliation du bail et ordonner l'expulsion de la défenderesse et de tout occupant de son chef ;"),
      item("ordonner l'exécution provisoire et condamner la défenderesse aux dépens."),
      heading('PIÈCES JOINTES'),
      item('Contrat de bail commercial du 1er mars 2022'),
      item('Mise en demeure du 15 septembre 2026 et procès-verbal de notification'),
      item('Relevé des loyers impayés'),
      right('Casablanca, le 2 décembre 2026'),
      right(`Pour la requérante, ${LAWYER_FR}`),
    ],
  },
  {
    file: 'convocation-audience.pdf',
    format: 'pdf',
    lang: 'fr',
    title: "Convocation à l'audience",
    caseKey: 'A',
    keyDates: 'AUDIENCE le jeudi 21 janvier 2027 à 9 h 30, salle n° 3 ; convocation du 14 décembre 2026',
    blocks: [
      center('ROYAUME DU MAROC'),
      center('Ministère de la Justice'),
      center('Tribunal de commerce de Casablanca - Secrétariat-greffe'),
      title("CONVOCATION À L'AUDIENCE"),
      p('Dossier n° 2026/8206/4517'),
      p('Nature de l’affaire : bail commercial - recouvrement de loyers et expulsion'),
      p(`Demanderesse : Immobilière Anfa Exemple SA, représentée par ${LAWYER_FR}`),
      p('Défenderesse : Café Les Arcades Exemple SARL, 12, boulevard des Exemples, Casablanca'),
      p(`Le greffier soussigné convoque Immobilière Anfa Exemple SA, demanderesse, en la personne de son avocat, ${LAWYER_FR}, à comparaître à l'audience publique du Tribunal de commerce de Casablanca qui se tiendra :`),
      center('le jeudi 21 janvier 2027 à 9 h 30, salle n° 3'),
      p("au siège du tribunal, afin d'y être entendue dans l'affaire visée ci-dessus. Les parties sont invitées à produire, au plus tard à cette audience, toutes pièces et conclusions utiles."),
      p("Le défaut de comparution n'empêche pas le tribunal de statuer au vu des pièces du dossier."),
      right('Fait à Casablanca, le 14 décembre 2026'),
      right('Le greffier'),
    ],
  },
  {
    file: 'facture-honoraires.pdf',
    format: 'pdf',
    lang: 'fr',
    title: "Facture d'honoraires n° 2026-045",
    caseKey: 'A',
    keyDates: 'émise le 10 décembre 2026 ; à régler avant le 10 janvier 2027',
    blocks: [
      center(FIRM_FR),
      center(`${LAWYER_FR} - IF 00000000 - ICE 000000000000000`),
      title("FACTURE D'HONORAIRES N° 2026-045"),
      p('Date : 10 décembre 2026'),
      p('Client : Immobilière Anfa Exemple SA, 45, avenue des Exemples, Casablanca - ICE 000123456000078'),
      p('Objet : procédure de recouvrement de loyers et d’expulsion contre Café Les Arcades Exemple SARL (Tribunal de commerce de Casablanca, dossier n° 2026/8206/4517)'),
      heading('Détail des prestations'),
      item('Étude du dossier et rédaction de la requête introductive d’instance : 6 000,00 DH'),
      item('Représentation à l’audience du 21 janvier 2027 (forfait) : 4 000,00 DH'),
      item('Frais de dossier, de notification et de déplacement : 2 000,00 DH'),
      p('Total hors taxes : 12 000,00 DH'),
      p('TVA (10 %) : 1 200,00 DH'),
      p('Total TTC : 13 200,00 DH'),
      p('Arrêtée la présente facture à la somme de treize mille deux cents dirhams toutes taxes comprises.'),
      p('Conditions de paiement : à régler avant le 10 janvier 2027, par virement sur le compte n° 000 000 0000000000000000 00 (compte fictif).'),
      right(LAWYER_FR),
    ],
  },
  {
    file: 'correspondance-client.docx',
    format: 'docx',
    lang: 'fr',
    title: 'Lettre au client : audience du 21 janvier 2027',
    caseKey: 'A',
    keyDates: 'lettre du 15 décembre 2026 ; audience le 21 janvier 2027 à 9 h 30 ; pièces à fournir avant le 8 janvier 2027',
    blocks: [
      center(FIRM_FR),
      right('Casablanca, le 15 décembre 2026'),
      p('Monsieur Karim Exemple'),
      p('Président-directeur général, Immobilière Anfa Exemple SA'),
      p('45, avenue des Exemples, Casablanca'),
      p('Objet : Immobilière Anfa Exemple c/ Café Les Arcades Exemple - audience du 21 janvier 2027'),
      p('Monsieur le Président,'),
      p("Je fais suite à notre entretien du 28 novembre 2026. La requête introductive d'instance a été déposée au Tribunal de commerce de Casablanca le 2 décembre 2026, sous le numéro de dossier 2026/8206/4517."),
      p("Nous avons reçu la convocation du greffe : l'affaire sera appelée à l'audience du jeudi 21 janvier 2027 à 9 h 30, salle n° 3. Votre présence n'est pas obligatoire, je vous représenterai."),
      p('Afin de renforcer notre dossier, je vous remercie de me faire parvenir, au plus tard le 8 janvier 2027, les pièces suivantes :'),
      item('les relevés bancaires de juin à novembre 2026 montrant l’absence de virement du preneur ;'),
      item("une copie de l'état des lieux d'entrée du 1er mars 2022 ;"),
      item("l'accusé de réception de la mise en demeure du 15 septembre 2026."),
      p('Vous trouverez également ci-joint notre facture d’honoraires n° 2026-045.'),
      p("Je reste à votre disposition pour toute question et vous prie d'agréer, Monsieur le Président, l'expression de mes salutations distinguées."),
      right(LAWYER_FR),
    ],
  },
  {
    file: 'jugement-premiere-instance.pdf',
    format: 'pdf',
    lang: 'fr',
    title: 'Jugement de première instance n° 1452',
    caseKey: 'C',
    keyDates: 'jugement rendu le 14 novembre 2026 ; accident du 3 mars 2025',
    blocks: [
      center('ROYAUME DU MAROC'),
      center('AU NOM DE SA MAJESTÉ LE ROI ET CONFORMÉMENT À LA LOI'),
      center('Tribunal de première instance de Rabat - Chambre civile'),
      title('JUGEMENT N° 1452'),
      center('Dossier civil n° 2026/1201/0388 - Rendu le 14 novembre 2026'),
      heading('ENTRE'),
      p(`Mme Nadia Exemple, demeurant au 9, rue des Exemples, Rabat, CIN ZZ999999, demanderesse, représentée par ${LAWYER_FR} ;`),
      heading('ET'),
      p('M. Hamid Fictif, demeurant à Rabat, défendeur, et Assurances Exemple SA, assureur du véhicule, défenderesse, représentés par Maître Rachid Exemple, avocat au Barreau de Rabat.'),
      heading('LES FAITS ET LA PROCÉDURE'),
      p("Le 3 mars 2025, à Rabat, le véhicule conduit par M. Hamid Fictif a percuté la demanderesse alors qu'elle traversait sur un passage piéton. Elle a subi une fracture de la jambe droite et une incapacité temporaire totale de soixante jours, constatées par le rapport d'expertise médicale déposé le 12 septembre 2026."),
      p('Par requête du 20 mai 2026, la demanderesse a sollicité la condamnation solidaire des défendeurs à réparer son préjudice.'),
      heading('LES MOTIFS'),
      p("Attendu qu'il ressort du procès-verbal de police et des témoignages que le conducteur n'a pas respecté la priorité due au piéton engagé sur le passage protégé ; que sa responsabilité est entière ;"),
      p("Attendu que, au vu du rapport d'expertise, le préjudice corporel de la demanderesse doit être évalué à 45 000 dirhams ;"),
      heading('PAR CES MOTIFS'),
      p('Le Tribunal, statuant publiquement, contradictoirement et en premier ressort :'),
      item('déclare M. Hamid Fictif entièrement responsable de l’accident du 3 mars 2025 ;'),
      item('condamne solidairement M. Hamid Fictif et Assurances Exemple SA à payer à Mme Nadia Exemple la somme de 45 000 DH à titre de dommages-intérêts, ainsi que 3 000 DH au titre des frais d’expertise ;'),
      item('rejette le surplus des demandes et condamne les défendeurs aux dépens.'),
      p('Ainsi jugé et prononcé en audience publique, le 14 novembre 2026.'),
      right('Le Président          Le Greffier'),
    ],
  },
  {
    file: 'مقال-افتتاحي-للدعوى.docx',
    format: 'docx',
    lang: 'ar',
    title: 'مقال افتتاحي للدعوى',
    caseKey: 'B',
    keyDates: 'requête du 1 décembre 2026 ; embauche le 1 février 2018 ; licenciement le 15 octobre 2026 ; tentative de conciliation le 5 novembre 2026',
    blocks: [
      center('المملكة المغربية'),
      center('إلى السيد رئيس المحكمة الابتدائية الاجتماعية بالدار البيضاء'),
      title('مقال افتتاحي للدعوى'),
      center('الموضوع: التعويض عن الطرد التعسفي'),
      heading('لفائدة'),
      p('السيد يوسف المثال، الحامل للبطاقة الوطنية رقم XX000000، الساكن بـ 7 زنقة الأمثلة، الدار البيضاء، ينوب عنه الأستاذة سلمى ديمو، المحامية بهيئة الدار البيضاء.'),
      heading('ضد'),
      p('شركة النسيج المثالية ش.م.م، في شخص ممثلها القانوني، الكائن مقرها بالحي الصناعي المثالي، الدار البيضاء.'),
      heading('الوقائع'),
      p('يتشرف العارض بأن يعرض على سيادتكم أنه اشتغل لدى المدعى عليها بصفة تقني صيانة منذ 1 فبراير 2018 بأجر شهري قدره 6.500 درهم.'),
      p('وأنه بتاريخ 15 أكتوبر 2026 فوجئ بطرده من العمل دون سابق إنذار ودون احترام المسطرة المنصوص عليها في المواد من 62 إلى 65 من مدونة الشغل.'),
      p('وأنه تقدم بشكاية إلى مفتشية الشغل، التي استدعت المشغلة لمحاولة الصلح بتاريخ 5 نونبر 2026، دون أن تسفر هذه المحاولة عن أي نتيجة كما يثبت ذلك محضر عدم التصالح.'),
      heading('لأجله'),
      p('يلتمس العارض من المحكمة الموقرة الحكم على المدعى عليها بأدائها لفائدته المبالغ التالية:'),
      item('التعويض عن مهلة الإخطار: 6.500 درهم'),
      item('التعويض عن الفصل: 25.350 درهم'),
      item('التعويض عن الضرر: 58.500 درهم'),
      item('مع شمول الحكم بالنفاذ المعجل وتحميل المدعى عليها الصائر.'),
      heading('المرفقات'),
      item('شهادة العمل'),
      item('نسخ من بيانات الأجر'),
      item('محضر عدم التصالح المنجز من طرف مفتشية الشغل'),
      right('وحرر بالدار البيضاء في 1 دجنبر 2026'),
      right('عن العارض: الأستاذة سلمى ديمو'),
    ],
  },
  {
    file: 'استدعاء-للجلسة.docx',
    format: 'docx',
    lang: 'ar',
    title: 'استدعاء للجلسة',
    caseKey: 'B',
    keyDates: 'AUDIENCE le jeudi 28 janvier 2027 à 10 h 00, salle n° 5 ; convocation du 16 décembre 2026',
    blocks: [
      center('المملكة المغربية'),
      center('وزارة العدل'),
      center('المحكمة الابتدائية الاجتماعية بالدار البيضاء - كتابة الضبط'),
      title('استدعاء للحضور إلى الجلسة'),
      p('رقم الملف: 2026/1501/2290'),
      p('المدعي: السيد يوسف المثال'),
      p('المدعى عليها: شركة النسيج المثالية ش.م.م'),
      p('يستدعى السيد يوسف المثال، بواسطة نائبته الأستاذة سلمى ديمو، المحامية بهيئة الدار البيضاء،'),
      p('للحضور إلى الجلسة العلنية التي ستنعقد يوم الخميس 28 يناير 2027 (28/01/2027) على الساعة العاشرة صباحا (10:00) بالقاعة رقم 5 بمقر المحكمة،'),
      p('وذلك للنظر في الدعوى المتعلقة بالتعويض عن الطرد التعسفي المرفوعة ضد شركة النسيج المثالية ش.م.م.'),
      p('ويطلب من الأطراف الإدلاء بجميع الوثائق والمذكرات التي يرونها مفيدة في أجل أقصاه تاريخ الجلسة.'),
      right('حرر بالدار البيضاء في 16 دجنبر 2026'),
      right('كاتب الضبط'),
    ],
  },
];

// ---------- PDF (French only) ----------

async function renderPdf(doc: DemoDocument): Promise<Buffer> {
  const pdf = new PDFDocument({
    size: 'A4',
    margin: 60,
    info: { Title: doc.title, Author: 'Mizan AI (démonstration)' },
  });
  const chunks: Buffer[] = [];
  pdf.on('data', (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<void>((resolve) => pdf.on('end', () => resolve()));

  const width = pdf.page.width - 120;
  pdf.font('Helvetica-Oblique').fontSize(8).fillColor('#78716C').text('DOCUMENT FICTIF - DÉMONSTRATION', { align: 'right' });
  pdf.moveDown(1).fillColor('#1C1917');

  for (const block of doc.blocks) {
    switch (block.kind) {
      case 'center':
        pdf.font('Helvetica').fontSize(10).text(block.text, { align: 'center', width });
        break;
      case 'title':
        pdf.moveDown(0.8).font('Helvetica-Bold').fontSize(15).text(block.text, { align: 'center', width }).moveDown(0.6);
        break;
      case 'heading':
        pdf.moveDown(0.6).font('Helvetica-Bold').fontSize(11).text(block.text, { width }).moveDown(0.2);
        break;
      case 'p':
        pdf.font('Helvetica').fontSize(11).text(block.text, { align: 'justify', width }).moveDown(0.4);
        break;
      case 'item':
        pdf.font('Helvetica').fontSize(11).text(`-  ${block.text}`, { indent: 12, width }).moveDown(0.2);
        break;
      case 'right':
        pdf.moveDown(0.6).font('Helvetica').fontSize(11).text(block.text, { align: 'right', width });
        break;
    }
  }

  pdf.moveDown(2).font('Helvetica-Oblique').fontSize(8).fillColor('#78716C').text(FOOTER_FR, { align: 'center', width });
  pdf.end();
  await done;
  return Buffer.concat(chunks);
}

// ---------- DOCX (French and Arabic) ----------

async function renderDocx(doc: DemoDocument): Promise<Buffer> {
  const rtl = doc.lang === 'ar';
  const font = { ascii: 'Arial', hAnsi: 'Arial', cs: 'Arial' };
  const run = (text: string, options: { bold?: boolean; size?: number; italics?: boolean; color?: string } = {}) =>
    new TextRun({
      text,
      font,
      bold: options.bold,
      boldComplexScript: options.bold,
      italics: options.italics,
      size: options.size ?? 22, // half-points: 11 pt
      sizeComplexScript: options.size ?? 24, // Arabic reads better slightly larger
      color: options.color,
      rightToLeft: rtl,
    });
  // In an RTL (bidirectional) paragraph, START is the right-hand side.
  const paragraph = (
    children: TextRun[],
    options: { alignment?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number; indent?: number } = {},
  ) =>
    new Paragraph({
      children,
      bidirectional: rtl,
      alignment: options.alignment,
      spacing: { before: options.before ?? 0, after: options.after ?? 120 },
      indent: options.indent ? { start: options.indent } : undefined,
    });

  const children = [
    paragraph([run(rtl ? 'وثيقة وهمية - عرض توضيحي' : 'DOCUMENT FICTIF - DÉMONSTRATION', { size: 16, italics: true, color: '78716C' })], {
      alignment: AlignmentType.END,
    }),
    ...doc.blocks.map((block) => {
      switch (block.kind) {
        case 'center':
          return paragraph([run(block.text, { size: 20 })], { alignment: AlignmentType.CENTER, after: 60 });
        case 'title':
          return paragraph([run(block.text, { bold: true, size: 30 })], { alignment: AlignmentType.CENTER, before: 240, after: 240 });
        case 'heading':
          return paragraph([run(block.text, { bold: true })], { before: 200, after: 80 });
        case 'p':
          return paragraph([run(block.text)], { alignment: AlignmentType.BOTH });
        case 'item':
          return paragraph([run(`-  ${block.text}`)], { indent: 360, after: 60 });
        case 'right':
          return paragraph([run(block.text)], { alignment: AlignmentType.END, before: 200 });
      }
    }),
    paragraph([run(rtl ? FOOTER_AR : FOOTER_FR, { size: 16, italics: true, color: '78716C' })], {
      alignment: AlignmentType.CENTER,
      before: 480,
    }),
  ];

  const document = new Document({
    creator: 'Mizan AI (démonstration)',
    title: doc.title,
    sections: [{ children }],
  });
  return Packer.toBuffer(document);
}

// ---------- README ----------

function readme(): string {
  const lines = [
    '# Demo documents (fictional)',
    '',
    'Generated by `backend/scripts/generate-demo-documents.ts` (run from `backend/`: `npx tsx scripts/generate-demo-documents.ts`). **Every name, number and case is fictional.** Edit the script, not the files.',
    '',
    'Text-based PDF/DOCX (no OCR needed). Arabic documents are DOCX because the PDF generator cannot shape Arabic letters.',
    '',
    '## Fictional cases (to create in the app or the Day 10 seed)',
    '',
    '| Case | Subject | Type / status | Client | Opposing party | Court |',
    '|---|---|---|---|---|---|',
    ...Object.entries(CASES).map(
      ([key, kase]) => `| ${key} | ${kase.label} | ${kase.type} / ${kase.status} | ${kase.client} | ${kase.opposing} | ${kase.court} |`,
    ),
    '',
    `Lawyer on every case: ${LAWYER_FR} (الأستاذة سلمى ديمو).`,
    '',
    '## Files',
    '',
    '| File | Case | Language | Document | Key dates (for the AI date extraction) |',
    '|---|---|---|---|---|',
    ...DOCUMENTS.map((doc) => `| \`${doc.file}\` | ${doc.caseKey} | ${doc.lang.toUpperCase()} | ${doc.title} | ${doc.keyDates} |`),
    '',
    'The two convocations carry the hearing dates for the "date → event" automation: **21 January 2027, 9:30** (case A, FR PDF) and **28 January 2027, 10:00** (case B, AR DOCX).',
    '',
  ];
  return lines.join('\n');
}

// ---------- main ----------

await mkdir(OUT_DIR, { recursive: true });
for (const doc of DOCUMENTS) {
  const buffer = doc.format === 'pdf' ? await renderPdf(doc) : await renderDocx(doc);
  await writeFile(join(OUT_DIR, doc.file), buffer);
}
await writeFile(join(OUT_DIR, 'README.md'), readme());

// Read every file back with the app's own extraction: Day 6 needs this text.
console.log(`Written to ${OUT_DIR}\n`);
for (const doc of DOCUMENTS) {
  const buffer = await readFile(join(OUT_DIR, doc.file));
  const text = await extractText(buffer, doc.format === 'pdf' ? 'PDF' : 'DOCX');
  const preview = text.slice(0, 80).replace(/\n/g, ' / ');
  console.log(`${doc.file.padEnd(36)} ${String(buffer.length).padStart(6)} B  ${String(text.length).padStart(5)} chars  ${preview}`);
}

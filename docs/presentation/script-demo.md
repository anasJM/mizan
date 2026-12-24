# Script de la démo

Diapositives : [mizan-presentation.pptx](mizan-presentation.pptx) (copie de secours : [PDF](mizan-presentation.pdf)). Le texte à dire pour chaque diapositive est dans les notes de PowerPoint.

**Durée totale : 9 minutes, dont 4 min 15 de démo** (de 1:30 à 5:45).

Les temps d'attente ci-dessous ont été mesurés le 23 décembre sur un ordinateur local. En ligne, ils peuvent être plus longs.

## Avant de commencer

**La veille**

- [ ] Répéter la démo une fois sur le site en ligne, puis tout remettre à zéro (voir « Remettre à zéro »)
- [ ] Copier la vidéo de secours et le PDF sur l'ordinateur, pas seulement en ligne

- [ ] Si le compte démo public est affiché sur la page de connexion : retirer les deux variables `NEXT_PUBLIC_DEMO_…` dans Vercel, redéployer, changer le mot de passe d'Imane, puis supprimer ce que les visiteurs ont ajouté

**Le matin même**

- [ ] Relancer `npm run seed:demo` sur la production (2 à 3 minutes) : les audiences et rendez-vous des dossiers de démo reviennent à aujourd'hui et demain. Sans cela, « Aujourd'hui » est vide sur le tableau de bord. Les 3 dossiers de ce script ne changent pas

**10 minutes avant**

- [ ] Ouvrir https://mizan-sable-five.vercel.app et se connecter. Le serveur gratuit s'endort : la première page peut prendre environ une minute
- [ ] **Fenêtre 1**, normale : se connecter avec le compte d'**Imane** (assistante)
- [ ] **Fenêtre 2**, navigation privée : se connecter avec le compte de **Maître Salma** (avocate). Deux fenêtres normales partageraient la même session
- [ ] Dossier « Bail commercial » : pas de document `convocation-audience`, pas d'audience le 21 janvier dans l'onglet « Agenda »
- [ ] Avoir `convocation-audience.pdf` sur le bureau
- [ ] Poser une question à l'assistant pour vérifier que l'IA répond, puis supprimer la conversation
- [ ] Copier la question en arabe dans un bloc-notes : `ما هي طلبات المدعي؟`
- [ ] Couper les notifications de l'ordinateur, zoom du navigateur à 110 ou 125 %

## La démo

### 1. Ajouter la convocation (1:30 – 2:05) · fenêtre d'Imane

| Clic | Phrase |
|---|---|
| Dossiers → « Bail commercial : loyers impayés et expulsion » | « Imane est assistante. Elle ne voit que les dossiers où elle est affectée. » |
| Onglet **Documents** → **Téléverser** → choisir `convocation-audience.pdf` → valider | « Le tribunal vient d'envoyer une convocation. Elle l'ajoute au dossier. » |
| Ouvrir le document `convocation-audience` | « L'IA le lit en arrière-plan. Imane pourrait continuer à travailler. » |

**Attente : 10 s environ.** La page se met à jour toute seule, ne pas recharger. Pendant ce temps : « Elle fait trois choses : elle classe le document, elle le résume et elle cherche les dates. »

### 2. Lire le résultat (2:05 – 2:45)

| Clic | Phrase |
|---|---|
| Montrer la catégorie et le résumé | « Le document est classé comme convocation, avec un résumé et les points clés. » |
| Montrer « Dates importantes » | « Et surtout, elle a trouvé l'audience : le 21 janvier à 9 h 30. » |
| Montrer « Généré par IA, à vérifier » | « Partout où l'IA écrit, c'est indiqué. » |

### 3. Créer l'audience (2:45 – 3:25)

| Clic | Phrase |
|---|---|
| **Créer l'audience** | « Le formulaire est déjà rempli, mais rien n'est enregistré : Imane vérifie d'abord. » |
| **Ajouter l'audience** | « Une erreur de date, dans un cabinet, c'est grave. C'est donc une personne qui valide. » |
| Cliquer sur **Déjà au calendrier** | « L'audience est dans l'agenda de l'équipe, et chacun sera prévenu avant. » |

### 4. Poser une question (3:25 – 4:25) · fenêtre de Maître Salma

| Clic | Phrase |
|---|---|
| **Assistant IA** | « Maintenant, je suis l'avocate du dossier. Je n'ai rien ouvert. » |
| Écrire : `Quand a lieu l'audience contre le Café Les Arcades et quel est le montant réclamé ?` | « Je pose ma question comme à un collègue. » |
| **Attente : 4 à 5 s**, puis lire la réponse | « Le 21 janvier à 9 h 30 ; 90 000 dirhams de loyers et 10 000 de dommages-intérêts. » |
| Sous la réponse, cliquer sur une source « Requête introductive d'instance » : le document s'ouvre, le passage est surligné | « Chaque source ouvre le document au bon passage. L'avocat peut contrôler. » |
| Revenir avec la flèche **Précédent** du navigateur | |

### 5. La même chose en arabe (4:25 – 5:05)

| Clic | Phrase |
|---|---|
| **Nouvelle conversation** → dans « Tous mes dossiers », choisir **Licenciement abusif** | « Je choisis un seul dossier, dont les pièces sont en arabe. » |
| Coller `ما هي طلبات المدعي؟` | « Je demande : quelles sont les demandes du demandeur ? » |
| **Attente : 5 s environ** | « Il répond en arabe, avec les trois montants : 6 500, 25 350 et 58 500 dirhams. » |

**Ne pas oublier de choisir le dossier.** La question ne nomme personne : sur tous les dossiers, l'assistant peut répondre qu'il ne trouve pas.

### 6. Analyser le dossier (5:05 – 5:45)

| Clic | Phrase |
|---|---|
| Dossiers → « Bail commercial » → onglet **Analyse IA** → **Analyser le dossier** | « Dernière chose : l'IA relit tout le dossier. » |
| **Attente : 10 s environ** | « Elle s'appuie sur les résumés, les échéances et le statut. » |
| Montrer une étape, puis une pièce manquante | « Elle propose des étapes, des pièces manquantes et des risques, avec les documents concernés. Ce sont des pistes, pas un avis juridique. » |

Le texte change à chaque fois : lire ce qui est à l'écran, ne pas annoncer un résultat précis.

Retour aux diapositives : « Voyons comment c'est construit. »

## Si quelque chose ne marche pas

| Problème | Que faire |
|---|---|
| L'analyse dure plus de 30 s | Dire « le service gratuit est chargé » et ouvrir « Lettre au client », déjà analysée : elle annonce la même audience |
| La réponse oublie un montant | C'est sans doute le modèle de secours. Le dire et reposer la question : « C'est pour cela que les sources sont affichées. » |
| L'assistant affiche une erreur | Réessayer une fois, puis passer à l'étape suivante |
| L'IA ne répond plus du tout | Montrer l'annexe (dernière diapositive), puis la vidéo de secours |
| Plus de connexion | Vidéo de secours et PDF, déjà sur l'ordinateur |
| Retard à 5:00 | Sauter l'étape 6 |

Ne pas chercher la panne devant le jury : 30 secondes au maximum, puis le plan B.

## Remettre à zéro

À faire après chaque répétition, avec le compte de **Maître Salma** (une assistante ne peut pas supprimer de document) :

1. **Calendrier**, 21 janvier 2027 → ouvrir l'audience → **Supprimer**
2. **Documents** → `convocation-audience` → **Supprimer**
3. **Assistant IA** → supprimer les conversations de la répétition

Avec le compte d'Imane, marquer les notifications comme lues.

## Questions possibles du jury

Réponses courtes, à redire avec ses propres mots.

**L'IA peut-elle inventer une réponse ?**
Oui, c'est possible. Je réduis le risque : elle répond seulement avec les passages trouvés, le code retire les citations qui n'existent pas, et les sources s'ouvrent en un clic. Sur mes données de démo, 24 réponses justes sur 24 (12 questions posées deux fois). C'est un petit test, pas une garantie.

**Qu'est-ce que le RAG ?**
Chercher d'abord, répondre ensuite. Les documents sont découpés en passages, et chaque passage est transformé en une liste de nombres qui représente son sens. La question aussi. On prend les passages les plus proches et on les donne au modèle avec la question. C'est ce qui permet de trouver un texte en arabe avec une question en français.

**Pourquoi MongoDB et pas une base de vecteurs séparée ?**
Une seule base à gérer, et le filtre d'accès s'applique dans la recherche elle-même. Avec des millions de documents, je comparerais avec une base spécialisée.

**Les données des clients sont-elles protégées ?**
Dans l'application, oui : accès par dossier, fichiers privés, session inaccessible aux scripts. Mais le texte des documents part chez NVIDIA et Jina, sur des offres gratuites. Je n'utiliserais donc pas cette version avec de vrais clients : il faudrait un modèle hébergé par le cabinet ou sous contrat, et vérifier la conformité avec la loi marocaine sur les données personnelles.

**Et si un document contient un ordre caché pour l'IA ?**
Le texte est présenté au modèle comme des données, pas comme des consignes. Cela réduit le risque sans le supprimer. Le plus important : l'IA ne peut rien déclencher. Au pire, elle écrit un mauvais résumé ou une mauvaise catégorie. Elle ne crée pas d'audience, ne supprime rien, et dans le chat elle ne lit que ce que l'utilisateur peut déjà voir.

**Que se passe-t-il si le serveur redémarre pendant une analyse ?**
L'état est dans la base, pas en mémoire. Le document est repris, et marqué en échec après trois essais. La limite : un seul document à la fois. Pour beaucoup de cabinets, j'utiliserais une vraie file d'attente.

**Y a-t-il des tests ?**
124 tests unitaires, sur les calculs où une erreur ne se voit pas : les dates, les citations, les rappels. Le reste a été vérifié avec des scripts et dans le navigateur. Des tests complets automatiques sont dans la suite prévue.

**Avez-vous utilisé une IA pour développer ?**
Oui, Claude Code, pour planifier et pour coder. J'ai validé chaque plan avant le code, testé chaque étape, et noté les décisions avec leurs raisons dans `docs/04-status.md`.

**Quelle a été la plus grande difficulté ?**
L'assistant oubliait 90 000 dirhams dans une réponse. La liste des demandes était coupée entre deux passages, et il n'en lisait qu'un. Lire plus de passages ne suffisait pas. Lire aussi les passages voisins a réglé le problème.

**Que feriez-vous avec deux semaines de plus ?**
La reconnaissance de texte pour les scans et les PDF en arabe, puis un modèle d'IA privé. Sans ces deux points, un vrai cabinet ne peut pas l'utiliser tous les jours.

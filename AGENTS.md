# Notes projet — Easy Medical

## Vérification type-check / build

```powershell
# TypeScript ciblé
node --max-old-space-size=4096 ./node_modules/typescript/bin/tsc --project tsconfig.check.json --noEmit

# Build complet
$env:NODE_OPTIONS="--max-old-space-size=8192"
node ./node_modules/next/dist/bin/next build
```

## Stock pharmacie

- Tout mouvement de stock passe par `lib/stockService.ts` côté serveur (`enregistrerEntree`, `annulerEntree`, `enregistrerSortie`, `modifierSortie`, `supprimerSortie`, `ajusterStock`). Ne jamais lire puis réécrire `QteEnStock` depuis le client.
- Le stock est en **unités** ; les saisies en boîte (`ModeVente: "BOITE"`) sont converties via `QteParConditionnement`.
- Une sortie supérieure au stock est refusée (HTTP 409, `code: "STOCK_INSUFFISANT"`). Une entrée crée la ligne de stock si elle n'existe pas.
- Une seule ligne de stock par médicament (index unique sur `Stock.IDMEDICAMENT`) ; recherche par `IDMEDICAMENT`, la référence ne sert que de repli pour les anciennes données.
- Permissions : ventes = `ROLES_VENTE` (admin, pharmacien, caisse) ; entrées/sorties manuelles, achats, inventaire = `ROLES_MOUVEMENT_PHARMACIE` (admin, pharmacien). `parametrage_pharmacie` reste requis pour produits, seuils et suppression de stock.
- Recherche de médicaments : `GET /api/medicaments?q=&limit=&skip=` ou `?ids=` (total dans l'en-tête `X-Total-Count`), composant `components/MedicamentSearchSelect.tsx`. Recherche sans accents : `lib/searchText.ts`.

## Licence / modules

- Les modules activables par licence sont définis dans `lib/licenceModules.ts`.
- La logique métier (alertes, signature, activation) est dans `lib/licence.ts` et `lib/licenceService.ts`.
- L'accès aux modules se vérifie côté API via `lib/moduleAccess.ts` et côté front via `components/licence/LicenceModuleGuard.tsx`.
- L'état de la licence d'un tenant est exposé par `GET /api/licence/status`.
- La gestion admin se trouve dans `/dashboard/parametres/licences`.
- La page "Ma licence" du tenant est `/dashboard/licence`.

## Initialisation des plans de licence

Après déploiement, un super-admin doit appeler :

```http
POST /api/licence/init-plans
```

Cela crée les plans par défaut (`trial`, `annual`, `custom`).

## Variables d'environnement

Copier `.env.example` vers `.env.local` et renseigner au minimum :

- `MONGODB_URI`
- `JWT_SECRET`
- `LICENCE_SECRET`

L'intégration Wave (optionnelle) nécessite :

- `WAVE_API_KEY`
- `WAVE_WEBHOOK_SECRET`
- `WAVE_API_URL`
- `WAVE_CALLBACK_URL`
- `NEXT_PUBLIC_BASE_URL`

En l'absence de clés Wave, les commandes sont créées en mode manuel et doivent être validées par un super-admin.

## Intégration Wave

Le fichier `lib/wave.ts` expose 3 fonctions :

- `createWaveCheckout(input)` : crée un paiement Wave et retourne l'URL de paiement.
- `verifyWaveTransaction(id)` : vérifie le statut d'une transaction auprès de Wave.
- `verifyWaveWebhookSignature(payload, signature)` : valide l'authenticité d'un webhook Wave.

### Flow Wave

```
Client crée une commande (POST /api/licence/orders)
        ↓
Serveur appelle createWaveCheckout()
        ↓
Redirection du client vers l'URL Wave
        ↓
Client paie sur son téléphone
        ↓
Wave redirige vers /api/licence/payment-callback?orderId=...&transactionId=...
        ↓
Webhook Wave → POST /api/webhooks/wave
        ↓
Commande passe à paid_awaiting_validation
        ↓
Super-admin valide la commande (POST /api/licence/orders/[id]/validate)
        ↓
Licence activée / renouvelée
```

### Adapter lib/wave.ts à la vraie API

Quand tu reçois la documentation officielle de Wave, mets à jour dans `lib/wave.ts` :

1. `WAVE_API_URL` : URL de l'API (sandbox puis production).
2. Endpoint de création : remplace `/checkout` par le vrai endpoint.
3. Body de la requête : adapte les champs (`client_reference`, `payment_reason`, `success_url`, etc.).
4. Réponse : remplace `data.id`, `data.checkout_id`, `data.wave_url` par les vrais champs.
5. Endpoint de vérification : remplace `/transactions/${transactionId}` par le vrai endpoint.
6. Signature webhook : implémente l'algorithme exact (HMAC-SHA256 ou autre).

### Variables Wave

```env
WAVE_API_KEY=ta_cle_api_wave
WAVE_WEBHOOK_SECRET=secret_pour_verifier_les_webhooks
WAVE_API_URL=https://api.wave.com/v1
WAVE_CALLBACK_URL=https://ton-domaine.com/api/licence/payment-callback
NEXT_PUBLIC_BASE_URL=https://ton-domaine.com
```

## Simulateur Wave (mode test sans clé API)

Si `WAVE_API_KEY` n'est pas défini, le système bascule automatiquement sur un simulateur local.

### Flow du simulateur

```
Client crée une commande avec paymentMethod="wave"
        ↓
createWaveCheckout retourne une URL locale /licence/wave-simulator?orderId=...
        ↓
Le client voit une page de simulation "Payer par Wave"
        ↓
Il clique sur "Simuler un paiement réussi"
        ↓
POST /api/licence/simulate-wave-payment met la commande à paid_awaiting_validation
        ↓
Redirection vers /api/licence/payment-callback?orderId=...&transactionId=...
        ↓
Le super-admin peut valider la commande
```

### Utilisation

1. Crée une commande depuis `/dashboard/licence`.
2. Choisis le mode de paiement "Wave".
3. Tu es redirigé vers le simulateur.
4. Clique sur "Payer" pour simuler un succès, ou "Échouer" pour un échec.
5. Retourne dans **Gestion licences → Commandes à valider** et valide la commande.

Le simulateur ne nécessite aucune clé Wave et permet de tester le flux complet.

## Intrants laboratoire (module autonome)

- Modèles : `models/intrants/` (`Intrant`, `LotIntrant`, `MouvementIntrant`, `RegleComparaisonIntrant`). Toute la logique stock passe par `lib/intrantsService.ts` (`appliquerMouvement`, `annulerMouvement`, `preleverSurLots` FEFO).
- API : `app/api/intrants/` — catalogue, `mouvements` (entree/utilisation/perte/ajustement), `lots`, `stock` (alertes), `statistiques`, `comparaison`, `regles`.
- Sorties = **quantités effectivement utilisées** ; les pertes sont un type distinct. Aucun examen/résultat ne déclenche de mouvement.
- Comparaison labo (`GET /api/intrants/comparaison`) : lecture seule ; l'activité = `LignePrestation` `lettreCle: "B"`, ciblée par les règles (`prestation`, `idActe` ou `familleActe`).
- Rôles : lecture `ROLES_INTRANTS_LECTURE` (+ comptable/facturation), mouvements `ROLES_INTRANTS_MOUVEMENT` (admin, biologiste, technicienlabo), paramétrage `ROLES_INTRANTS_PARAMETRAGE` (admin, biologiste).
- **Activation à 2 niveaux** : `Entreprise.gestionIntrants` (booléen, réservé au super-admin dans Ajouter/Modifier Entreprise, désactivé par défaut — personne n'a accès tant qu'il est off, admin inclus) puis `Entreprise.intrantsServices` (services autorisés `"laboratoire"`/`"biologiste"`, choisi par l'admin du tenant via l'onglet Paramètres de `GestionIntrant` → `PUT /api/intrants/parametres`). Toutes les routes passent par `withIntrants` (`lib/intrantsService.ts`) = `withTenant` + `checkAccesIntrants` : `ROLES_INTRANTS_LECTURE` exige le niveau lecture, `ROLES_INTRANTS_MOUVEMENT`/`PARAMETRAGE` le niveau gestion. Hors admin, il faut `gestionIntrants` + service de l'utilisateur dans `intrantsServices` + action `intrants_lecture` ou `intrants_gestion` (défaut lecture+gestion pour biologiste/technicienlabo, ajustable par utilisateur via les permissions). `GET /api/intrants/statut` expose l'état au front (`hooks/useIntrantsAcces`, `IntrantModuleGuard`, sidebars, onglets lecture/gestion).
- UI : `components/intrants/` partagés ; pages `/pages/servicelaboratoire/intrants` et `/pages/servicebiologiste/intrants`.
- Pas de transaction Mongo : décrément atomique sur `Intrant.qteEnStock` + rattrapage manuel (même convention que `stockService`).

## Réception des automates / Easy Connect

- Les réceptions push/pull NFS utilisent `lib/nfsImportService.ts`. Hormones, VS, biochimie et `labo` utilisent `lib/automateImportService.ts` ; leurs routes pull passent par `lib/automatePull.ts`. Le push `/api/automates/connect` délègue au même service que le pull pour chaque famille.
- Canal générique `labo` : zone tampon `AutreExamenTraitement` (même rôle que les autres `*Traitement` — purge et réimport possibles via l'historique automates). Contrat ligne : `{id, echantillon, param, resultat, unite?, plage?, dateAnalyse?, statut?}` ; `echantillon` = CodePrestation/prestation/idHospitalisation. La saisie automatique (`/api/laboratoire/automate/resultats`, section 4b) pré-remplit le paramètre `ActeParamLabo` correspondant (`Param_designation`/`ParamAbrege`, accents/casse ignorés) ou l'ajoute si inconnu. URL pull : `LienAutomate.LienLabo` → `/{pc-connect}/labo/data.json`.
- Identité de réception : famille + entreprise + identifiant du résultat Easy Connect + code paramètre normalisé (identifiant numérique pour la NFS, chaîne pour les autres automates). L’ObjectId déterministe protège les nouveaux imports concurrents via l’index `_id` existant ; les retransmissions ne modifient ni les valeurs ni `DejaUtilise`.
- Biochimie : accepte `idBiochimie` ou `id`, refuse deux identifiants contradictoires ; le repli sur le code brut en l’absence de correspondance est conservé.
- **Aucune ligne ne bloque le lot** : chaque ligne invalide est ignorée individuellement avec sa raison dans `ignores` — `"(ligne invalide)"`, `"(code vide)"`, `"(id invalide: X)"`, `"(résultat invalide: X)"`, `"(date invalide: X)"`, `"(identifiants contradictoires: X)"`, `"(données invalides: X)"`, ou le code inconnu brut (NFS hors `ParametreNfs`, VS hors `VS(18°)`/`KATZ`/`2HESR`). Biochimie `chim` inconnu → code brut accepté ; hormones tout code accepté. Seul un payload non-tableau (502) ou un problème d’auth/tenant/payload HTTP (400/401/403) rejette encore. NFS : l’ordre d’insertion suit la table `ParametreNfs`. Les insertions sont parallélisées par paquets de 100 ; les anciens résultats sont repérés en une requête (`id` + paramètre).
- Historique et consultation des résultats laboratoire appliquent `getTenantFilter` sur les quatre collections. `BiochimieTraitement` porte désormais `entrepriseId` ; redémarrer le serveur après changement de schéma pour ne pas conserver les modèles Mongoose en cache.
- Les identifiants Easy Connect doivent rester stables et ne pas être recyclés pour d’autres analyses. La suppression des résultats via « Vider l’historique » supprime aussi leur mémoire anti-réimport ; les anciennes lignes sans entreprise sur une base partagée ne sont pas réattribuées automatiquement.
- Tests : `node scripts/test-nfs.cjs`. Nécessite `mongod` dans le PATH (ou `NFS_TEST_MONGOD`). Le script démarre son propre MongoDB sur un port libre, dans un répertoire temporaire, ainsi qu’un serveur HTTP Easy Connect simulé. Il utilise les vrais modèles et opérations MongoDB ; authentification, résolution des connexions tenant et registre des entreprises sont simulés. Aucun secret applicatif chargé ; les données de test sont conservées.

- Numéro automate : `ExamenHospitalisation.numeroAutomate`, chaîne numérique unique par entreprise, attribuée lors de `PUT /api/ReceptionExamenLabo/receptionner`, avant le passage au statut à saisir, par `lib/numeroAutomate.ts` ; `ListeAsaisir` reste en lecture seule (compteur atomique `LABO_AUTOMATE`, départ `100001`, stable sous concurrence). Ne jamais réinitialiser ce compteur ni recycler les numéros. L’étiquette encode le numéro seul et affiche `CodePrestation-numeroAutomate`. La saisie automatique résout le dossier depuis son `_id` côté serveur puis recherche CodePrestation, numeroAutomate, leur forme composée ou l’ancien `_id` dans les tampons (biochimie : CodePrestation ou id_patient) ; le libellé de l’examen n’est plus un identifiant de dossier. Redémarrer le serveur après mise à jour du schéma. Tests de numérotation concurrente et de recherche des cinq familles inclus dans `node scripts/test-nfs.cjs`.

- Test UI isolé : `node scripts/test-automates-ui.cjs` compile le vrai composant et démarre un serveur local sur un port libre. Utiliser ensuite le navigateur de test avec `--script scripts/test-automates-ui.cjs` sur l’URL affichée ; les API sont simulées dans le navigateur, sans connexion aux données applicatives.


## Suivi d'activité en temps réel (opt-in entreprise)

- Activation à 2 niveaux, même convention que les intrants : `Entreprise.suiviTempsReel` (booléen, réservé au super-admin dans Ajouter/Modifier Entreprise, défaut off) puis `Entreprise.suiviServices` (services acceptés par l'admin du tenant via `PUT /api/suivi/parametres`). Chaque modification de `suiviServices` est tracée dans `Entreprise.suiviConsentement` (`par`/`le`) — le choix des services constitue le consentement de l'entreprise.
- Services suivis possibles (`SERVICES_SUIVI` dans `lib/suiviService.ts`) : `accueil`, `caisse`, `laboratoire`, `pharmacie`, `medecin`.
- Accès : `withSuivi` (`lib/suiviService.ts`) = `withTenant` + `checkAccesSuivi`. Admin = tous les services suivis ; autres utilisateurs = intersection de leurs services (permissions) avec `suiviServices`. Vide → 403 `SUIVI_ACCES_REFUSE` (`motif`: `desactive`/`non_configure`/`service`).
- API : `GET /api/suivi/statut` (état + catalogue services), `GET|PUT /api/suivi/parametres`, `GET /api/suivi/tableau-bord` (KPIs du jour par service visible : encaissements par mode + série 7j caisse, RDV accueil, file laboratoire par `StatutLaboratoire`, consultations médecin, sorties pharmacie). Montants = encaissements non annulés (`StatutAnnulation != "validee"`).
- UI : `app/pages/suivi-temps-reel/page.tsx` — rafraîchissement automatique 30 s uniquement si le suivi est autorisé ; l'admin y consent les services.

## Cabinet dentaire (module licence `dentaire`)

- Module de licence `dentaire` (`lib/licenceModules.ts`, servicePath `/pages/servicedentaire`). Vérifié côté API par `accesDentaireRefuse` (`lib/dentaire.ts`) = chargement `Entreprise` + `hasModuleAccess`, et côté front par `LicenceModuleGuard`. Sans `entrepriseId` (adminsuper hors impersonation), l'accès est libre.
- Rôles : lecture `ROLES_DENTAIRE_LECTURE` (admin, medecin, accueil), gestion `ROLES_DENTAIRE_GESTION` (admin, medecin). `medecin` garde `["medecin"]` dans `ROLE_SERVICES` — ajouter `dentaire` casserait le repli `matchesAllowedRoles` (les services requis doivent être couverts entièrement, et `dentaire` n'est accordable que si le tenant a la licence). Pour qu'un utilisateur voie le lien « Cabinet dentaire » dans « Mes autres services », l'admin lui accorde le service `dentaire` via les permissions personnalisées. La spécialité « Chirurgie Dentaire » existe dans Ajouter/Modifier Médecin.
- Modèles `models/dentaire/` : `Odontogramme` (un par patient, index unique `{IdPatient, entrepriseId}`, dents en numérotation FDI, états `saine|cariee|absente|traitee|couronne|implant|a_extraire` — les dents saines ne sont pas stockées) et `PlanTraitementDentaire` (devis : lignes `{dent?, idActe?, designation, qte, prix, statut}`, statuts ligne `propose|accepte|realise|annule`, statuts plan `en_cours|accepte|termine|annule`).
- API `app/api/dentaire/` : `GET|PUT /api/dentaire/odontogramme?patientId=` (upsert), `GET|POST /api/dentaire/plans` (GET sans `patientId` = historique de tous les devis du tenant, 200 plus récents), `PUT|DELETE /api/dentaire/plans/[id]`, `POST /api/dentaire/plans/[id]/facturer` — deux modes : `{codePrestation}` (rattache à une consultation existante du même patient, créée à l'accueil) ou `{selectedActe, selectedMedecin|medecinExterne, montantClinique}` (nouvelle consultation non assurée « En cours de Paiement »). Les lignes `accepte` deviennent des `LignePrestation` (`lettreCle "D"`, `idTypeActe` DENTISTERIE, `statutPrescriptionMedecin: 2`) sous un `ExamenHospitalisation` `{CodePrestation, Designationtypeacte: "DENTISTERIE"}` (`Payeoupas: false`, `Partassure` = total) → visibles à la caisse dans `prestationAttentePaiement`, comme les examens de l'accueil. Une ligne sans `idActe` crée l'`ActeClinique` à la volée. Marque `plan.consultationId`/`examenId`/`CodePrestation` et `ligne.consultationId`/`idLignePrestation` ; 409 si déjà facturé. Le plan dénormalise `PatientNom`/`PatientPrenoms` pour l'historique.
- UI : `app/pages/servicedentaire/tdentaire` (recherche patient, grille FDI 32 dents, plans de traitement, onglet « Historique des devis », impression A4 devis + odontogramme via `utils/printRecu` : `useEntreprise` + `generatePrintHeader/Footer` + `createPrintWindowA4`). Les actes dentaires sont seedés par `seedActesDentaires` (`lib/seedDefaultData.ts`, appelé à la fin de `seedDefaultDataForConnection` → propagé aux nouveaux tenants dédiés via la copie `ActeClinique`) : upsert par `designationacte`, `lettreCle: "D"`, `coefficient: 1`, `prixClinique: 0` (tarif en masse via `ModifieParLettreCle`), `IDTYPE_ACTE` = TypeActe `DENTISTERIE` (créé si absent). Tenants existants : `POST /api/dentaire/seed-actes` ou bouton « Insérer les actes types » dans la page. Documents du dossier dentaire (dropdown « Documents » dans la carte odontogramme) : ordonnance et consentement éclairé (`components/dentaire/`, impression A4, non persistés), compte rendu opératoire, arrêt de travail, certificat de décès et avis d'hospitalisation (modaux du service médecin réutilisés tels quels). La facturation des soins reste le flux `Consultation`/`actesSupplementaires` classique — aucun changement caisse/facturation.

## Code dossier patient (unicité)

- Le `Code_dossier` est unique **par tenant** via l'index composé `{ Code_dossier: 1, entrepriseId: 1 }` (plus d'index global `Code_dossier_1`). Sur les bases existantes, supprimer l'ancien index et laisser Mongoose créer le nouveau :
  `db.patients.dropIndex("Code_dossier_1")` puis `db.patients.createIndex({ Code_dossier: 1, entrepriseId: 1 }, { unique: true })` (à faire sur chaque base tenant dédiée aussi).
- Génération auto : `lib/codeDossier.ts` s'appuie sur la collection `Compteurs` (`tenantId` + `scope: "PATIENT"`, `$inc` atomique). Le seed = max(nombre de patients existants, plus grand numéro déjà utilisé). Format : `P` + initiale du Nom + initiale du Prénom (accents retirés, `X` si absent) + numéro sur 3 chiffres minimum → ex. `PKV001` (Kouassi Venance). L'unicité vient du numéro, pas des initiales.
- `POST /api/patients` : code saisi = manuel (409 si doublon) ; code vide = génération auto avec retry sur erreur Mongo 11000.
- Anti-doublon métier : `lib/doublonPatient.ts` détecte un patient existant avec **même Nom + Prénom + Contact (chiffres) + Date de naissance** (normalisés : accents/casse pour les noms, chiffres seuls pour le contact). Si trouvé → 409 `{code: "DOUBLON_PATIENT", doublons}` ; le client affiche un avertissement fort et renvoie avec `confirmerDoublon: true` pour forcer la création. Homonymes non bloqués (le contact/date font la différence).
- Fusion de doublons : `POST /api/patients/fusionner` (admin uniquement) — body `{sourceId, cibleId}`. `lib/fusionPatient.ts` repointe toutes les prestations du patient source vers la cible via une table de règles (champs `ObjectId` → `_id` cible ; champs string → `Code_dossier` ou id selon ce qui était stocké), puis supprime le patient source. UI : bouton « fusionner » (icône groupe) sur la liste patients, visible admin/adminsuper, modal `components/FusionPatientModal.tsx` avec choix du dossier à conserver. Pas de transaction Mongo : les `updateMany` sont atomiques par collection, les erreurs par collection sont collectées dans `erreurs` de la réponse.
- Les formulaires `AjouterPatient` (accueil, biologiste, laboratoire) envoient `Code_dossier` vide par défaut ; la saisie manuelle reste possible.

## Admissions hospitalières : vérification serveur

- `POST /api/hospitalisations` utilise une transaction MongoDB : Atlas ou replica set requis, sans repli non transactionnel. Les admissions des tenants sur la connexion partagée sont refusées, car chambres/lits ne portent pas de champ tenant.
- Le code `HOSP-<ObjectId du séjour>` est autonome ; la consultation d’origine reste liée par `consultationId`.
- `Patient.admissionVersion` sert à sérialiser les admissions concurrentes du même patient. Toutes les écritures essentielles utilisent la même session.
- Tests : démarrer un MongoDB local dédié avec `mongod --dbpath <répertoire de test vide> --port 27129 --bind_ip 127.0.0.1 --replSet admissionTest`, puis `node scripts/test-admission.cjs`.
- Le script initialise le replica set local si nécessaire et utilise uniquement des bases aléatoires `admission_test_*`, sans charger les secrets ni toucher aux données applicatives. Il ne supprime pas ces bases. Il teste les vrais modèles et transactions ; seul le contexte d’authentification est simulé.

# Notes projet — Easy Medical

## Vérification type-check / build

```powershell
# TypeScript ciblé
node --max-old-space-size=4096 ./node_modules/typescript/bin/tsc --project tsconfig.check.json --noEmit

# Build complet
$env:NODE_OPTIONS="--max-old-space-size=8192"
node ./node_modules/next/dist/bin/next build
```

## Gestion administrative

- Modules `personnel`, `parc_informatique`, `consommables` : `/pages/gestion/[module]`, API `/api/gestion/[module]`, modèles `GestionDossier` et `GestionParametres` enregistrés dans `models/index.ts`.
- Les trois nouveaux modules exigent une inclusion explicite dans `Entreprise.modules`, même pour l’admin et même si la liste est vide (pas de repli ancien « tout autorisé »). Menu et navigation sont masqués pendant le chargement ou si la licence est bloquée ; la page ne monte pas le contenu métier sans inclusion, et l’API refuse avec 403.
- Chaque appel exige entreprise effective, licence, service et action `${module}_lecture` ou `${module}_gestion`. Les paramètres CI sont initialisés sans écrasement par `$setOnInsert` ; site/catégories sont personnalisables.
- Le stock consommables est en unités entières. Seules l’action serveur `mouvement` et les transitions serveur réception/distribution/inventaire le modifient : stock, état du parcours et journal dans une même opération atomique, version optimiste et clé anti-doublon stable lors des réessais. Les conditionnements convertissent les quantités en unités de base entières. Ne jamais autoriser `stock` dans une modification de fiche, ni changer l’unité de base après le premier mouvement/parcours.
- Les historiques et mouvements sont embarqués dans les dossiers dans ce premier lot ; prévoir leur externalisation avant de gros volumes (limite MongoDB de taille par document).
- Parcours avancés : `lib/gestionParcours.ts` (définitions partagées) et `lib/gestionProcessusService.ts` (transitions serveur). Congés/crédits, absences/heures, avenants immédiats/planifiés, checklist de départ, incidents, remise/restitution, achats/réceptions partiels, demandes/distributions, conversions et inventaires. Chaque transition exige la version du dossier et une clé stable ; effets métier et audit sont écrits atomiquement dans le même document. La paie reste dans des collections séparées des dossiers RH.
- Paie : `GestionBaremePaie` daté et immuable après approbation, `GestionPaie` unique par salarié/mois/révision. Les propositions CI ne sont pas approuvées automatiquement : AT/MP, CMU et autres charges doivent être renseignés et vérifiés. Prorata calendaire des entrées/sorties et absences non justifiées validées, avec dérogation manuelle motivée. Rubriques de primes, heures, avances et prêts saisies explicitement ; pas de gestion automatique des échéanciers de prêts. Le PDF est figé en base à la validation (`pdfValide`, exclu des JSON) ; le journal de paiements PDF est distinct. Paiements manuels, partiels et dédoublonnés, sans transfert d’argent. Les administrateurs conservent l’accès global prévu par les permissions existantes.
- Documents : `GestionDocumentPrive`, API `/api/gestion/[module]/documents`. Stockage dans la base tenant, PDF/PNG/JPEG limités à 2 Mo, contrôle des signatures de fichier, téléchargement privé uniquement, archivage/restauration sans suppression. Le personnel exige `personnel_documents`, les pièces classées paie exigent aussi `paie_lecture` ; aucun contenu binaire n’est exposé dans les listes.
- Notifications : `GestionNotification` et `GestionReglages`, service `lib/gestionRappelsService.ts`. Lecture par utilisateur, résolution automatique, dédoublonnage par échéance, reprise des échéances dépassées et baux anti-concurrence. Les avenants planifiés sont appliqués par ce traitement. Les emails sont désactivés par défaut, envoyés uniquement aux destinataires explicitement autorisés, avec temporisation et cinq essais maximum. SMTP a une sémantique de livraison au moins une fois : un accusé SMTP perdu peut entraîner un doublon malgré le Message-ID stable.
- Exploitation des rappels : définir `GESTION_CRON_SECRET` (au moins 32 caractères) côté Next et worker, `GESTION_BASE_URL` (HTTPS sauf localhost), puis lancer `node scripts/gestion-rappels.cjs --watch` sous supervision, ou exécuter `node scripts/gestion-rappels.cjs` par tâche planifiée régulière depuis la racine du projet. Le worker appelle `POST /api/gestion/rappels/cron` avec Bearer, pagine les entreprises et reprend au cycle suivant en cas d’échec. SMTP : `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` ou `SMTP_USER`, puis `SMTP_USER`/`SMTP_PASS` si authentification nécessaire. Ne jamais inscrire les valeurs de secrets dans les sources. Aucun worker de production n’est installé automatiquement par les tests.
- Les signatures des PV sont déclaratives (nom/référence de document signé), pas des signatures électroniques certifiées. La checklist de sortie ne désactive pas automatiquement les comptes applicatifs. Les commandes consommables sont suivies par ligne d’article, regroupables par référence de commande. Les processus embarqués sont bornés à 1000 par dossier et 10000 clés d’opérations ; prévoir l’archivage technique/externalisation pour des volumes supérieurs.
- Tests API isolés : `node scripts/test-gestion.cjs` (MongoDB temporaire, `mongod` ou `NFS_TEST_MONGOD`, aucune donnée applicative chargée ; authentification/licence simulées). Tests UI : `node scripts/test-gestion-ui.cjs`, puis navigateur de test avec `--script scripts/test-gestion-ui.cjs` sur l’URL affichée (vrais composants, API simulées).
- `tsconfig.check.json` ne couvre pas les nouveaux composants TSX : compléter avec `node --max-old-space-size=8192 ./node_modules/typescript/bin/tsc --noEmit --incremental false`.

## Dropdowns de recherche (actes / médicaments / génériques)

- Tous les dropdowns de suggestion utilisent `components/FloatingDropdown.tsx` : portail `createPortal` sur `document.body`, repositionnement sur scroll (capture) + resize, flip au-dessus du champ si moins de `maxHeight` dessous. Props : `anchorRef`, `open`, `innerRef`, `maxHeight`, `minWidth`, `zIndex`, `children`.
- Ne plus écrire de dropdown en `position:fixed` calculé une fois à l'ouverture : un `transform` sur un ancêtre (`.hover-lift`, `.hover-shadow`) le rend relatif à cet ancêtre (détachement + « danse » au survol) et il ne suit pas le scroll.
- Migrés : `SearchableSelect`, `MedicamentSearchSelect`, `intrants/ComboRecherche`, les 6 tables d'actes (`ActesTable`, `ActesTableBilan`, `ActesTableUpdate`, `ActesTableCaisse`, `ActesTableCaisseManuelle`, `ActesTableMedecin`), les 3 tables médicaments (`TableMedicaments`, `TableMedicamentsPharmAccueil`, `TableMedicamentsPharmAccueilMedecin`), `parametres/familleacte/TablePrestation`, `SocietePartenaire/TableActeSociete`.

## Stock pharmacie

- Tout mouvement de stock passe par `lib/stockService.ts` côté serveur (`enregistrerEntree`, `annulerEntree`, `enregistrerSortie`, `modifierSortie`, `supprimerSortie`, `ajusterStock`). Ne jamais lire puis réécrire `QteEnStock` depuis le client.
- Le stock est en **unités** ; les saisies en boîte (`ModeVente: "BOITE"`) sont converties via `QteParConditionnement`.
- Une sortie supérieure au stock est refusée (HTTP 409, `code: "STOCK_INSUFFISANT"`). Une entrée crée la ligne de stock si elle n'existe pas.
- Une seule ligne de stock par médicament (index unique sur `Stock.IDMEDICAMENT`) ; recherche par `IDMEDICAMENT`, la référence ne sert que de repli pour les anciennes données.
- Permissions : ventes = `ROLES_VENTE` (admin, pharmacien, caisse) ; entrées/sorties manuelles, achats, inventaire = `ROLES_MOUVEMENT_PHARMACIE` (admin, pharmacien). `parametrage_pharmacie` reste requis pour produits, seuils et suppression de stock.
- Recherche de médicaments : `GET /api/medicaments?q=&limit=&skip=` ou `?ids=` (total dans l'en-tête `X-Total-Count`), composant `components/MedicamentSearchSelect.tsx`. Recherche sans accents : `lib/searchText.ts`.
- Mode de gestion par tenant : `Entreprise.pharmacieMode` = `"stock"` (défaut, historique) ou `"simple"` — choisi par l'admin du tenant dans `/dashboard/parametres/pharmacie` via `GET/PUT /api/pharmacie/parametres`. En mode `"simple"`, la caisse (`PharmacieCaisseModal`/`TableMedicaments`) fait une recherche serveur dans tout le catalogue (stock + hors stock, stock affiché à titre informatif via `stockParId`), saute le filtrage stock des prescriptions, le contrôle pré-paiement et toute écriture `SortieStock`. Le code prestation reste obligatoire dans les deux modes.
- Import d'un inventaire physique initial : `node scripts/import-stock-initial.cjs --fichier <xlsx> --db <tenant> [--dry-run] [--saisi-par <nom>]`. Colonne « STOCK INITIAL » → calibre `Stock.QteEnStock` (upsert par `IDMEDICAMENT` ObjectId), écriture `EntreeStock`/`SortieStock` motif « Stock initial — inventaire physique » pour l'écart, + 1 doc `HistoriqueInventaire` ; met à jour le catalogue en vente détail (`PrixVente = PrixVenteUnite = PVU`, `VenteParDetail`, réf. `MED####` pour les créations, match normalisé sans accents). L'équivalent applicatif : `POST /api/gestionstock/inventaire/ajuster` (motif « Ajustement inventaire ») — n'ajuste que des lignes de stock existantes.

- `TypeActe.LettresCles` (tableau de chaînes) relie une nature d'acte aux lettres clés de la nomenclature des actes (`ActeClinique.lettreCle`). `IDTYPE_ACTE` sur les actes n'est pas peuplé — ne pas s'y fier.
- Normalisation et règles du paramétrage par défaut : `lib/typeActe.ts` (`REGLES_DEFAUT` ordonnées : motifType → clé unique + motifsActe sur `designationacte`, première règle gagnante ; `TYPES_DEFAUT` = liste standard des 19 types vérifiée en base avec flag `Hospitalisation` et `LettresCles`). Bouton « Paramétrage par défaut » dans `/dashboard/parametres/Typeacte` → `POST /api/typeacte/defaut` : **crée les types standard manquants** (comparaison normalisée sans accents/casse), unionne les `LettresCles` de `TYPES_DEFAUT`, **réécrit `ActeClinique.lettreCle`** des actes correspondants vers la clé du type (ex. accouchements → `ACC`) et ajoute la clé aux `LettresCles` du type. Un acte de lettre clé `B` n'est jamais réécrit vers une autre clé. Les tables de saisie d'actes chargent `/api/actesclinique?limit=10000` (certains tenants dépassent 1000 actes).
- Les tables de saisie d'actes (ActesTable ×5 + ActesTableMedecin/ActeSelectModal) acceptent la prop `filtreTypeActe` (le TypeActe choisi) : filtre uniquement les propositions du dropdown/modal, jamais les lignes déjà saisies. Appartenance = `acteAppartientAuType` (`lib/typeActe.ts`) : `ActesInclus` (ids d'actes ajoutés manuellement) l'emporte, puis `ActesExclus`, puis `lettreCle ∈ LettresCles`. Les pages la déduisent de la nature choisie (`typesActe.find(t => t.Designation === formData.typeacte)`).
- Gestion par acte : bouton « Gérer les actes » par ligne dans `/dashboard/parametres/Typeacte` → `GestionActesType.tsx` (liste uniquement les actes du type, ajout/retrait individuel via `ActesInclus`/`ActesExclus`, enregistré par `PUT /api/typeacte/[id]`). Un acte peut appartenir à plusieurs types ; le retrait n'affecte que le type courant.
- `AffectationActes.tsx` (même écran) liste tous les actes triables par désignation/lettre clé/statut ; les actes sans type sont surlignés et affectables à un type (ajoute la lettre clé au type).
- Assurances : `TarifAssurance` = un tarif par (assurance, acteId), index unique. `GET /api/tarifs/[assuranceId]` auto-complète les tarifs manquants avec les prix catalogue (`prixMutuel`/`prixPreferentiel` de l'acte) ; `POST /api/actes/acte-tarif-sync` propage tout nouvel acte à toutes les assurances. Bouton « Paramétrage par défaut » dans `/dashboard/parametres/assurances` → `POST /api/assurances/defaut` : crée les assurances standard manquantes (`ASSURANCES_DEFAUT` dans `lib/assuranceDefaut.ts`, liste de 29 relevée en base, match par code ou désignation normalisée) puis complète les tarifs manquants de toutes les assurances (prix catalogue). Les `SocieteAssurance` avec `utiliseTarifsPropres` ont leurs propres `TarifSocieteAssurance`, sinon héritent de l'assurance parente.
- Paramètres de résultats des actes B : `lib/parametresBiologieDefaut.ts` (29 paramètres NFS avec unités et plages H/F/Enf/Né ; source unique aussi pour le seed `ParametreNfs`) + `lib/parametresActesDefaut.ts` (**gabarits par acte** : règles ordonnées regex→gabarit, première gagnante, motifs en minuscules car `normalizeText` sort en minuscules ; couvre sérologie, biochimie, immunologie, bactério, hormones, urines, coagulation, hémato qualitative, NFS, toxicologie/TDM, parasito, marqueurs tumoraux, anapath, spermologie, liquides LCR/pleural/synovial, fallback « Dosage » en fin de table ; `regleParametresPourActe(designation)` → `{ nom, params }`, params avec vraies unités + plages sexe/âge ou `TypeTexte`). Bouton « Paramètres par défaut » dans `/dashboard/parametres/acteBiologie` → `POST /api/acteparamlabo/defaut` `{ idactep }` : complète `ParametreNfs` et `ParamLabo` (matching souple sans accents/pluriels/parenthèses/formatage RTF-HTML, distinction % vs valeur absolue), puis **remplace entièrement** les paramètres de l'acte ciblé par le gabarit de sa désignation (lettre clé `B` exigée, 400 si aucun gabarit) — les autres actes B gardent leurs propres paramètres. Même logique en CLI : `node scripts/parametres-biologie-defaut.cjs` (référentiels seuls), `--acte <id>` (gabarit de l'acte), `--sans-parametres` (**applique les gabarits à tous les actes B sans aucun paramètre**, rapport par gabarit + liste des non classés), `--db <nom>`, `--dry-run`. `nfsImportService` retrouve l'acte NFS sans tenir compte des accents. Liens automate biochimie (écran `acteBiochimie`, collection `acteparambiochimies`) : `node scripts/parametres-biochimie-actes.cjs [--db] [--acte <id>] [--dry-run]` relie chaque acte B aux analytes `parambiochimies` par règles ordonnées premier-match (exclusions sérologie/électrophorèse/marqueurs CA en tête) et corrige les liens dont `param_designb` contredit le catalogue. Chaque remplacement (bouton, API ou CLI) snapshotte d'abord les paramètres de l'acte dans `acteparamlabosauvegardes` (max 10/acte, `_id` des docs conservés pour les liens) — bouton « Restaurer » → `POST /api/acteparamlabo/restaurer` `{ idactep }` réinsère la dernière sauvegarde après avoir snapshoté l'état courant (deux clics alternent annuler/rétablir). Suppression multiple : cases à cocher + bouton « Supprimer (n) » → `DELETE /api/acteparamlabo?idactep=<acte>&ids=<csv>` (scopé à l'acte, snapshoté aussi). Restauration depuis un export JSON : `node scripts/restaurer-acteparamlabos.cjs backups/<fichier>.json` (fusion non destructive), `--complet` (remplace la collection), `--acte <id>` (un acte), `--cree-avant <date>` (état avant une application), `--dry-run`. Sauvegarder `acteparamlabos` avant toute intervention manuelle : exporter la collection en JSON dans `backups/`.

## Familles d'actes biologiques

- Référentiel `lib/familleActe.ts` : `FAMILLES_DEFAUT` = 12 familles Easy avec alias de reconnaissance (fautes/singulier-pluriel), `REGLES_FAMILLES` ordonnées premier-match sur la désignation normalisée, `famillePourActe`, `familleDefautPour`, `estActeBiologie` (lettre clé `B`), `planifierFamillesDefaut` (plan pur : créations, renommages, affectations ajout/déplacement avec ordre de séquencement).
- Bouton « Paramétrage par défaut » dans `/dashboard/parametres/familleacte` → `POST /api/familleacte/defaut` `{ apercu?, reclasser? }` (reclasser=true par défaut) : crée les familles standard manquantes, renomme celles reconnues via alias, puis rattache les actes B (`IDFAMILLE_ACTE_BIOLOGIE` + `ORdonnacementAffichage` via `bulkWrite`). Seuls les actes de lettre clé `B` sont considérés ; les familles personnalisées (non reconnues) ne sont jamais touchées ; `reclasser=false` conserve les actes déjà rattachés à une autre famille standard.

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

## Réception / saisie des résultats (service laboratoire)

- Deux actions distinctes (`PERMISSION_ACTIONS`) : `laboratoire_reception` = réceptionner un échantillon (`PUT /api/ReceptionExamenLabo/receptionner`, statut 1→2) ; `laboratoire_saisie` = saisir les résultats (`POST /api/laboratoire/enregistrer`), saisie automatique (`POST /api/laboratoire/automate/resultats`), annuler la réception (`PUT .../AnnulerReception`, 2→1), envoyer/renvoyer au biologiste (`PUT .../envoyerResultat`, →3), supprimer des résultats (`DELETE .../resultat/parametre/[id]`, `.../resultats/ligne/[id]`). Les GET de listes restent contrôlés par rôle.
- `consultation_ajout` = créer une consultation/visite (`POST /api/consultation`) ; le bouton « Nouvelle Consultation » de `patientLabo` est masqué sans elle. Action par défaut pour tous les rôles admis sur la route (dont caisse, comptable, facturation).
- Les deux actions sont dans `ROLE_ACTIONS` de tous les rôles historiquement admis (medecin, accueil, accueil-caisse, infirmier, sagefemme, biologiste, technicienlabo) pour éviter toute régression ; l'admin restreint par utilisateur via les permissions personnalisées. **Attention** : les utilisateurs déjà « personnalisés » (`customized: true`) ne reçoivent pas les nouveaux défauts — recocher les actions dans Gérer les utilisateurs après déploiement.
- Front : `/pages/servicelaboratoire/tlaboratoire` affiche deux cartes (réception / saisie) selon les permissions via `useAuthUser` ; `ListeResultatRetour` et `ResultatValides` masquent saisir/renvoyer sans `laboratoire_saisie`. La validation biologiste (statut 3→4/5) reste réservée au rôle biologiste.
- `GET /api/laboratoire/resultats/ligne/[id]` admet `biologiste`/`technicienlabo` (la saisie recharge les résultats existants).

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

## Sessions de caisse (opt-in entreprise)

- Activation par `Entreprise.caisseSessions` (booléen, réservé au super-admin dans Ajouter/Modifier Entreprise, défaut off — même convention que `gestionIntrants`/`suiviTempsReel`). Tant que le flag est off, rien n'est exigé et `GET /api/sessioncaisse` renvoie `active: false`.
- Modèle `models/sessionCaisse.ts` (`SessionCaisse`, enregistré dans `models/index.ts`) : `userId`+`caissiere` (nom lu en base depuis le JWT, jamais du client), `poste`, `fondDeCaisse`, `dateOuverture`, `statut` `ouverte|fermee`, `dateFermeture`/`fermeePar`/`forcee`, `totaux` figés, `montantCompteEspeces`, `ecart`, `observation`. Index unique partiel `{entrepriseId, userId}` où `statut: 'ouverte'` → une seule session ouverte par caissière (409 `SESSION_DEJA_OUVERTE`). Les sessions sont **par personne**, pas par tiroir : l'équipe de nuit ouvre même si celle du jour est restée ouverte.
- Logique dans `lib/sessionCaisseService.ts` : `caisseSessionsActivees`, `getSessionOuverte`, `ouvrirSession`, `fermerSession`, `calculerTotauxSession` (re-agrège sur la fenêtre `[dateOuverture; fermeture|maintenant]` attribuée à `caissiere` : EncaissementCaisse + `EncaissementCaisseAnnule` [recette d'origine recomptée + remboursement en négatif attribué à `AnnulerPar`/`sessionCaisseId` sur `Annulerle`] + Consultation `Caissiere` + Facturation `SaisiPar` + ComptePatient `RecuPar` + journal `Caisse` `AjouterParC`). `especesTheorique = fond + espèces encaissées (mode commençant par "esp") + entrées journal − sorties journal` ; `ecart = compté − théorique`, **observation obligatoire si écart ≠ 0**. La fermeture d'une session d'un tiers (`forcee: true`) exige `ROLES_FORCE_FERMETURE` (admin, comptable, adminsuper). Le filtre de nom (`filtreNom`) tolère les espaces multiples/en bord de champ.
- **Remboursements** : `DELETE /api/encaissementcaisse` et `POST /api/annulation/valider` exigent aussi une session ouverte quand le flag est actif — le remboursement est imputé à la session qui paie (`sessionCaisseId` sur le doc `EncaissementCaisseAnnule`), même si l'encaissement d'origine datait d'une session fermée. `AnnulerPar`/`annulationOrdonnepar` sont fixés côté serveur (JWT), jamais depuis le body client.
- Garde `requireSessionCaisse(context)` : si le flag est actif, exige une session ouverte de l'utilisateur sinon 409 `SESSION_CAISSE_REQUISE` ; adminsuper exempté. Posée sur `/api/encaissementcaisse` (POST), `PUT /api/consultationFacture/[id]`, `POST /api/facturation`, `POST /api/examenhospitalisationFacture`, `POST /api/comptePatient`, `/api/caisse` (bons entrée/sortie) et **`POST/PUT /api/prescription` + `/api/prescriptionMedecin` quand `Payéoupas === true`** (marquer une ordonnance payée = encaissement ; la création médicale `Payéoupas: false` reste libre). Les documents créés portent `sessionCaisseId` quand une session est ouverte, et le caissier est fixé côté serveur (`nomCaissierServeur`).
- **Identité serveur généralisée** (`nomCaissierServeur` = nom du JWT, jamais du body) : `SaisiPar`/`Caissiere`/`Payele`/`Heure` des prescriptions (`prescription`, `prescription/[id]`, `prescriptionMedecin`, `prescriptionMedecin/[id]`, `prescription-ambulatoire`), `Recupar`/`SaisiPar` de `PaiementPartenaire` et `DepotPar`/`RetirePar` des bordereaux (`/api/comptabilite/factureAssurance` actions `payer`/`depot`/`retrait`).
- **Bordereaux annulés archivés** : `FactureAssurAnnule` (`models/factureAssurAnnule.ts`, enregistré dans `models/index.ts`). L'action `annuler` de `/api/comptabilite/factureAssurance` archive d'abord un snapshot complet (bordereau + `lignes` LigneFacture + `recaps` FactureRecap, `annulePar` serveur, `annuleLe`, `motifAnnulation` optionnel via `body.motif`, `sourceId`) puis supprime les documents d'origine — si l'archivage échoue, rien n'est supprimé. Lecture audit : `GET /api/comptabilite/factureAssurance?action=archives` (liste sans contenu, filtres `assurance`/`dateDebut`/`dateFin` sur `annuleLe`) et `?action=archive&id=` (détail complet).
- API `app/api/sessioncaisse/route.ts` : `GET` (session courante + totaux live), `GET ?id=` (détail), `GET ?liste=1&debut=&fin=` (historique — filtré à ses propres sessions hors `ROLES_FORCE_FERMETURE`), `POST {action: ouvrir|fermer|force-fermer}`.
- **Journal des bons verrouillé** (`/api/caisse` actions `modifier`/`supprimer`) : hors `ROLES_FORCE_FERMETURE` il faut une session ouverte (flag actif) + être le créateur du bon (`AjouterParC` vs nom serveur, `nomsEgaux` tolérant espaces/casse) et le bon est gelé (409 `BON_SESSION_FERMEE`) s'il appartient à une session clôturée ; les responsables peuvent tout corriger. `AjouterParC`/`MODifieParC`/`annulePar` sont fixés côté serveur (JWT). `supprimer` = **annulation tracée** (`annule`/`annulePar`/`annuleLe`, conservée en base, exclue des totaux et des listes sauf `GET /api/caisse?inclureAnnules=1`) — jamais de suppression physique.
- UI : `components/sessionCaisse/SessionCaisseWidget.tsx` (carte état + ouverture/fermeture/comptage, montée en haut de `/pages/servicecaisse/tcaisse`) et `SessionCaisseModal.tsx` (même écran en modale, entrée « Ma session de caisse » dans `Sidebarcaisse`, masquée quand `GET /api/sessioncaisse` renvoie `active: false`). Le `PointCaisseModal` a un sélecteur « Session de caisse » (`sessionId` → `/api/pointcaisse` remplace la plage de dates par la fenêtre de la session et force sa caissière). Côté comptable : onglet « Sessions de caisse » de `/pages/servicecomptabilite/caisse` (liste, écarts, bouton de fermeture forcée). L'ouverture (`ouvrirSession`) refuse si le flag entreprise est off (403 `SESSIONS_DESACTIVEES`) ; la fermeture reste permise pour solder une session laissée ouverte.
- **Point de caisse à date+heure** : `PointCaisseModal` saisit date+heure début/fin (postes 9 h → 9 h), envoyées en ISO UTC ; « YYYY-MM-DD » reste accepté = journée UTC entière. L'instant de paiement est `lib/caisseDates.ts` : consultations triées par `DateFacturation` (repli `Date_consulation` si non payées), facturations par `DateFacturation`/`DateModif` — les ventes pharmacie ont une date seule à minuit pile, reconstituée via `createdAt` (même jour UTC) puis `Heure_Facturation` ; la requête `Facturation` est élargie aux jours UTC et tranchée en JS (`dansFenetre`). `calculerTotauxSession` utilise les mêmes helpers. `PointCaisseModal` est plein écran : boutons de période rapide (Aujourd'hui…Dernières 24 h, calcul local dans `components/periodeRapide.ts`, fonction exportée `calculerPeriodeRapide`), KPI, tableau à en-tête collant, impressions regroupées. Tests : `node scripts/test-pointcaisse.cjs` (API) et `node scripts/test-pointcaisse-ui.cjs` (unitaires préréglages + banc UI puppeteer, captures dans `tmp-captures/pointcaisse/`).

## Caisse de la comptabilité (option par utilisateur)

- La section **Trésorerie** de la comptabilité (pages `caisse`, `etatentrees`, `etatsorties`, `budgettresorerie`, `recettedepense`, `bilan` sous `/pages/servicecomptabilite`) est optionnelle par utilisateur via le service `caisse` des permissions personnalisées.
- Règle `accesCaisseComptabilite` (`lib/permissions.ts`) : admin/adminsuper et **comptable non personnalisé** gardent la section (comportement historique « la compta fait la caisse ») ; dès que l'admin personnalise les services du compte, le module `caisse` doit être coché dans `PermissionsSelector`.
- Front : `components/CaisseComptaGuard.tsx` protège chaque page trésorerie (redirection vers `tcompta`) et `SidebarComptabilite` masque la section (`cle: 'caisse'`). API : `refuserSiSansCaisseCompta` (`lib/caisseComptaAccess.ts`, serveur, ne filtre que le type `comptable`) est posé sur `/api/caisse`, `/api/caisse/statistiques`, `/api/sessioncaisse`, `/api/facturations/mouvements`, `/api/comptabilite/budgettresorerie`, `recettedepense` (+`export`) et `bilan` (+`export`) — un comptable personnalisé sans `caisse` reçoit 403 ; les autres rôles gardent leur accès par rôle.
- Cocher `caisse` pour un comptable lui ouvre aussi le service Caisse (encaissements, `/pages/servicecaisse`) via `AutresServicesLinks` et le repli `matchesAllowedRoles` — c'est le même module de licence.

## Opérations de caisse (bons d'entrée/sortie, droit par utilisateur)

- Le journal de caisse = collection `Caisse` (bons `typeC` « Entrée de caisse »/« Sortie de caisse », motif, montant, bénéficiaire, `sessionCaisseId`, annulation tracée). `POST /api/caisse` (creer/modifier/supprimer) exige l'action **`caisse_operations`** (`PERMISSION_ACTIONS`, modules caisse+comptabilité) — accordée par défaut aux comptables et admins via `ROLE_ACTIONS`, donnée par l'admin à tout utilisateur (ex. une caissière) via les permissions personnalisées. `GET /api/caisse` reste sur les rôles historiques.
- Action **`caisse_journal`** : vue complète du journal (toutes périodes) — page `/pages/servicecaisse/journalcaisse` intitulée « Opérations de caisse » (filtres dates/type/recherche, boutons « Opérations » paramétrage catalogue + « Nouveau », édition et annulation des bons, impression). Consultation ouverte aussi à `caisse_operations`.
- UI caissière : menu Encaissements du service caisse — « Opérations de caisse » (la page ci-dessus, masquée sans `caisse_journal`/`caisse_operations`). `FicheCaisseModal` et `ParametrageOperationsModal` (comptabilité) sont réutilisés ; `/api/operations` est ouvert au rôle `caisse` en GET et POST.
- Impression du bon officiel (2 exemplaires, montant en lettres) : `utils/printBonCaisse.ts` (`printBonCaisse` + `nombreEnLettres`), partagé compta/caisse.
- `PointCaisseModal` affiche, sous le tableau des encaissements : « Mouvements divers » (bons de la période, filtrés session via `sessionCaisseId` + caissière via `AjouterParC`) puis « Cahier Recette / Dépense » (`/api/comptabilite/recettedepense` élargi au rôle `caisse`, filtres session/caissière/mode de paiement appliqués côté client, bouton Imprimer) — non inclus dans les totaux. Visibles avec `caisse_journal`/`caisse_operations` ou type comptable/admin.
- Sessions de caisse actives : les bons rattachés à la session alimentent `entreesJournal`/`sortiesJournal` → `especesTheorique` (déjà en place dans `calculerTotauxSession`).

## Nettoyage des factures à solder (admin)

- « À solder » = `Restapayer ≠ 0` sur **3 sources** : `Consultation` (statutPrescriptionMedecin 3), `Facturation`, `ExamenHospitalisation`. `Restapayer` n'est PAS décrémenté par les encaissements (reste réel calculé à l'affichage) → des factures déjà réglées restent listées.
- Page admin `/dashboard/parametres/nettoyage-factures` (lien « Nettoyage factures à solder » dans Paramètres généraux, visible `user.type === "admin"`) : cases à cocher + « Nettoyer la sélection » → `POST /api/nettoyage/factures` (rôle `admin` uniquement) met `Restapayer: 0` via `updateOne` ciblé — **jamais `doc.save()`** (validation mongoose complète échoue sur les données héritées WinDev). `Facturation` reçoit aussi `StatutPaiement: "Facture Payée"`.
- Traçabilité : chaque retrait écrit un doc `NettoyageFacture` (qui, quand, motif, valeurs avant) ; « Restaurer » (`PATCH`) remet `Restapayer`/`StatutPaiement` d'origine → la facture réapparaît dans la liste.
- À ne pas confondre avec la vraie annulation comptable : `POST /api/annulation/valider` archive dans `EncaissementCaisseAnnule` et **supprime les encaissements** (impacte la caisse) — réservée au remboursement réel.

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
- Anti-doublon métier : `lib/doublonPatient.ts` détecte un patient existant avec **même Nom + Prénom + Contact (chiffres) + Date de naissance** (normalisés : accents/casse pour les noms, chiffres seuls pour le contact). Si trouvé → 409 `{code: "DOUBLON_PATIENT", doublons}` ; le client affiche un avertissement fort et renvoie avec `confirmerDoublon: true` pour forcer la création. Homonymes non bloqués (le contact/date font la différence). Même contrôle sur `PUT /api/patients/[id]`, uniquement si l'identité (nom/prénoms/contact/date) change, en excluant le dossier lui-même ; les formulaires `ModifierPatient*` demandent confirmation puis renvoient `confirmerDoublon: true`. Les listes patients accueil/labo/biologiste/caisse surlignent les doublons (filtre « Afficher uniquement les doublons ») ; le bouton de fusion n'apparaît (admin, accueil) que sur les doublons et ne propose que les dossiers du même groupe.
- Fusion de doublons : `POST /api/patients/fusionner` (admin uniquement) — body `{sourceId, cibleId}`. `lib/fusionPatient.ts` repointe toutes les prestations du patient source vers la cible via une table de règles (champs `ObjectId` → `_id` cible ; champs string → `Code_dossier` ou id selon ce qui était stocké), puis supprime le patient source. UI : bouton « fusionner » (icône groupe) sur la liste patients, visible admin/adminsuper, modal `components/FusionPatientModal.tsx` avec choix du dossier à conserver. Pas de transaction Mongo : les `updateMany` sont atomiques par collection, les erreurs par collection sont collectées dans `erreurs` de la réponse.
- Les formulaires `AjouterPatient` (accueil, biologiste, laboratoire) envoient `Code_dossier` vide par défaut ; la saisie manuelle reste possible.

## Admissions hospitalières : vérification serveur

- `POST /api/hospitalisations` utilise une transaction MongoDB : Atlas ou replica set requis, sans repli non transactionnel. Les admissions des tenants sur la connexion partagée sont refusées, car chambres/lits ne portent pas de champ tenant.
- Le code `HOSP-<ObjectId du séjour>` est autonome ; la consultation d’origine reste liée par `consultationId`.
- `Patient.admissionVersion` sert à sérialiser les admissions concurrentes du même patient. Toutes les écritures essentielles utilisent la même session.
- Poste de développement : le service MongoDB local tourne en replica set single-node `rs0` (config `mongod.cfg` → `replication.replSetName`). Pour configurer une autre machine : `scripts\enable-mongo-replica.ps1` en administrateur (modifie `mongod.cfg`, redémarre le service, lance `scripts\mongo-rs-initiate.cjs`).
- Tests : démarrer un MongoDB local dédié avec `mongod --dbpath <répertoire de test vide> --port 27129 --bind_ip 127.0.0.1 --replSet admissionTest`, puis `node scripts/test-admission.cjs`.
- Le script initialise le replica set local si nécessaire et utilise uniquement des bases aléatoires `admission_test_*`, sans charger les secrets ni toucher aux données applicatives. Il ne supprime pas ces bases. Il teste les vrais modèles et transactions ; seul le contexte d’authentification est simulé.

## Salle d'attente / système d'appel (module licence `salle_attente`)

- Inclusion explicite obligatoire dans `Entreprise.modules` (pas de repli « liste vide = tout », admin compris), comme les modules gestion. Serveur : `accesSalleAttente` (`lib/salleAttenteAcces.ts`) ; front : `useSalleAttenteAcces` + `SalleAttenteGuard` (lisent `modules` brut de `/api/licence/status`).
- Services de file (`lib/salleAttente.ts`) : accueil, caisse, medecin, radio, laboratoire, biologiste. Un opérateur agit sur un ticket seulement s'il a le service courant du ticket (`hasServiceAccess`) ; admin partout. Création de ticket : accueil/caisse/admin. Paramétrage : admin.
- Modèles tenant (`models/salleAttente.ts`) : `TicketAttente` (numéro par jour et entreprise via `CompteurTicket` `$inc` — usage interne ; le numéro affiché = `codePrestation` si présent, sinon ce compteur, via `numeroTicketAffiche` ; l'annonce vocale lit le code intégralement — lettres en écriture phonétique (`LETTRES`), puis nombre naturel, zéros de tête prononcés (« A 4789 » → « ah, quatre mille sept cent quatre-vingt-neuf ») via `numeroParle`), `reference` source `"<consultation|examen|prestation|prescription>:<id>"` unique par jour, `version` optimiste, historique borné à 200), `SalleAttenteReglages` (postes, écrans, annonce). Valeurs par défaut (`POSTES_DEFAUT`, `ECRANS_DEFAUT` dans `lib/salleAttente.ts`) insérées par `$setOnInsert` à la première lecture ; `POST /api/salle-attente/reglages/defaut` (bouton « Paramétrage par défaut », admin) ajoute uniquement les manquants (libellé+service / nom, casse ignorée), sans modifier ni supprimer, jetons conservés. Seul « Écran principal » (tous services) est actif par défaut.
- Voix paramétrable par tenant (`SalleAttenteReglages.annonce` : `genre` auto/femme/homme, `vitesse` 0,5–1,5, `volume` 0–1, `elements` ⊂ code/nom/poste non vide, `intro` ≤30). Défauts `VOIX_DEFAUT` (`lib/salleAttente.ts`) = auto, 0,8, 1, code+poste, « Ticket » ; `parametresVoix()` normalise les anciens réglages. Champ absent du PUT = valeur conservée. Propagé à l'écran TV (`/api/salle-attente/ecran`) et au PC de l'agent (`annonceLocalePour`). Le genre est choisi côté navigateur par le nom de la voix (`choisirVoix`/`voixCorrespondAuGenre`, `lib/annonceVocale.ts`), avec repli sur la voix fr par défaut si l'appareil n'a pas ce genre (ex. Chrome = « Google français », femme uniquement). Bouton « Tester la voix » dans le paramétrage = voix du PC de l'admin.
- Transitions uniquement serveur (`lib/salleAttenteService.ts`, `transitionTicket`) : filtre `{_id, version, statut autorisé}` → 409 `CONFLIT` ; rappel refusé < 10 s (429). `orienter` garde le même numéro d'un service à l'autre (y compris depuis `termine`).
- Appel direct depuis les listes métier (`POST /api/salle-attente/appel-direct`, `components/salleAttente/BoutonAppel.tsx` + `useEtatsAppel`) : laboratoire « examens à réceptionner » (`tlaboratoire`), caisse « factures en attente » (`listefactures`), biologiste « résultats à retirer » (`ResultatValides`, prop `serviceAppel`). Recherche du ticket par `reference` puis `codePrestation`, création sinon, orientation puis appel/rappel. Ne modifie pas la réception, l'encaissement ni la remise.
- Écran TV public `/ecran-attente#t=<jeton>` (exclu de `verifconnecion`) → `GET /api/salle-attente/ecran` avec `Authorization: Bearer`. Jeton `<entrepriseId>.<secret>` généré par l'admin (`/dashboard/parametres/salle-attente`), seul le sha256 est stocké ; régénérer révoque l'ancien. Écran sans service coché = tous les services. Annonce : carillon WebAudio + `speechSynthesis` fr du navigateur (bouton « Activer le son » requis par l'autoplay).
- Mode d'annonce (`annonce.mode`, choisi par l'admin) : `tv` (défaut), `local` (haut-parleurs du PC de l'agent), `les_deux`. Les routes d'appel (`tickets/[id]/action` appeler/rappeler, `appel-direct`) renvoient `annonceLocale` (sinon null) et le client l'annonce via `lib/annonceVocale.ts` (`annoncerTicketLocalement`, partagé avec l'écran TV). En mode `local`, `GET /ecran` renvoie voix/carillon à false : l'écran affiche sans son.
- Service `infirmier` (Infirmerie) dans les files. La fenêtre « Salle d'attente du jour » (`SalleAttenteModal`, prop `serviceAppel` : accueil ou infirmier) a un bouton Appeler (référence `consultation:<id>`) ; l'enregistrement des constantes (`PUT /api/consultation/constantes/[id]`) renvoie le ticket accueil/infirmerie dans la file du médecin (`orienterApresConstantes`, sans effet si aucun ticket).
- Tests API isolés : `node scripts/test-salle-attente.cjs` (MongoDB temporaire, auth/licence simulées, vraies routes).

## Apporteurs (commissions)

- Activation par entreprise : `travailleAvecApporteur` (+ `appliquerTaxeHonoraireApporteur` = retenue 7,5 %, sinon 0). Vérifiée partout via `checkApporteurActif` (`lib/apporteurService.ts`).
- Un acte `ActePourApporteur` exige un apporteur à la facturation : examens/hospitalisations (`CliniqueInfoCaisse`, `examenhospitalisationFacture`) et consultations (`FicheConsultationUpdateCaisse`, `PUT /api/consultationFacture/[id]`). `tauxApporteur`/`montantApporteur` (= PrixTotal ou PrixClinique × taux, part assurance comprise — voulu) sont un snapshot au moment de la facture : même apporteur = taux conservé, apporteur inactif refusé sauf s'il est déjà celui de la ligne.
- Bordereaux (`HonoraireApporteur` + `LigneHonoraireApporteur`, `source` = `LignePrestation` | `Consultation`) : index uniques sparse anti double inclusion (`assurerIndexLigneHonoraireApporteur`). `taux` d'en-tête = taux commun, absent si lignes hétérogènes.
- Un acte/consultation référencé par un bordereau actif est verrouillé (409 `ACTE_BORDEREAU_APPORTEUR`, champs : prix, apporteur, taux, montant, statut payé ; suppression comprise) : `verifierModificationsLignesApporteur` / `verifierModificationsConsultationsApporteur`, appelés avant écriture dans les routes examen/facture/ligneprestation/consultationFacture et `annulation/valider`. Débloquer = annuler le bordereau (paiements d'abord).
- `apporteurPaye` (ligne et consultation) = bordereau non annulé et `resteAPayer === 0`, synchronisé par `synchroniserApporteurPaye` après chaque écriture de paiement.
- Paiements : POST atomique `$inc` sur resteAPayer ; PUT/DELETE = réservation conditionnelle du paiement puis `$inc` conditionnel sur le bordereau. Annulation de bordereau : `findOneAndUpdate` conditionnel, reset `apporteurPaye`, lignes supprimées.
- UI : `/dashboard/parametres/apporteurs` (fiche enrichie : type, adresse, notes, recherche sans accents, filtre statut) ; `servicecomptabilite/honoraires-apporteurs` (onglets Actes à payer / Historique / Relevé par apporteur avec impression ; `action=releve` dans le GET).

## Service Sage-Femme (module licence sagefemme)

- Module `sagefemme` dans `LICENCE_MODULES`, pages `/pages/servicesagefemme` (sidebar `components/SidebarSageFemme.tsx`, layout `RoleGuard ["sagefemme","admin"]`, chaque page sous `LicenceModuleGuard module="sagefemme"`).
- Le rôle `sagefemme` est un **rôle combiné** : `COMBINED_ROLES["sagefemme"] = ["infirmier"]` dans `lib/roleUtils.ts`. Il hérite donc de toutes les API où `infirmier` est autorisé (constantes, soins, hospitalisés...) ; la relation est à sens unique (un infirmier ne passe pas les contrôles `sagefemme`).
- `ROLE_SERVICES["sagefemme"] = ["sagefemme"]`, `SERVICE_HOME`/`ROLE_HOME` = `/pages/servicesagefemme/tsagefemme` ; rôle sélectionnable dans `signupForm`, `signupFormDev` et `GererUtilisateursEntreprise`.
- File salle d'attente : `SERVICES_FILE` inclut `sagefemme` (label « Sage-Femme / Maternité », poste défaut « Cabinet sage-femme », écran « Maternité »), `ROLES_SALLE_ATTENTE` inclut le rôle, `SalleAttenteModal.serviceAppel` accepte `sagefemme`.
- Les sous-pages (patientes, hospitalisées, planning des soins, prescriptions, statistiques) réutilisent les composants/pages du service infirmier — ne pas dupliquer. Le `grade` « Sage-Femme » de la fiche `Infirmier` reste purement informatif.
- Le layout de `statistiques-rendezvous` lit désormais `profil.type || profil.role` (le champ API est `type`).

## Praticiens consultants (collection `Medecin` unifiée)

- `Medecin` est le **registre unique** des praticiens qui consultent : médecin, infirmier et sage-femme y figurent dans une fiche distinguée par `Medecin.service` (`"medecin"` défaut | `"infirmier"` | `"sagefemme"` — constantes `SERVICES_PRATICIEN`, `SERVICE_PRATICIEN_LABELS`, `libellePraticien` dans `lib/medecin.ts`, partagé client/serveur). La spécialité est **filtrée par service** (`specialitesPourService`, listes `SPECIALITES_MEDECIN`/`_INFIRMIER`/`_SAGEFEMME`) dans les modals `AjouterMedecin`/`ModifierMedecin` (sections : identité, fonction — boutons service + badge, honoraires, compte).
- Création/liaison du compte : `lib/praticienService.ts` (`assurerComptePraticien`, appelé par `POST /api/medecins` et `POST /api/medecins/[id]/create-user`). Le `type` du User vient de `typeUtilisateurPraticien` (medecin→`medecin`, spécialité `radiologie`→`radiologue`, infirmier→`infirmier`, sagefemme→`sagefemme`) ; uid `medecin_<id>`, mot de passe initial = email. Les non-médecins reçoivent `permissions.customized` = droits par défaut de leur rôle **+ service `medecin`** (`permissionsPraticienConsultant`, borné aux modules du tenant) — nécessaire pour les écrans consultation, `peutService("medecin")` des appels et `RoleGuard` via le repli `matchesAllowedRoles`. Un compte existant lié par email se voit seulement **ajouter** le service `medecin` (`completerPermissionsConsultation`, sans écraser les droits). Changer `service` a posteriori ne modifie pas le `type` du compte.
- Consultation : `Consultation.IDMEDECIN` pointe n'importe quelle fiche praticien (`POST /api/consultation`, `selectedMedecin`) ; `attenteMedecin` 0→1 (constantes)→2 (fiche) pilote la file sans distinction de profil. `GET /api/medecins?service=` filtre. Dropdowns : `libellePraticien` (« Nom Prénoms — Service ») dans `BlocActe`, `BlocActeUpdate`, `TransfertPatientModal`.
- Écran d'attente : `components/ListePatientsAttente.tsx` (composant partagé extrait de l'ancienne page) monté dans `servicemedecin/ListePatientAttentes`, `serviceinfirmier/ListePatientsAttente`, `servicesagefemme/ListePatientsAttente` ; `FileAttenteMedecin` monté dans les trois pages `salle-attente` (services medecin pour les appels). Le praticien connecté est résolu par `Medecin.userId === profil._id`, repli nom/prénoms. Toutes les routes du flux (`consultations/statistiques`, `updateAttente`, `constantes`) autorisent déjà `infirmier`, hérité par `sagefemme`.
- Attention : les fiches non-médecin apparaissent dans **tous** les usages de `/api/medecins` (honoraires, planning, statistiques, ~15 dropdowns) — filtrer `?service=medecin` là où seuls les vrais médecins doivent figurer. L'ancienne collection `Infirmier` est **supprimée** (modèle, type, `/api/infirmiers`, écran `/dashboard/parametres/infirmier`, entrée de menu) : migration via `node scripts/migrer-infirmiers.cjs --db <tenant> [--dry-run]` (crée les fiches `Medecin` `service:"infirmier"`, dédupliquées par userId/email/nom, ajoute le service `medecin` aux permissions des comptes liés ; le champ `grade` n'est pas migré — supprimé). La route `/api/infirmier/statistiques` (au singulier) reste : elle lit `Medecin`.

## Prescripteurs externes (médecins d'autres structures)

- Registre `PrescripteurExterne` (nom, prenoms, specialite, telephone, actif) — API `GET/POST/PUT /api/prescripteurs` (lecture large, écriture admin ou `parametrage_medecins`), écran `/dashboard/parametres/prescripteurs`. **Jamais payés** : ils n'apparaissent dans aucun bordereau d'honoraires, uniquement identifiés sur les documents (`Prescripteur:` imprime `NomMed`).
- Sélection dans les 5 blocs `AssuranceInfo*` (caisse, manuelle, médecin, update, bilan) : déroulant = médecins internes (valeur = nom), externes du registre (valeur `ext:<id>`), saisie libre (`__EXTERNE__`). `formData` porte `medecinPrescripteur` (nom), `medecinPrescripteurId`, `medecinPrescripteurExterne`.
- Persisté sur `ExamenHospitalisation`, `Facturation` et `LignePrestation` : `prescripteurExterne` (bool) + `idPrescripteurExterne` (ref, validé côté tenant dans les 3 routes examen). `Facturation.NomMed` = le prescripteur choisi (repli : médecin de la consultation) — ne plus le recalculer depuis `consultationData.Medecin` en priorité.
- `ExamenHospitalisation.idMedecin` reste le médecin de la consultation (champ historique) : ne pas le lire comme le prescripteur.

## Examen direct (sans consultation)

- `Consultation.typePassage` : `"CONSULTATION" | "EXAMEN_DIRECT"` (absent = consultation classique). Un examen exige un `CodePrestation` ; l'examen direct officialise le passage « VISITE D'EXAMEN » à 0 F pour les patients qui ne viennent que pour des examens.
- Création factorisée : `creerPassageExamenDirect(connection, context, entree)` dans `lib/examenDirect.ts` — `selectedActe` non requis (l'acte « VISITE D'EXAMEN » est résolu côté serveur via `estDesignationVisiteExamen`), montants forcés à 0, `actesSupplementaires: []`, commission apporteur forcée à NON/0, `StatutC: true`, `StatutPaiement: "Pas facturé"`, `Toutencaisse: true`. Envoyeur requis (400 sinon) : `selectedMedecin` (interne) OU `prescripteurExterneId` (registre) OU `medecinExterne` (nom libre) OU `apporteurPassageId` (apporteur actif, seulement si `checkApporteurActif`). La validation d'assurance classique reste appliquée. `idPrescripteurExterne` et `idApporteurPassage` sont mémorisés sur la consultation.
- Qui fait quoi : seuls l'**accueil** et la **caisse** saisissent un examen direct. L'accueil saisit sans payer (bouton « Examen direct » de `serviceaccueil/patient`, modal en prop `sansPaiement` → `POST /api/examenhospitalisation`, bloc de paiement masqué, `Payeoupas: false`, `statutPrescriptionMedecin: 2`, `MontantRecu: 0`, aucune session caisse exigée) : l'examen rejoint `prestationAttentePaiement` (file paiement caisse) comme tout examen classique, puis après facturation la file du service exécutant (`StatutLaboratoire`/transferts) — circuit identique, aucun champ distinctif sur l'examen. La caisse saisit et facture en même temps (`servicecaisse/patientcaisse` → `POST /api/examenhospitalisationFacture`).
- Trois points d'entrée : `POST /api/consultation` avec `typePassage: "EXAMEN_DIRECT"` crée le passage à l'avance ; `POST /api/examenhospitalisationFacture` (caisse) et `POST /api/examenhospitalisation` (accueil) avec `header.typePassage === "EXAMEN_DIRECT"` **sans** `CodePrestation` ni `_id` créent la visite au vol dans la même requête (après les validations pré-écriture — session caisse incluse côté Facture — puis recharge `consultationData`), et la **suppriment** si l'enregistrement de l'examen/lit/reçu échoue ensuite (le 207 partiel des lignes ne la supprime pas). La réponse renvoie `codePrestation`.
- `lib/examenDirect.ts` : `TYPE_EXAMEN_DIRECT`, `FILTRE_HORS_EXAMEN_DIRECT` (`{ typePassage: { $ne: "EXAMEN_DIRECT" } }`), `estDesignationVisiteExamen`, `lierPrescripteurExterneApporteur` (règle 3 : un apporteur dont `typeApporteur` contient « medecin » est lié/créé comme `PrescripteurExterne`, `Apporteur.idPrescripteurExterne` mémorisé).
- `GET /api/codeconsultation` renvoie en plus `typePassage`, `idApporteurPassage`, `idPrescripteurExterne`, `nomPrescripteur` (= `Medecin`), `medecinExterne`. Les `PatientInfo*` des écrans examen pré-remplissent `medecinPrescripteur`/`medecinPrescripteurId`/`medecinPrescripteurExterne` et `apporteurPassageId` (`ExamenHospitalisationForm.apporteurPassageId`) pour un passage EXAMEN_DIRECT ; le nom externe s'affiche via le mécanisme `ext:<id>`/saisie libre des blocs `AssuranceInfo*`.
- Règles apporteur : (1) seuls les actes cochés `ActePourApporteur` sont commissionnés ; (2) l'apporteur peut faire office de prescripteur ; (3) un apporteur médecin est lié comme `PrescripteurExterne` (à la création du passage et côté `POST /api/examenhospitalisationFacture`/`examenhospitalisation` quand le prescripteur final égale le nom de l'apporteur — résolu via `header.apporteurId`/`apporteurPassageId` — et qu'aucun id registre n'est fixé) ; (4) la visite d'examen ne porte jamais de commission — dans `CliniqueInfoCaisse*`, `apporteurPassageId` ne pré-remplit `apporteurId` que si une ligne cochée existe.
- `POST /api/examenhospitalisationFacture` et `POST /api/examenhospitalisation` : en création (sans `header._id`), un examen déjà existant pour `{ CodePrestation, Designationtypeacte }` renvoie 409 `EXAMEN_EXISTANT` (plus d'upsert). Correction `IdPatient` : consultation → sinon `header.IdPatient` valide → sinon null (même correctif dans `examenhospitalisation`, `examenhospitalisationMedecin`, `ReceptionExamenLabo`).
- `FILTRE_HORS_EXAMEN_DIRECT` appliqué aux requêtes qui comptent/listent des consultations en tant que consultations : `statistiques`, `statistiques-medecin`, `statistiques-medecin/montants-assurance`, `consultations/statistiques` (file médecin), `direction/statistiques`, `accueil/statistiques`, `suivi/tableau-bord`, `infirmier/statistiques`, `pointcaisse`, `consultation/date`, `consultationFacture/date`, `consultation/liste`. Jamais appliqué aux recherches par CodePrestation/_id/IdPatient.
- UI : `components/examenDirect/ExamenDirectModal.tsx` (bouton « Examen direct » par patient dans les pages accueil et caisse uniquement) — modal fullscreen qui monte `HospitalisationPageCaisse` (`FactureExamHospitManuelle`, props `examenDirect`/`patientDirect`/`onCodePrestationGenere`/`sansPaiement`) avec le patient pré-rempli ; le premier enregistrement crée le passage et renvoie le N° Prestation affiché dans le titre. En `sansPaiement` (accueil) pas de reçu : la fiche est **remontée** (`key++`) directement après succès ; à la caisse la remontée se fait à la fermeture du reçu — dans les deux cas le code généré permet l'hydratation depuis `/api/codeconsultation` et l'enchaînement d'autres types d'actes sur le même N° Prestation ; le bouton « Fermer » termine. Note : `/api/apporteurs` n'est pas ouvert au rôle accueil — la liste déroulante d'apporteurs y reste vide (le pré-remplissage via `apporteurPassageId` fonctionne).
- Migration des anciennes visites : `node scripts/marquer-examens-directs.cjs [--db <nom>] [--dry-run]` — marque `typePassage` sur les consultations « visite d'examen » à 0 F sans `typePassage`, et rapporte celles sans examen lié.

## Passage patient (un code par passage)

- Un patient qui entre reçoit UN `Consultation.CodePrestation` pour tout son passage. Un passage est OUVERT si (a) le patient a un `ExamenHospitalisation` `statutHospitalisation: "en_cours"` avec `CodePrestation` non vide (le passage est ce code) ; sinon (b) une consultation du jour (jour calendaire UTC = Africa/Abidjan), non annulée (`StatutAnnulation !== "validee"`), avec `CodePrestation` non vide — la plus récente.
- `lib/passagePatient.ts` : `trouverPassageEnCours(connection, context, patientId, date?)`, `messagePassageEnCours`, `passagePayload`, `reponsePassageEnCours` (409 `{ error, code: "PASSAGE_EN_COURS", passage }`), `lireForcage` (`forcerNouveauPassage: true` + `motifNouveauPassage` 5-200 car., sinon 400), `champsForcage`.
- Gardes : `POST /api/consultation`, `POST /api/consultationFacture`, `POST /api/dentaire/plans/[id]/facturer` (option 2). Passage ouvert sans forçage → 409 `PASSAGE_EN_COURS` ; forçage → création avec `nouveauPassageForce`, `motifNouveauPassage`, `nouveauPassageForcePar`, `passagePrecedent`. L'examen direct ne refuse jamais : il réutilise le code du passage (`creerPassageExamenDirect` → `cree: false`).
- Règle 15 j serveur (POST /api/consultation uniquement) : acte non `ActeNonFacturable` déjà fait depuis < 15 j (même `IDACTE` ou `designationC`, non annulée) → 409 `ACTE_FACTURABLE_15J`, pas de contournement par le forçage.
- `GET /api/consultation?patientId=&passageEnCours=1` → `{ passage | null }` ; `visiteExamenJour=1` renvoie désormais la consultation du passage ouvert (ou null).
- Accueil : bouton « Nouvelle Consultation » ouvre `components/PassageEnCoursModal.tsx` si passage (examen/ordonnance sur le N°, « Service Patient », ou « Nouveau N° » avec motif → `motifNouveauPassage` propagé par `FicheConsultation` en `forcerNouveauPassage`).
- `Date_consulation` (sans t) est le seul champ date du schéma : toute écriture/requête `Date_consultation` est ignorée (strict).
- Factures : un code peut porter plusieurs ordonnances (`Prescription.find`, lignes rattachées à LEUR prescription) ; les actes supplémentaires sont ventilés en lignes propres dans les factures détaillées ; `consultation.reduction` est déduite comme remise dans les factures patient (montantapayer stocké avant remise) ; « N° Prestation » et « N° Dossier » sont distingués.
- Tests : `node scripts/test-passage.cjs` (`mongod` ou `NFS_TEST_MONGOD`, base temporaire `passage_test_*`, auth simulée).

## Carnet de grossesse (sage-femme)

- Modèle `Grossesse` (tenant, `models/Grossesse.ts`) : Patient, DDR/DPA (`calculerDPA` = DDR + 287 j), Gestite/Parite, `NiveauRisque` (normal/surveillance/haut_risque), `visites` prénatales embarquées (≤100 : SA, poids, TA, HU, RCF, MAF, présentation, œdèmes, albuminurie), `historique`, `version` optimiste. Index unique partiel : une seule grossesse `en_cours` par patiente.
- Constantes partagées sans mongoose : `lib/grossesse.ts` (statuts, niveaux, présentations, MAF, `calculerDPA`, `termeSA`) — à importer côté client, pas le modèle.
- API `/api/grossesses` (+`/[id]`, `+/visites`) : lecture admin/medecin/accueil/sagefemme/infirmier, écriture admin/medecin/sagefemme uniquement. Visites ajoutables seulement si `en_cours` ; clôture via `PUT {statut: "accouchee"|"interrompue"}` (dateFin/motifFin). Écritures avec `version` → 409 `VERSION_CONFLIT`.
- UI : `/pages/servicesagefemme/tsagefemme/grossesses` (`components/CarnetGrossesse.tsx`, entrée sidebar « Carnet de grossesse »).

## Dossier d'accouchement + nouveau-né (sage-femme)

- Modèle `Accouchement` (tenant) : Grossesse + Patient (mère), `statut` (`en_travail`/`termine`, `lib/accouchement.ts` pour les constantes partagées), `dateDebutTravail`, `dateAccouchement` (requise seulement hors `en_travail`), `mode` (eutocique/cesarienne/instrumental/autre), périnée (épisiotomie/déchirure/sutures), complications, `suiviTravail` embarqué (≤200 : heure, dilatation, RCF — partogramme), `nouveauNes` embarqués (≤5 : sexe, poids, taille, APGAR 1/5/10, état, allaitement précoce, ref `Patient`). Index unique : un seul accouchement par grossesse.
- `POST /api/grossesses/[id]/accouchement` : `{debuter: true}` crée le dossier `en_travail` (grossesse inchangée) ; sans `debuter`, saisie directe = dossier `termine` + bébés + clôture grossesse. `PUT /api/accouchements/[id]` avec `{finaliser: true}` termine un dossier `en_travail` (mêmes effets). La création des **dossiers patient des bébés** est factorisée dans `lib/accouchementService.ts` (`preparerNouveauNes`, serveur uniquement) — nom de la mère, `genererCodeDossierPatient`, état ≠ `mort_ne` ; écritures séquentielles sans transaction, même convention que `stockService`.
- Lecture `/api/accouchements` (+`/[id]`), édition `PUT`, relevés de travail `POST /[id]/suivi-travail`. Lecture admin/medecin/accueil/sagefemme/infirmier/caisse/comptable ; écriture admin/medecin/sagefemme.
- UI : `AccouchementModal` (création directe ou finalisation via prop `accouchement`), ouvert quand la clôture de grossesse choisit « Accouchement » ; bouton « Débuter le travail » sur le carnet ; page `tsagefemme/travail` (liste rafraîchie toutes les 30 s) + `SuiviTravail.tsx` (partogramme recharts dilatation/RCF, saisie des relevés, RCF hors 110–160 bpm en alerte) ; résumé affiché dans le détail du carnet.

## Ordonnance ambulatoire (sage-femme)

- `POST /api/prescription-ambulatoire` : crée une `Prescription` (`StatuPrescriptionMedecin: 2`, `Payéoupas: false` → visible à la caisse dans `prescriptionAttentePaiement`) + les lignes `PatientPrescription` (prix repris de `Pharmacie.PrixVente`). Aucun stock n'est décrémenté : la délivrance se fait à la caisse. `CodePrestation` dédié `ORSF####` via `Compteur` scope `ORDONNANCE_AMBULATOIRE`.
- Écriture admin/medecin/sagefemme ; lecture élargie (pharmacien/caisse inclus). Pas de lien consultation ni grossesse : la patiente est choisie directement.
- UI : `/pages/servicesagefemme/tsagefemme/ordonnances` (`PrescriptionAmbulatoire.tsx`), `MedicamentSearchSelect` pour le catalogue.

## Préparation à la naissance / IVG (sage-femme)

- `Grossesse.preparations` embarquées (≤50 : date, `theme` — `lib/grossesse.ts` THEMES_PREPARATION, dureeMin, notes) ; `POST`/`DELETE /api/grossesses/[id]/preparations` (en_cours uniquement).
- Clôture `interrompue` structurée : `methodeInterruption` (spontanee/medicamenteuse/instrumentale) + `termeSAInterruption` sur le PUT grossesse ; effacés à la réouverture.

## Documents médicaux génériques

- Quatre modèles tenant partagés, même pattern que `CertificatDeces` (statut `brouillon` modifiable / `valide` figé, `auteurId`, `validePar`, impression A4 dans le modal) :
  - `CertificatMedical` : `typeCertificat` (aptitude, non_contagion, grossesse, prenuptial, constatation, sejour, accouchement, bonne_sante, repos, autre), `corps`, `medecin`, `numeroOrdre`, `lieuEtablissement`, liens optionnels `grossesseId`/`accouchementId`/`hospitalisationId`. API `GET/POST/PUT /api/certificatMedical`.
  - `CourrierMedical` : `typeCourrier` (liaison, lettre_sortie, resume_sortie, reorientation, autre), `destinataire`, `qualiteDestinataire`, `objet`, `corps`, `signataire`, `hospitalisationId`. API `/api/courrierMedical`.
  - `ConsentementMedical` : `typeConsentement` (chirurgie, anesthesie, transfusion, geste_invasif, cesarienne, autre), `acte`, `risques`, `consentantNom`/`consentantLien` (patient ou représentant — signature déclarative), `praticien`. API `GET/POST /api/consentementMedical` (POST only : un consentement ne se modifie pas).
  - `FicheAnesthesie` : `typeAnesthesie` (generale/rachianesthesie/peridurale/locoregionale/locale/sedation), `classeASA`, `intervention`, `anesthesiste`, `chirurgien`, `jeune`, `produits`, `monitorage`, `incidents`, `reveilPostOp`, `dateActe`. API `GET/POST/PUT /api/ficheAnesthesie`.
- Constantes et corps pré-remplis par type : `types/documentsMedicaux.ts` (`CERTIFICAT_*`, `COURRIER_*`, `CONSENTEMENT_*`, `ANESTHESIE_*` — labels + textes types à adapter dans les [crochets]).
- Rôles : écriture `admin`/`medecin`/`sagefemme` ; lecture élargie (accueil sur certificat/courrier, + infirmier sur consentement/fiche). Les 4 modals partagés sont dans `components/documents/` — props `patientId`, `patientNom`, `patientPrenoms` + pré-remplissage optionnel (`typeInitial`, `corpsInitial`, `grossesseId`, `accouchementId`, `hospitalisationId`).
- Points d'entrée : dropdown « Dossiers Patient » du service médecin (4 nouvelles entrées) ; modal « Documents médicaux » de la sidebar sage-femme (`DocumentsSageFemmeModal.tsx` — inclut aussi l'arrêt de travail, l'API accepte déjà `infirmier` dont hérite la sage-femme) ; dropdown « Documents » du cabinet dentaire (certificat + courrier).
- Impressions sage-femme : helpers `tsagefemme/components/printDocuments.ts` (`imprimerOrdonnance`, `imprimerCarnetGrossesse` — bulletin de CPN, `imprimerCompteRenduAccouchement`) ; bouton imprimer sur la liste des ordonnances (`GET /api/prescription-ambulatoire?id=` renvoie `{prescription, lignes}`), sur chaque carte carnet, et sur le dossier d'accouchement ; boutons « Certificat de grossesse » et « Certificat d'accouchement » (corps pré-rempli depuis les données de l'accouchement).
- Impressions infirmier : boutons « Imprimer » sur l'historique de la feuille de soins et le relevé de constantes (`FeuilleSoinsModal`, `ConstantesVitalesModal`) — relevé nominatif horodaté.

## Facture normalisée électronique (FNE, DGI CI)

- Module licence `fne` (`lib/licenceModules.ts`) : inclusion explicite dans `Entreprise.modules` requise, même pour l'admin et même si la liste est vide (pas de repli ancien). Licence bloquée -> 403.
- Accès : `evaluerAccesFne`/`checkAccesFne`/`withFne` dans `lib/fneService.ts` ; actions `fne_lecture` (admin, comptable, facturation, caisse) et `fne_gestion` (admin, comptable, facturation) dans `lib/permissions.ts`. Front : `hooks/useFneAcces`, `FneModuleGuard`, liens sidebar masqués sans accès.
- Modèles tenant : `FneParametres` (singleton : environnement, token API masqué en lecture, URL de production par contribuable, point de vente, établissement, `codeTaxeDefaut`, dernier solde stickers) et `FneDocument` (un par facture : statut `a_certifier|en_cours|certifiee|erreur|avoir_emis`, `cleIdempotence` unique = factureId, référence/token QR, payload + réponse, avoirs embarqués).
- Client DGI : `lib/fne.ts` (façon `lib/wave.ts`) — `POST /external/invoices/sign`, `POST /external/invoices/{id}/refund`, Bearer JWT ; sandbox `http://54.247.95.108/ws` ; sans token -> **simulateur local** (références `FNE-SIM-*`). Adapter les noms de champs à la spec officielle du tenant après validation DGI.
- Certification différée (pas de couplage à la caisse) : `POST /api/fne/certifier` (lot max 50, séquentiel, réservation atomique `a_certifier/erreur -> en_cours`, reprise d'un `en_cours` abandonné > 5 min). Jamais deux envois pour la même facture : un sticker est consommé à chaque `sign`.
- Payload : `template` B2B si société/assurance connue (NCC obligatoire, lu sur `Assurance.NCC` — erreur 422 si absent), sinon B2C ; `paymentMethod` via `mapperModePaiement` ; téléphone normalisé 10 chiffres sans +225 ; lignes depuis `LigneFacture` (fallback montant total si aucune ligne). Aucune valeur négative : corrections uniquement par avoir (`/api/fne/avoir`, motif obligatoire, avoirs partiels successifs possibles).
- Les factures de **délivrance pharmacie** (`Designationtypeacte = "PHARMACIE"` ou `IDPRESCRIPTION` renseigné) sont exclues de la file FNE et bloquées à la certification : les pharmacies sont dispensées de FNE (LPF art. 145).
- Seules les factures **soldées** peuvent être certifiées : les non soldées sont signalées dans la file mais bloquées côté UI et côté serveur (422 métier). « Soldée » = `calculerSoldeFacture` (`lib/fneService.ts`) : `Restapayer` (reste initial, jamais décrémenté par la caisse) − Σ `EncaissementCaisse.Montantencaisse` liés par `IDFACTURATION`. **`StatutFacture` n'est PAS un indicateur de règlement** (numérotation/bordereau) : ne pas s'y fier. Les encaissements annulés sont supprimés de la collection (archivés dans `EncaissementCaisseAnnule`), rien à exclure. Une facture certifiée ne peut pas être recertifiée.
- Filtres de la file : `?du=&au=` (DateFacturation, createdAt en repli), `?assurance=` (désignation), `?medecin=` ; `GET /api/fne/filtres` liste toutes les assurances et les médecins distincts des factures.
- API : `GET /api/fne/statut`, `GET/PUT /api/fne/parametres`, `GET /api/fne/factures` (statut multi-valeurs, recherche, pagination par `$lookup` fnedocuments), `GET /api/fne/facture/[id]` (`?apercu=1` = payload simulé sans certifier, `?complet=1` = données d'impression), `POST /api/fne/certifier`, `POST /api/fne/avoir`.
- UI partagée `components/fne/` montée dans `/pages/servicecomptabilite/fne` et `/pages/servicefacturation/fne`. Impression : `detail-facture/[id]` affiche le badge FNE et injecte QR + référence dans le HTML imprimé si la facture est certifiée (`qrcode`) ; le module propose aussi « Imprimer » (`components/fne/impressionFne.ts`, `GET /api/fne/facture/[id]?complet=1`) avec la mention « en attente de certification » si non certifiée. Une facture certifiée ne peut pas être recertifiée (refus explicite, pas de no-op silencieux).
- Les pharmacies sont dispensées de FNE (LPF art. 145) ; les prestations médicales ne le sont pas — confirmer par tenant.

## Durcissement API (corps de requête et rôles)

- Toute écriture Mongoose depuis un body client passe par `lib/securiteCorps.ts` :
  - `corpsSecurise(body)` pour les updates (`findByIdAndUpdate`) : retire récursivement les clés `$*` (opérateurs), `__proto__`/`constructor`/`prototype`, `_id`, `__v`, `createdAt`, `updatedAt`, `entrepriseId`.
  - `corpsCreation(body, context)` pour les `create`/`new Model()` : nettoie + pose `entrepriseId` depuis `context` sur connexion partagée (jamais celui du client).
  - Le nettoyage ne descend que dans les objets JSON « purs » (prototype `Object.prototype`/null) : ObjectId, Buffer/Uint8Array, Map et autres instances passent tels quels — les parcourir sérialiserait leurs champs internes (ex. `ObjectId.buffer` → `{buffer:{…}}`, CastError au cast Mongoose).
  - Champs de relation : normaliser avec `normaliserChampObjectId(body, "CHAMP")` (`lib/objectId.ts`) — accepte string/ObjectId/`{$oid}`/`{buffer:12 octets}`/`{_id}`, supprime le champ sinon.
  - Ne jamais faire `Model.create(body)` ou `findByIdAndUpdate(id, body)` brut.
- Création/édition d'utilisateurs (`/api/new-users`) : `type` validé contre `TYPES_TENANT` ; `adminsuper` réservé aux adminsuper ; pick-list explicite des champs écrits. Le bootstrap super admin ne passe plus par HTTP : `node check-users.js` avec `SUPER_ADMIN_PASSWORD` obligatoire (aucune valeur par défaut dans `create-superadmin.bat`).
- `/api/register` est réservé aux adminsuper ; `/api/check-users` POST renvoie 405.
- `QteEnStock` (pharmacie) ne s'écrit ni à la création (POST /api/gestionstock/stock force 0) ni à la modification de fiche : uniquement via `lib/stockService.ts`.
- Regex utilisateur : toujours `accentInsensitiveRegex` ou `escapeRegExp` (`lib/searchText.ts`), jamais `$regex` sur une saisie brute.
- `lib/rateLimit.ts` (`autoriseDebit`) : rate-limit mémoire mono-instance appliqué à `/api/login` (60/10 min par IP) et `/api/contact` (5/10 min par IP) ; store partagé à brancher si multi-instance.
- Headers de sécurité centralisés dans `next.config.ts` (CSP de base, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `poweredByHeader: false`).
- JWT : `jwt.verify` épinglé à `HS256` (staff et patient) ; le webhook Wave compare la signature en `timingSafeEqual`.

## Session utilisateur / déconnexions

- Pas d'expiration d'inactivité : JWT et cookie `easy_medical_token` durent 7 jours (`lib/auth.ts`). La « déconnexion » front vient de `components/verifconnecion.tsx` qui appelle `GET /api/me` à chaque changement de page : **seul un 401 redirige vers `/connexion`** ; un 5xx ou une erreur réseau déclenche des réessais en boucle puis l'écran « Serveur momentanément indisponible » (la session reste ouverte). Ne jamais réintroduire de redirection sur `!res.ok` ou `catch`.
- `/api/login` : verrouillage par compte après 4 échecs (30 min, `isLocked`/`lockedUntil`). Le rate-limit par IP est **ignoré quand `clientIp === "unknown"`** : en accès LAN direct (sans reverse proxy) aucun en-tête `x-forwarded-for`/`x-real-ip` n'est présent, tous les postes partageraient un seul compteur de 60/10 min et une vague de reconnexions provoquerait un 429 collectif.
- La page `/connexion` distingue 429 (délai affiché), 5xx (erreur transitoire) et absence de réponse (« Serveur injoignable ») — ne pas replier ces cas sur un message générique.
- `db/mongoConnect.ts` : `serverSelectionTimeoutMS: 5000` (le défaut 30 s figeait chaque requête quand `mongod` est coupé). `getCurrentUser` laisse volontairement remonter l'erreur MongoDB en 500 — ne pas la convertir en 401, sinon les coupures base déconnecteraient les utilisateurs.
- Déploiement PM2 (`ecosystem.config.cjs`) : `max_memory_restart: "1G"` — un redémarrage mémoire coupe toutes les sessions en cours de requête ; surveiller `logs/easy-out.log` (blocs « Ready » répétés = restarts) et `logs/easy-error.log` (`MongooseServerSelectionError` = mongod injoignable).

## Doublons _id string/ObjectId (héritage d'import)

- Des imports historiques ont créé des documents dont le `_id` existe en **string** ET en **ObjectId** dans la même collection (~168 000 paires recensées dans `bd_esaymed` : `rapport-doublons-id-*.json` via `node scripts/doublons-id.cjs`). Distincts pour MongoDB mais identiques en JSON → clés React dupliquées et entrées visibles en double. **Les contenus des deux documents diffèrent : ce ne sont pas des copies — ne jamais supprimer en masse**, la fusion exige une migration dédiée (version de référence à choisir + repointage des références stockées en string).
- Listes affichant ces documents : dédupliquer par `dedoublonnerParId` (`lib/dedoublonner.ts`) — appliqué aux selects « Médecin prescripteur » (`AssuranceInfo*`) et à `/dashboard/parametres/prescripteurs`.
- La collection `medecins` contient aussi ~21 `_id` en string séquentiels (même artefact), sans jumeau ObjectId.

## Sauvegarde / restauration de base tenant (super-admin)

- Bouton « Sauvegarde BD » dans `/dashboard/parametres/entreprise` (adminsuper) → `SauvegardeBdModal.tsx`.
- API : `GET/POST /api/adminsuper/sauvegarde` (liste + création), `POST /api/adminsuper/restauration` (restauration destructive, exige la saisie du `dbName` en confirmation).
- Architecture : `lib/sauvegardeBd.ts` (liste/résolution de dossiers + `executerJobSauvegarde` qui spawn un processus enfant) → `scripts/sauvegarde-bd-worker.cjs` (dump/restore réel). Le worker n'est JAMAIS importé par le code Next : ses accès fs dynamiques échappent au traçage Turbopack/NFT (même pattern que `import_windev`). Config passée par env `SAUVEGARDE_JOB` (JSON, contient mongoUri — jamais en argv), résultat sur la dernière ligne stdout `SAUV_RESULT:{...}` / `SAUV_ERROR:{...}`, timeout 30 min.
- Format : export EJSON (types BSON conservés), un `.json` par collection + `<col>.indexes.json` + `manifest.json`, dans `SAUVEGARDE_BD_DIR` (défaut `C:\sauvegardeBD`), dossier `<dbName>_AAAA-MM-JJ_HH-mm-ss`. Importable dans MongoDB Compass. La restauration fait `dropDatabase` puis réinsère et recrée les index.
- Attention Turbopack/NFT : les accès `fs`/`path.join`/`path.resolve` à racine dynamique dans du code bundlé exigent `/*turbopackIgnore: true*/` sur l'argument, sinon « whole project traced ». `readline` et `fs.readFileSync` ont déclenché le warning malgré la marque dans certains contextes — en cas de doute, sortir le code dans un worker `scripts/*.cjs`.
- Test worker : `SAUVEGARDE_JOB='{"action":"backup","mongoUri":"...","dbName":"bd_x"}' node scripts/sauvegarde-bd-worker.cjs`.

# Facture Normalisée Électronique (FNE) — Checklist de mise en conformité

Document de travail pour raccorder un tenant Easy Medical à la plateforme FNE de la DGI (Côte d'Ivoire). Les démarches sont **à refaire par entreprise cliente** : chaque contribuable a sa propre inscription, sa clé API et son URL de production.

## 1. Prérequis juridique

- Le tenant doit être un **redevable de la FNE**. Les prestations médicales sont concernées.
- **Exception** : les délivrances **pharmacie** sont dispensées (LPF art. 145). Elles sont déjà exclues automatiquement de la file FNE dans Easy Medical (`Designationtypeacte = "PHARMACIE"` ou facture liée à une ordonnance `IDPRESCRIPTION`).

## 2. Démarches auprès de la DGI (par tenant)

| Étape | Action | Résultat |
|---|---|---|
| 1 | Créer un compte entreprise sur le **portail FNE** (`fne.dgi.gouv.ci`) | Accès à l'espace entreprise |
| 2 | S'inscrire à l'**environnement de test** (sandbox) | Identifiants sandbox |
| 3 | Récupérer le **guide d'intégration API** officiel auprès de la DGI | Spec exacte des champs |
| 4 | Déclarer les **points de vente** et **établissements** dans l'espace FNE | Codes `pointOfSale` / `establishment` |
| 5 | Développer et produire des **spécimens de factures** en sandbox | Factures de test conformes |
| 6 | Envoyer les spécimens à `support.fne@dgi.gouv.ci` | Validation technique DGI |
| 7 | Après validation : réception de l'**URL de production** propre au contribuable | `urlProduction` |
| 8 | Générer la **clé API** dans l'espace entreprise (onglet « Paramétrage ») | `apiToken` (jeton Bearer) |
| 9 | Acheter du **crédit de stickers** (~20 FCFA TTC par facture) | Solde consommé à chaque certification |

## 3. Paramétrage dans Easy Medical

1. **Super-admin** : cocher le module « Factures normalisées (FNE) » dans la fiche entreprise (licence).
2. **Admin / comptable tenant** → Comptabilité ou Facturation → *Factures normalisées (FNE)* → onglet **Paramètres** :
   - `Environnement` : `sandbox` pour les tests, `production` après validation DGI
   - `Clé API` (token Bearer)
   - `URL de production` (celle transmise par la DGI)
   - `Point de vente` et `Établissement` (codes déclarés)
   - `Code taxe par défaut` : `TVA` (18 %) si redevable au RNI, `TVAD` (0 %, exonération légale) sinon
3. **NCC des assurances/sociétés** : renseigner `Assurance.NCC` (8 caractères : 7 chiffres + 1 lettre majuscule) pour chaque société payeur — obligatoire pour les factures B2B. Sans NCC, la certification est bloquée avec un message explicite.
4. Vérifier que `Entreprise.NCC` (NCC du tenant) est renseigné.

## 4. Règles métier appliquées par le module

- Une facture entre dans la file dès qu'elle existe ; elle n'est **certifiable que lorsqu'elle est soldée** (reste réel = `Restapayer` − somme des encaissements de caisse).
- La certification est **irréversible et idempotente** : une facture certifiée ne peut plus l'être une seconde fois ; toute correction passe par un **avoir** (émis depuis l'onglet « Certifiées »).
- Le document remis au patient porte le **QR de vérification** et la référence officielle ; une facture non encore certifiée imprime la mention « en attente de certification » (tolérée par la DGI en cas de décalage/hors ligne).
- Chaque certification consomme **un sticker** : surveiller le solde affiché dans le module.

## 5. Adaptation technique restante (avant production)

- [ ] Recevoir la spec officielle → ajuster les noms de champs dans `lib/fne.ts` (`fneSignInvoice`, `fneRefundInvoice` — points d'adaptation marqués en commentaires)
- [ ] Vérifier le format exact du **token/lien QR** retourné par la DGI (utilisé par `FneQr` et l'impression)
- [ ] Confirmer le format de la réponse (référence, NCC émetteur, solde stickers)
- [ ] Tester un cycle complet en sandbox : certification → re-certification refusée → avoir → impression QR
- [ ] Basculer `environnement` sur `production` + renseigner le vrai token et l'URL du contribuable

## 6. Exploitation courante

- Certifier la file régulièrement (idéalement chaque jour) — onglet **« File de certification »**, unitaire ou par lot (≤ 50).
- Les erreurs DGI restent visibles dans l'onglet file (filtre « Erreurs ») et sont rejouables après correction.
- En cas de coupure réseau : la file fait tampon, les factures se certifient au retour — aucun envoi n'est perdu, aucun doublon de sticker.

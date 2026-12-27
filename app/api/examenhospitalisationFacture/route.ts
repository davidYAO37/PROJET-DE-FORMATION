import { NextRequest, NextResponse } from "next/server";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { ILignePrestation } from "@/models/lignePrestation";
import mongoose from "mongoose";
import { IAssurance } from "@/models/assurance";
import { IFacturation } from "@/models/Facturation";
import { IPatient } from "@/models/patient";
import { IConsultation } from "@/models/consultation";
import { IApporteur } from "@/models/Apporteur";
import { IPrescripteurExterne } from "@/models/PrescripteurExterne";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { affecterLitDepuisLignes, LitServiceError } from "@/lib/litService";
import { checkApporteurActif, extraireChampsProtegesApporteur, verifierModificationsLignesApporteur } from "@/lib/apporteurService";
import { requireSessionCaisse } from "@/lib/sessionCaisseService";
import { TYPE_EXAMEN_DIRECT, creerPassageExamenDirect, lierPrescripteurExterneApporteur } from "@/lib/examenDirect";
import { normalizeText } from "@/lib/searchText";

const READ_ROLES = ["admin", "medecin", "accueil", "caisse", "comptable", "biologiste", "infirmier"];
const WRITE_ROLES = ["admin", "medecin", "biologiste", "infirmier", "caisse"];

// Tous les montants doivent être des entiers
const toInt = (v: any) => Math.round(Number(v) || 0);

export async function GET(req: NextRequest) {
    try {
        const { context, response } = await withTenant(req, READ_ROLES);
        if (!context) return response;
        const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
        const { searchParams } = new URL(req.url);
        const CodePrestation = searchParams.get("CodePrestation");
        const typeActe = searchParams.get("typeActe");

        if (!CodePrestation || !typeActe) {
            return NextResponse.json(
                { error: "Paramètres manquants", message: "Code prestation et type acte requis" },
                { status: 400 }
            );
        }

        // Rechercher l'examen avec le code prestation et le type d'acte
        const examen = await ExamenHospitalisation.findOne({
            CodePrestation: CodePrestation,
            Designationtypeacte: typeActe
        }).lean();

        if (!examen) {
            return NextResponse.json(
                { error: "Examen introuvable" },
                { status: 404 }
            );
        }

        return NextResponse.json(examen);
    } catch (error) {
        return NextResponse.json(
            { error: "Erreur serveur", message: String(error) },
            { status: 500 }
        );
    }
}

// Utilitaire pour transformer différents formats d'ID en ObjectId
function toObjectId(value: any) {
    if (!value) return null;

    try {
        // Si c'est déjà un ObjectId
        if (value instanceof mongoose.Types.ObjectId) return value;

        // Si c'est une chaîne
        if (typeof value === 'string') {
            // Si la chaîne est vide ou ne contient que des espaces
            if (!value.trim()) return null;
            return new mongoose.Types.ObjectId(value);
        }

        // Si c'est un objet avec une propriété _id
        if (value._id) return toObjectId(value._id);

        // Si c'est un objet avec une propriété id
        if (value.id) return toObjectId(value.id);

        // Si c'est un objet avec une propriété $oid (format BSON)
        if (value.$oid) return new mongoose.Types.ObjectId(value.$oid);

        return null;
    } catch (error) {
        return null;
    }
}
// enregistrement ou modification de l'examen

export async function POST(req: NextRequest) {
    try {
        const { context, response } = await withTenant(req, WRITE_ROLES);
        if (!context) return response;
        const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
        const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");
        const Assurance = getTenantModel<IAssurance>(context.connection, "Assurance");
        const Facturation = getTenantModel<IFacturation>(context.connection, "Facturation");
        const Patient = getTenantModel<IPatient>(context.connection, "Patient");
        const Consultation = getTenantModel<IConsultation>(context.connection, "Consultation");
        const Apporteur = getTenantModel<IApporteur>(context.connection, "Apporteur");

        // Vérifier si l'entreprise travaille avec des apporteurs
        const apporteurActif = await checkApporteurActif(context.entrepriseId);

        const body = await req.json();
        const { header, lignes, Recupar } = body || {};

        // Sessions de caisse : un montant encaissé exige une session ouverte si le flag est actif
        let sessionCaisse: any = null;
        if (Number(header?.MontantRecu) > 0) {
            const { session, error: sessionError } = await requireSessionCaisse(context);
            if (sessionError) return sessionError;
            sessionCaisse = session;
        }
        const caissiereServeur = sessionCaisse?.caissiere || Recupar;

        // Validation du payload
        if (!header) {
            return NextResponse.json(
                { error: "En-tête manquant", message: "Les informations de l'examen sont requises" },
                { status: 400 }
            );
        }

        if (!Array.isArray(lignes)) {
            return NextResponse.json(
                { error: "Lignes invalides", message: "Les lignes de prestation doivent être un tableau" },
                { status: 400 }
            );
        }

        if (lignes.length === 0) {
            return NextResponse.json(
                { error: "Aucune ligne", message: "Au moins une ligne de prestation est requise" },
                { status: 400 }
            );
        }
        const currentDate = new Date();
        let assuranceName = header.Assurance || '';

        // Si un ID d'assurance est fourni mais pas de nom, récupérer le nom de l'assurance
        if (!assuranceName && header.IDASSURANCE) {
            try {
                const assurance = await Assurance.findById(header.IDASSURANCE);
                assuranceName = assurance?.designationassurance || '';
            } catch (error) {
                // Ignorer silencieusement : le nom restera vide
            }
        }

        // Récupérer les informations de la consultation si disponible
        let consultationData: any = {};
        if (header.CodePrestation) {
            consultationData = await Consultation.findOne({ CodePrestation: header.CodePrestation }).lean() || {};
        }

        // Normaliser le prescripteur : accepte un objet {nom, prenoms} ou un nom simple (médecin externe)
        const prescripteurInput = header.assuranceInfo?.medecinPrescripteur ?? header.medecinPrescripteur;
        const prescripteurNom = (
            typeof prescripteurInput === "string"
                ? prescripteurInput
                : [prescripteurInput?.nom, prescripteurInput?.prenoms].filter(Boolean).join(" ")
        ).trim() || consultationData.Medecin || "";

        // Prescripteur externe du registre : flag + id conservés, jamais payé
        const PrescripteurExterne = getTenantModel<IPrescripteurExterne>(context.connection, "PrescripteurExterne");
        const prescripteurIdInput = header.medecinPrescripteurId ?? header.assuranceInfo?.medecinPrescripteurId;
        let prescripteurExterne = Boolean(header.medecinPrescripteurExterne ?? header.assuranceInfo?.medecinPrescripteurExterne);
        let idPrescripteurExterne: mongoose.Types.ObjectId | null = null;
        if (mongoose.isValidObjectId(prescripteurIdInput)) {
            const prescripteur = await PrescripteurExterne.findOne({ _id: prescripteurIdInput, ...getTenantFilter(context) }).lean();
            if (prescripteur) {
                prescripteurExterne = true;
                idPrescripteurExterne = new mongoose.Types.ObjectId(String(prescripteur._id));
            }
        }

        // Préparer les données de l'examen avec les champs supplémentaires
        const examenData = {
            ...header,
            // Utiliser le médecin du formulaire, de l'assurance ou celui de la consultation
            NomMed: prescripteurNom,
            prescripteurExterne,
            idPrescripteurExterne,
            idMedecin: prescripteurNom ?
                (consultationData.IDMEDECIN ? new mongoose.Types.ObjectId(consultationData.IDMEDECIN) : null) : null,

            // Utiliser les informations patient de la consultation
            IdPatient: consultationData.IdPatient
                ? new mongoose.Types.ObjectId(consultationData.IdPatient)
                : (mongoose.isValidObjectId(header.IdPatient) ? new mongoose.Types.ObjectId(header.IdPatient) : null),
            PatientP: consultationData.PatientP || header.PatientP || "",
            Code_dossier: consultationData.Code_dossier || header.Code_dossier || "",

            // Ajouter le champ sexe depuis la consultation
            sexe: consultationData.Sexe || header.sexe || "",

            //StatutPrescription
            statutPrescriptionMedecin: header.Statutprescription || 3,

            // Informations de suivi
            SaisiPar: caissiereServeur,
            ...(sessionCaisse && { sessionCaisseId: String(sessionCaisse._id) }),

            // Date de prescription (uniquement à la création)
            ...(!header._id && { DatePres: currentDate }),

            // Informations d'assurance
            Assurance: assuranceName,
            ...(header.IDASSURANCE && {
                IDASSURANCE: new mongoose.Types.ObjectId(header.IDASSURANCE)
            }),
            ...(header.IDSOCIETEASSURANCE && {
                IDSOCIETEASSURANCE: new mongoose.Types.ObjectId(header.IDSOCIETEASSURANCE)
            }),
            ...(header.accepteSurplus !== undefined && {
                accepteSurplus: header.accepteSurplus
            }),
        };

        // Apporteur résolu avant toute écriture : il conditionne le taux et le verrouillage des lignes
        const apporteur = apporteurActif && header.apporteurId ? await Apporteur.findById(header.apporteurId).lean() : null;
        const contientActeApporteur = apporteurActif && lignes.some((l: any) => l.StatutApporteur === "OUI");
        if (contientActeApporteur && !apporteur) {
            return NextResponse.json({ error: "Un apporteur valide est obligatoire" }, { status: 400 });
        }

        // Pré-charger les lignes existantes : le taux déjà appliqué est conservé en modification
        const idsExistants = lignes
            .map((l: any) => l.IDLignePrestation)
            .filter((id: any) => typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id));
        const lignesExistantes: any[] = idsExistants.length
            ? await LignePrestation.find({ _id: { $in: idsExistants } }).lean()
            : [];
        const existanteParId = new Map(lignesExistantes.map((l: any) => [String(l._id), l]));

        // Un apporteur inactif n'est accepté que s'il est déjà celui de toutes les lignes existantes concernées
        if (apporteur && !apporteur.actif) {
            const concernees = lignesExistantes.filter((l: any) => l.acteApporteur === "OUI");
            if (!concernees.length || concernees.some((l: any) => String(l.idApporteur || "") !== String(apporteur._id))) {
                return NextResponse.json({ error: "Apporteur inactif", message: "Cet apporteur est inactif" }, { status: 400 });
            }
        }

        // Règle 3 : un apporteur qui fait office de prescripteur est enregistré/lié
        // comme prescripteur externe, sauf si le registre a déjà fixé l'id.
        if (apporteur && !idPrescripteurExterne && normalizeText(prescripteurNom) === normalizeText(apporteur.nom)) {
            const idLie = await lierPrescripteurExterneApporteur(context.connection, apporteur, context);
            if (idLie) {
                idPrescripteurExterne = idLie;
                prescripteurExterne = true;
                examenData.idPrescripteurExterne = idLie;
                examenData.prescripteurExterne = true;
            }
        }

        const tauxApporteurLigne = (l: any) => {
            const existante = l.IDLignePrestation ? existanteParId.get(String(l.IDLignePrestation)) : undefined;
            if (existante && String(existante.idApporteur || "") === String(apporteur?._id || "") && existante.tauxApporteur !== undefined && existante.tauxApporteur !== null) {
                return Number(existante.tauxApporteur);
            }
            return Number(apporteur?.taux || 0);
        };

        // Refuse la modification des actes déjà inclus dans un bordereau d'honoraires apporteur
        const refusApporteur = await verifierModificationsLignesApporteur(context.connection, lignes
            .filter((l: any) => l.IDLignePrestation)
            .map((l: any) => ({
                id: String(l.IDLignePrestation),
                doc: extraireChampsProtegesApporteur({
                    ...l,
                    prixTotal: toInt(l.PrixTotal),
                    acteApporteur: apporteurActif && l.StatutApporteur === "OUI" ? "OUI" : "NON",
                    idApporteur: apporteurActif && l.StatutApporteur === "OUI" ? apporteur?._id : undefined,
                    tauxApporteur: apporteurActif && l.StatutApporteur === "OUI" ? tauxApporteurLigne(l) : 0,
                    montantApporteur: apporteurActif && l.StatutApporteur === "OUI" ? toInt(Number(l.PrixTotal || 0) * tauxApporteurLigne(l) / 100) : 0,
                    actePayeCaisse: l.AFacturer && String(l.AFacturer).trim().toLowerCase() === 'payé' ? 'Payé' : 'Non Payé',
                }),
            })));
        if (refusApporteur) return refusApporteur;

        // Passage « examen direct » : sans CodePrestation, la visite d'examen
        // (0 F) est créée au vol ici — après toutes les validations pouvant
        // retourner une erreur avant écriture — puis supprimée si la suite
        // de l'enregistrement échoue.
        let visiteCreee: any = null;
        if (header.typePassage === TYPE_EXAMEN_DIRECT && !header.CodePrestation && !header._id) {
            const resultatVisite = await creerPassageExamenDirect(context.connection, context, {
                IdPatient: header.IdPatient,
                Recupar,
                assure: header.Assure === "NON ASSURE" ? "non" : header.Assure === "TARIF MUTUALISTE" ? "mutualiste" : "preferentiel",
                selectedAssurance: header.IDASSURANCE,
                taux: header.Taux,
                matricule: header.Numcarte,
                NumBon: header.NumBon,
                idSocieteAssurance: header.societeAssuranceId || header.IDSOCIETEASSURANCE,
                societePatient: header.SOCIETE_PATIENT,
                selectedMedecin: header.medecinPrescripteurExterne ? undefined : header.medecinPrescripteurId,
                prescripteurExterneId: header.medecinPrescripteurExterne ? header.medecinPrescripteurId : undefined,
                medecinExterne: header.medecinPrescripteurExterne && !header.medecinPrescripteurId ? prescripteurNom : undefined,
                apporteurPassageId: header.apporteurPassageId || header.apporteurId,
            });
            if ("erreur" in resultatVisite) {
                return NextResponse.json(
                    { error: resultatVisite.erreur.message },
                    { status: resultatVisite.erreur.statut }
                );
            }
            // Une visite du jour réutilisée (cree: false) n'appartient pas à
            // cette requête : ne jamais la supprimer en cas d'échec ultérieur.
            visiteCreee = resultatVisite.cree === false ? null : resultatVisite.consultation;
            header.CodePrestation = resultatVisite.consultation.CodePrestation;
            // La visite fraîchement créée fait office de consultation : IdPatient,
            // PatientP, Code_dossier, Sexe et IDMEDECIN se propagent à l'examen,
            // au reçu et aux lignes comme pour une prestation classique.
            consultationData = await Consultation.findOne({ CodePrestation: header.CodePrestation }).lean() || {};
            examenData.CodePrestation = header.CodePrestation;
            examenData.IdPatient = consultationData.IdPatient
                ? new mongoose.Types.ObjectId(consultationData.IdPatient)
                : examenData.IdPatient;
            examenData.PatientP = consultationData.PatientP || examenData.PatientP;
            examenData.Code_dossier = consultationData.Code_dossier || examenData.Code_dossier;
            examenData.sexe = consultationData.Sexe || examenData.sexe;
            examenData.idMedecin = prescripteurNom
                ? (consultationData.IDMEDECIN ? new mongoose.Types.ObjectId(consultationData.IDMEDECIN) : null)
                : null;
        }

        // Un reçu (Facturation) n'est créé que pour un versement réel :
        // montant encaissé > 0, ou nouvelles lignes réglées (y compris 0 F en tiers payant).
        const estLignePayee = (l: any) => l.AFacturer && String(l.AFacturer).trim().toLowerCase() === 'payé';
        const ligneDejaReglee = (l: any) => {
            const existante = l.IDLignePrestation ? existanteParId.get(String(l.IDLignePrestation)) : undefined;
            return !!(existante && (existante.idFacturation || existante.actePayeCaisse === 'Payé' || existante.statutPrescriptionMedecin === 3));
        };
        const lignesNouvellementPayees = (lignes as any[]).filter((l: any) => estLignePayee(l) && !ligneDejaReglee(l));
        const montantEncaisseServeur = toInt(header.MontantRecu);
        const doitCreerFacturation = montantEncaisseServeur > 0 || lignesNouvellementPayees.length > 0;

        // Création ou mise à jour de l'examen
        let factureSaved: any = null;
        let saved: any = null;
        const isUpdate = Boolean(header._id);
        let hospId: any = null;

        try {
            // Création ou mise à jour de l'examen
            if (isUpdate) {
                saved = await ExamenHospitalisation.findByIdAndUpdate(header._id, examenData, { new: true });
                if (!saved) {
                    return NextResponse.json(
                        { error: "Examen introuvable", message: "L'examen à mettre à jour n'existe pas" },
                        { status: 404 }
                    );
                }
            } else {
                // Pas d'upsert : un examen existant pour ce couple doit être
                // modifié via son _id, jamais écrasé par une création.
                const existant = await ExamenHospitalisation.findOne({
                    CodePrestation: header.CodePrestation,
                    Designationtypeacte: header.Designationtypeacte,
                }).lean();
                if (existant) {
                    return NextResponse.json(
                        {
                            error: "EXAMEN_EXISTANT",
                            message: `Un examen ${header.Designationtypeacte} existe déjà pour la prestation ${header.CodePrestation}. Rechargez la fiche pour le modifier.`,
                        },
                        { status: 409 }
                    );
                }
                saved = await ExamenHospitalisation.create(examenData);
            }

            hospId = saved._id;

            // Une ligne dont l'acte est lié à une chambre transforme l'enregistrement
            // en véritable admission : le lit est requis et réservé sur le séjour.
            await affecterLitDepuisLignes(context.connection, {
                lignes,
                hospitalisationId: String(hospId),
                chambreId: header.chambreId,
                auteurId: context.userObjectId,
            });

            // Le reçu (Facturation) porte les montants des lignes réglées dans CE versement,
            // pas le total du séjour : la somme des reçus égale la facture (bordereau exact).
            if (doitCreerFacturation) {
                const sommeNouvelles = (f: (l: any) => number) =>
                    lignesNouvellementPayees.reduce((s: number, l: any) => s + f(l), 0);
                const surplusNouveau = sommeNouvelles((l: any) => toInt(l.Reliquat) + toInt(l.TotalRelicatCoefAssur));
                const partPatientNouvelle = sommeNouvelles(
                    (l: any) => toInt(l.Reliquat) + toInt(l.TotalRelicatCoefAssur) + toInt(l.PartAssure)
                );

                const factData: any = {
                    CodePrestation: header.CodePrestation || "",
                    NomMed: prescripteurNom || "Non renseigné",
                    prescripteurExterne,
                    idPrescripteurExterne,
                    PatientP: consultationData.PatientP || header.PatientP || "Non renseigné",
                    Code_dossier: consultationData.Code_dossier || header.Code_dossier || "",
                    DatePres: header.DatePres ? new Date(header.DatePres) : currentDate,
                    SaisiPar: caissiereServeur || header.SaisiPar || "",
                    Rclinique: header.Rclinique || "",
                    Montanttotal: sommeNouvelles((l: any) => toInt(l.PrixTotal)),
                    MontantRecu: montantEncaisseServeur,
                    Restapayer: header.Restapayer ?? Math.max(0, (header.TotalapayerPatient || 0) - montantEncaisseServeur),
                    // Un reçu de solde sans nouvelle ligne réglée porte le montant réglé
                    TotalapayerPatient: lignesNouvellementPayees.length > 0 ? partPatientNouvelle : montantEncaisseServeur,
                    PartAssuranceP: sommeNouvelles((l: any) => toInt(l.PartAssurance)),
                    // Accord partiel : la part réellement accordée couverte par ce reçu
                    // (versements partiels : seule la part des lignes réglées ici est portée).
                    PartAssuranceAccordee: header.MontantAccordeAssurance !== undefined && header.MontantAccordeAssurance !== null
                        ? sommeNouvelles((l: any) => toInt(l.PartAssurance))
                        : undefined,
                    Partassure: sommeNouvelles((l: any) => toInt(l.PartAssure)),
                    Taux: header.Taux || 0,
                    NumBon: header.NumBon || "",
                    reduction: header.reduction || 0,
                    MotifRemise: header.MotifRemise || "",
                    tauxreduction: header.tauxreduction || 0,
                    TotaleTaxe: sommeNouvelles((l: any) => toInt(l.TAXE)),
                    Caissiere: caissiereServeur || header.SaisiPar || "",
                    ...(sessionCaisse && { sessionCaisseId: String(sessionCaisse._id) }),
                    IdPatient: header.IdPatient || header.IdPatient || undefined,
                    Numcarte: header.Numcarte || "",
                    IDTYPE_ACTE: header.IDTYPE_ACTE || undefined,
                    Entrele: header.Entrele ? new Date(header.Entrele) : undefined,
                    SortieLe: header.SortieLe ? new Date(header.SortieLe) : undefined,
                    nombreDeJours: header.nombreDeJours || 0,
                    Designationtypeacte: header.Designationtypeacte || header.typeacte || "",
                    Assure: typeof header.Assure === 'boolean' ? (header.Assure ? 'Oui' : 'Non') : header.Assure || '',
                    Payeoupas: header.Payeoupas ?? false,
                    StatutLaboratoire: header.StatutLaboratoire || 1,
                    TotalReliquatPatient: surplusNouveau,
                    statutPrescriptionMedecin: header.statutPrescriptionMedecin || 3,
                    StatutPaiement: header.StatutPaiement || "Facture Payée",
                    CompteClient: header.CompteClient || false,
                    CautionPatient: header.CautionPatient || 0,
                    Modepaiement: header.Modepaiement || "",
                    IDMEDECIN: header.IDMEDECIN || undefined,
                    idMedecinAnesthesiste: header.IDMEDECIN_ANESTHESISTE ? new mongoose.Types.ObjectId(header.IDMEDECIN_ANESTHESISTE) : undefined,
                    MontantMedecin: header.MontantMedecin || 0,
                    DateFacturation: currentDate,
                    Heure_Facturation: new Date().toLocaleTimeString("fr-FR"),
                    idHospitalisation: hospId,
                };

                factureSaved = await Facturation.create(factData);
            }
        } catch (err) {
            // La visite d'examen créée au vol par cette requête ne doit pas
            // rester orpheline quand l'examen, le lit ou le reçu échoue.
            if (visiteCreee?._id) {
                await Consultation.deleteOne({ _id: visiteCreee._id });
            }
            if (err instanceof LitServiceError) {
                return NextResponse.json(
                    { error: "Lit", message: err.message },
                    { status: err.status }
                );
            }
            return NextResponse.json(
                { error: "Erreur création facture", message: String(err) },
                { status: 500 }
            );
        }

        // Récupérer l'IdPatient depuis la consultation s'il n'est pas fourni
        let patientId = header.IdPatient;
        if (!patientId && header.CodePrestation) {
            const consultation: any = await Consultation.findOne({ CodePrestation: header.CodePrestation }).lean();
            if (consultation) {
                patientId = consultation.IdPatient || consultation.IdPatient;
            }
        }

        // Gestion de la caution du patient : déduire directement le montant reçu du compte provision
        // (uniquement quand ce versement produit un reçu — jamais sur une simple modification)
        if (header.Modepaiement === "Caution" && doitCreerFacturation && (header.IdPatient || patientId)) {
            const patientIdCaution = header.IdPatient || patientId;
            const patientCaution = await Patient.findById(
                typeof patientIdCaution === "string" ? new mongoose.Types.ObjectId(patientIdCaution) : patientIdCaution
            );
            if (patientCaution) {
                const montantCaution = Number(header.MontantRecu || header.CautionPatient || header.TotalapayerPatient || 0);
                const provisionActuelle = Number(patientCaution.ProvisionClient) || 0;
                const depenseActuelle = Number(patientCaution.DepenseProvision) || 0;
                patientCaution.ProvisionClient = provisionActuelle - montantCaution;
                patientCaution.DepenseProvision = depenseActuelle + montantCaution;
                await patientCaution.save();
            }
        }

        // Mise à jour ou insertion des lignes de prestation
        const results = await Promise.allSettled(
            lignes.map(async (l: any, index: number) => {
                try {
                    // Vérifier que IdPatient est fourni
                    if (!patientId && !l.IdPatient) {
                        throw new Error("IdPatient est requis pour la ligne de prestation");
                    }

                    const doc: any = {
                        ...l,
                        CodePrestation: header.CodePrestation,
                        idHospitalisation: hospId,
                        IdPatient: patientId || l.IdPatient,
                        qte: l.QteP || 1,
                        dateLignePrestation: l.DATE ? new Date(l.DATE) : new Date(),
                        prix: toInt(l.Prixunitaire),
                        prixTotal: toInt(l.PrixTotal),
                        partAssurance: toInt(l.PartAssurance),
                        partAssure: toInt(l.PartAssure),
                        tauxAssurance: header.Taux || 0,
                        prestation: l.Acte || "",
                        coefficientActe: l.Coefficient || 1,
                        lettreCle: l.Lettre_Cle || "",
                        idActe: l.IDACTE,
                        prixClinique: toInt(l.Accepter),
                        reliquatPatient: toInt(l.Reliquat),
                        montantMedecinExecutant: toInt(l.Montant_MedExecutant),
                        numMedecinExecutant: (l.StatutMedecinActe === "OUI" && header.medecinId) ? header.medecinId : "",
                        acteMedecin: l.StatutMedecinActe === "OUI" ? "OUI" : "NON",
                        acteApporteur: apporteurActif && l.StatutApporteur === "OUI" ? "OUI" : "NON",
                        idApporteur: apporteurActif && l.StatutApporteur === "OUI" ? apporteur?._id : undefined,
                        tauxApporteur: apporteurActif && l.StatutApporteur === "OUI" ? tauxApporteurLigne(l) : 0,
                        montantApporteur: apporteurActif && l.StatutApporteur === "OUI" ? toInt(Number(l.PrixTotal || 0) * tauxApporteurLigne(l) / 100) : 0,
                        totalCoefficient: toInt(l.TotalRelicatCoefAssur),
                        reliquatCoefAssurance: toInt(l.Coef_ASSUR),
                        exclusionActe: l.Exclusion || "Accepter",
                        coefficientAssur: l.COEFFICIENT_ASSURANCE || 0,
                        tarifAssurance: toInt(l.TARIF_ASSURANCE),
                        totalSurplus: toInt((l.Reliquat || 0) + (l.TotalRelicatCoefAssur || 0)),
                        montantTotalAPayer: toInt((l.Reliquat || 0) + (l.TotalRelicatCoefAssur || 0) + (l.PartAssure || 0)),
                        prixAccepte: toInt(l.Accepter),
                        prixRefuse: toInt(l.Refuser),
                        statutPrescriptionMedecin: l.Statutprescription || 2,
                        coefficientClinique: l.CoefClinique || l.Coefficient || 1,
                        taxe: toInt(l.TAXE),
                        Assurance: header.Assurance || "",
                        medecinPrescripteur: prescripteurNom,
                        prescripteurExterne,
                        idPrescripteurExterne,
                        SOCIETE_PATIENT: header.assuranceInfo?.societePatient || header.SOCIETE_PATIENT || "",
                        Code_dossier: consultationData.Code_dossier || header.Code_dossier || "",

                        // Ajouter le champ sexe depuis la consultation
                        sexe: consultationData.Sexe || "",
                    };

                    // Ajouter idTypeActe et idFamille si fournis
                    if (l.IDTYPE && l.IDTYPE.trim() !== "") doc.idTypeActe = l.IDTYPE;
                    if (l.IDFAMILLE && l.IDFAMILLE.trim() !== "") doc.idFamilleActeBiologie = l.IDFAMILLE;

                    // Gestion paiement / facturation
                    /* const isPaid = (l.AFacturer && String(l.AFacturer).toLowerCase().includes('payé')) || (l.Statutprescription === 3) || (l.payé === true);
                    if (isPaid) {
                        if (factureSaved && factureSaved._id) doc.idFacturation = factureSaved._id; */
                    const isPaid = estLignePayee(l);
                    if (isPaid) {
                        doc.statutPrescriptionMedecin = 3;
                        doc.actePayeCaisse = 'Payé';
                        const existante = l.IDLignePrestation ? existanteParId.get(String(l.IDLignePrestation)) : undefined;
                        if (ligneDejaReglee(l)) {
                            // La ligne garde son reçu d'origine : jamais déplacée vers le nouveau reçu
                            doc.idFacturation = existante?.idFacturation;
                            doc.datePaiementCaisse = existante?.datePaiementCaisse;
                            doc.heurePaiement = existante?.heurePaiement || '';
                            doc.payePar = existante?.payePar || '';
                        } else if (factureSaved && factureSaved._id) {
                            doc.idFacturation = factureSaved._id;
                            doc.datePaiementCaisse = l.datePaiementCaisse ? new Date(l.datePaiementCaisse) : new Date();
                            doc.heurePaiement = l.heurePaiement || new Date().toLocaleTimeString('fr-FR');
                            doc.payePar = l.payePar || Recupar || '';
                        }
                    } else {
                        // Ligne non payée : forcer statutPrescriptionMedecin = 1 et actePayeCaisse = 'Non Payé'
                        doc.idFacturation = undefined;
                        doc.datePaiementCaisse = undefined;
                        doc.heurePaiement = '';
                        doc.payePar = '';
                        doc.statutPrescriptionMedecin = 1; // Forcé à 1 pour les lignes non payées
                        doc.actePayeCaisse = 'Non Payé'; // Forcé à 'Non Payé' pour les lignes non payées
                    }

                    let result: any;
                    const isValidObjectId = l.IDLignePrestation && l.IDLignePrestation.length === 24 && /^[0-9a-fA-F]{24}$/.test(l.IDLignePrestation);

                    if (isValidObjectId) {
                        result = await LignePrestation.findByIdAndUpdate(l.IDLignePrestation, doc, { new: true });
                        if (!result) {
                            result = await LignePrestation.create(doc);
                        }
                    } else {
                        result = await LignePrestation.create(doc);
                    }
                    return result;
                } catch (error: any) {
                    console.error(`❌ Erreur ligne ${index + 1}:`, error.message);
                    throw error;
                }
            })
        );

        // Vérifier les échecs
        const failures = results.filter((r) => r.status === "rejected");
        if (failures.length > 0) {
            const errorDetails = failures.map((f: any, idx) => {
                const reason = f.reason;
                return {
                    ligne: idx + 1,
                    message: reason?.message || "Erreur inconnue",
                    code: reason?.code,
                    name: reason?.name
                };
            });

            return NextResponse.json(
                {
                    error: "Erreur partielle",
                    message: `${failures.length} ligne(s) n'ont pas pu être enregistrées`,
                    details: errorDetails,
                    successCount: results.filter(r => r.status === "fulfilled").length,
                    totalCount: lignes.length
                },
                { status: 207 }
            );
        }

        // Tout est bon -> retourner le succès
        return NextResponse.json({
            success: true,
            message: isUpdate ? "Examen mis à jour avec succès" : "Examen créé avec succès",
            id: hospId,
            factureId: factureSaved?._id?.toString() || "",
            codePrestation: header.CodePrestation || "",
            lignesCount: lignes.length,
        });
    } catch (e: any) {
        return NextResponse.json(
            {
                error: "Erreur serveur",
                message: e.message || "Une erreur est survenue lors de l'enregistrement",
            },
            { status: 500 }
        );
    }
}
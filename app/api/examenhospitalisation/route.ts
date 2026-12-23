import { NextRequest, NextResponse } from "next/server";
import { getTenantFilter, withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { ILignePrestation } from "@/models/lignePrestation";
import { IAssurance } from "@/models/assurance";
import { IConsultation } from "@/models/consultation";
import { IChambre } from "@/models/chambre";
import { IPrescripteurExterne } from "@/models/PrescripteurExterne";
import { IApporteur } from "@/models/Apporteur";
import "@/models/entreprise";
import { affecterLitDepuisLignes, LitServiceError } from "@/lib/litService";
import { checkApporteurActif, extraireChampsProtegesApporteur, verifierModificationsLignesApporteur } from "@/lib/apporteurService";
import { TYPE_EXAMEN_DIRECT, creerPassageExamenDirect, lierPrescripteurExterneApporteur } from "@/lib/examenDirect";
import { normalizeText } from "@/lib/searchText";
import mongoose from "mongoose";

const ROLES = ["admin", "medecin", "accueil"];

// Tous les montants doivent être des entiers
const toInt = (v: any) => Math.round(Number(v) || 0);

export async function GET(req: NextRequest) {
    const { context, response } = await withTenant(req, ROLES);
    if (!context) return response;
    const { connection } = context;

    try {
        const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(connection, "ExamenHospitalisation");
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
        console.error("Erreur GET examenhospitalisation:", error);
        return NextResponse.json(
            { error: "Erreur serveur", message: String(error) },
            { status: 500 }
        );
    }
}
// enregistrement ou modification de l'examen

export async function POST(req: NextRequest) {
    const { context, response: tenantErrorResponse } = await withTenant(req, ROLES);
    if (!context) return tenantErrorResponse;
    const { connection } = context;
    // Visite « examen direct » créée au vol par cette requête : visible par le
    // catch externe pour ne pas laisser de passage orphelin après un échec.
    let visiteCreee: any = null;

    try {
        const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(connection, "ExamenHospitalisation");
        const LignePrestation = getTenantModel<ILignePrestation>(connection, "LignePrestation");
        const Assurance = getTenantModel<IAssurance>(connection, "Assurance");
        const Consultation = getTenantModel<IConsultation>(connection, "Consultation");
        const Apporteur = getTenantModel<IApporteur>(connection, "Apporteur");
        const Chambre = getTenantModel<IChambre>(connection, "Chambre"); // enregistre le modèle pour les populations

        // Vérifier si l'entreprise travaille avec des apporteurs
        const apporteurActif = await checkApporteurActif(context.entrepriseId);

        const body = await req.json();
        const { header, lignes, Recupar } = body || {};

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

        // SI COMBO_Bilan_société..ValeurAffichée<>"" ALORS ... SINON ... FIN
        const hasSocietePartenaire = Boolean(header.IDSOCIETEPARTENAIRE);

        // Destination imposée par l'interrupteur caisse/laboratoire ;
        // si non fournie, on conserve la logique historique basée sur la société partenaire.
        const statutPrescription = header.Statutprescription !== undefined
            ? Number(header.Statutprescription)
            : (hasSocietePartenaire ? 1 : 2);
        const statutLaboratoire = header.StatutLaboratoire !== undefined
            ? Number(header.StatutLaboratoire)
            : (hasSocietePartenaire ? 1 : undefined);

        // Normaliser le prescripteur : accepte un objet {nom, prenoms} ou un nom simple (médecin externe)
        const prescripteurInput = header.assuranceInfo?.medecinPrescripteur ?? header.medecinPrescripteur;
        const prescripteurNom = (
            typeof prescripteurInput === "string"
                ? prescripteurInput
                : [prescripteurInput?.nom, prescripteurInput?.prenoms].filter(Boolean).join(" ")
        ).trim() || consultationData.Medecin || "";

        // Prescripteur externe du registre : flag + id conservés, jamais payé
        const PrescripteurExterne = getTenantModel<IPrescripteurExterne>(connection, "PrescripteurExterne");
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
            Code_dossier: consultationData.Code_dossier || header.Code_dossier || undefined,

            // Ajouter le champ sexe depuis la consultation
            sexe: consultationData.Sexe || header.sexe || "",

            // Statut prescription / laboratoire (interrupteur caisse/labo ou fallback partenaire)
            statutPrescriptionMedecin: statutPrescription,
            ...(statutLaboratoire !== undefined && { StatutLaboratoire: statutLaboratoire }),
            IDSOCIETEPARTENAIRE: hasSocietePartenaire
                ? new mongoose.Types.ObjectId(header.IDSOCIETEPARTENAIRE)
                : null,
            PartenaireBilan: hasSocietePartenaire ? (header.PartenaireBilan || "") : "",

            // Informations de suivi
            SaisiPar: Recupar,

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
            accepteSurplus: header.accepteSurplus,
        };

        // Apporteur de la fiche ou du passage « examen direct » : il peut
        // faire office de prescripteur (règle 3 ci-dessous).
        const apporteur = apporteurActif && (header.apporteurId || header.apporteurPassageId)
            ? await Apporteur.findById(header.apporteurId || header.apporteurPassageId).lean()
            : null;

        // Règle 3 : un apporteur qui fait office de prescripteur est enregistré/lié
        // comme prescripteur externe, sauf si le registre a déjà fixé l'id.
        if (apporteur && !idPrescripteurExterne && normalizeText(prescripteurNom) === normalizeText(apporteur.nom)) {
            const idLie = await lierPrescripteurExterneApporteur(connection, apporteur, context);
            if (idLie) {
                idPrescripteurExterne = idLie;
                prescripteurExterne = true;
                examenData.idPrescripteurExterne = idLie;
                examenData.prescripteurExterne = true;
            }
        }

        // Refuse la modification des actes déjà inclus dans un bordereau d'honoraires apporteur
        const refusApporteur = await verifierModificationsLignesApporteur(connection, lignes
            .filter((l: any) => l.IDLignePrestation)
            .map((l: any) => ({
                id: String(l.IDLignePrestation),
                doc: extraireChampsProtegesApporteur({
                    ...l,
                    prixTotal: toInt(l.PrixTotal),
                    acteApporteur: apporteurActif && l.StatutApporteur === "OUI" ? "OUI" : "NON",
                }),
            })));
        if (refusApporteur) return refusApporteur;

        // Passage « examen direct » : sans CodePrestation, la visite d'examen
        // (0 F) est créée au vol ici — après toutes les validations pouvant
        // retourner une erreur avant écriture — puis supprimée si la suite
        // de l'enregistrement échoue.
        if (header.typePassage === TYPE_EXAMEN_DIRECT && !header.CodePrestation && !header._id) {
            const resultatVisite = await creerPassageExamenDirect(connection, context, {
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
            // PatientP, Code_dossier, Sexe et IDMEDECIN se propagent à l'examen
            // et aux lignes comme pour une prestation classique.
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

        // Création ou mise à jour de l'examen
        const isUpdate = Boolean(header._id);
        let saved;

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

        const hospId = saved._id;

        // Récupérer l'IdPatient depuis la consultation s'il n'est pas fourni
        let patientId = header.IdPatient;
        if (!patientId && header.CodePrestation) {
            const consultation: any = await Consultation.findOne({ CodePrestation: header.CodePrestation }).lean();
            if (consultation) {
                patientId = consultation.IdPatient || consultation.IdPatient;
            }
        }

        // Une ligne dont l'acte est lié à une chambre transforme l'enregistrement
        // en véritable admission : le lit est requis et réservé sur le séjour.
        try {
            await affecterLitDepuisLignes(connection, {
                lignes,
                hospitalisationId: String(hospId),
                chambreId: header.chambreId,
                auteurId: context.userObjectId,
            });
        } catch (e) {
            // La visite d'examen créée au vol par cette requête ne doit pas
            // rester orpheline quand l'affectation du lit échoue.
            if (visiteCreee?._id) {
                await Consultation.deleteOne({ _id: visiteCreee._id });
            }
            if (e instanceof LitServiceError) {
                return NextResponse.json({ error: "Lit", message: e.message }, { status: e.status });
            }
            throw e;
        }

        // Code dossier de référence pour les lignes : toujours celui du patient
        let codeDossier = consultationData.Code_dossier || header.Code_dossier || "";
        if (!codeDossier && patientId) {
            const Patient = getTenantModel<any>(connection, "Patient");
            const patientDoc = await Patient.findById(patientId).lean();
            codeDossier = patientDoc?.Code_dossier || "";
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
                        totalCoefficient: toInt(l.TotalRelicatCoefAssur),
                        reliquatCoefAssurance: toInt(l.Coef_ASSUR),
                        exclusionActe: l.Exclusion || "Accepter",
                        coefficientAssur: l.COEFFICIENT_ASSURANCE || 0,
                        tarifAssurance: toInt(l.TARIF_ASSURANCE),
                        totalSurplus: toInt((l.Reliquat || 0) + (l.TotalRelicatCoefAssur || 0)),
                        montantTotalAPayer: toInt((l.Reliquat || 0) + (l.TotalRelicatCoefAssur || 0) + (l.PartAssure || 0)),
                        prixAccepte: toInt(l.Accepter),
                        prixRefuse: toInt(l.Refuser),
                        statutPrescriptionMedecin: l.Statutprescription !== undefined
                            ? Number(l.Statutprescription)
                            : (hasSocietePartenaire ? 1 : 2),
                        coefficientClinique: l.CoefClinique || l.Coefficient || 1,
                        taxe: toInt(l.TAXE),
                        Assurance: header.Assurance || "",
                        medecinPrescripteur: prescripteurNom,
                        prescripteurExterne,
                        idPrescripteurExterne,
                        Code_dossier: codeDossier,
                        SOCIETE_PATIENT: header.assuranceInfo?.societePatient || header.SOCIETE_PATIENT || "",
                        IDSOCIETEPARTENAIRE: saved.IDSOCIETEPARTENAIRE || null,

                        // Ajouter le champ sexe depuis la consultation
                        sexe: consultationData.Sexe || "",

                        // Ajouter les statuts pour anesthésiste et aide opératoire
                        StatutMedecinAnesthesiste: l.StatutMedecinAnesthesiste || "NON",
                        StatutMedecinAideOperatoire: l.StatutMedecinAideOperatoire || "NON",
                    };

                    // Ajouter idTypeActe uniquement s'il est valide
                    if (l.IDTYPE && l.IDTYPE.trim() !== "") {
                        doc.idTypeActe = l.IDTYPE;
                    }

                    // Ajouter idFamilleActeBiologie uniquement s'il est valide
                    if (l.IDFAMILLE && l.IDFAMILLE.trim() !== "") {
                        doc.idFamilleActeBiologie = l.IDFAMILLE;
                    }

                    let result;
                    // Vérifier si l'ID est un ObjectId MongoDB valide (24 caractères hexadécimaux)
                    const isValidObjectId = l.IDLignePrestation &&
                        l.IDLignePrestation.length === 24 &&
                        /^[0-9a-fA-F]{24}$/.test(l.IDLignePrestation);
                    if (isValidObjectId) {
                        result = await LignePrestation.findByIdAndUpdate(l.IDLignePrestation, doc, { new: true });
                        if (!result) {
                            // Si pas trouvé, créer une nouvelle ligne
                            result = await LignePrestation.create(doc);
                        }
                    } else {
                        // UUID ou ID invalide -> créer une nouvelle ligne
                        result = await LignePrestation.create(doc);
                    }
                    return result;
                } catch (error: any) {
                    throw error;
                }
            })
        );
        // Vérifier les échecs
        const failures = results.filter((r) => r.status === "rejected");
        if (failures.length > 0) {
            // Extraire les détails des erreurs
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
        return NextResponse.json({
            success: true,
            message: isUpdate ? "Examen mis à jour avec succès" : "Examen créé avec succès",
            id: hospId,
            codePrestation: header.CodePrestation || "",
            lignesCount: lignes.length,
        });
    } catch (e: any) {
        // La visite d'examen créée au vol par cette requête ne doit pas
        // rester orpheline quand l'enregistrement échoue ensuite.
        if (visiteCreee?._id) {
            try {
                await getTenantModel<IConsultation>(connection, "Consultation").deleteOne({ _id: visiteCreee._id });
            } catch { }
        }
        console.error("Erreur POST /api/examenhospitalisation:", e);
        return NextResponse.json(
            {
                error: "Erreur serveur",
                message: e.message || "Une erreur est survenue lors de l'enregistrement",
            },
            { status: 500 }
        );
    }
}



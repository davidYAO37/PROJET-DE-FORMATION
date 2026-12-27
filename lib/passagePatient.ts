import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { getTenantModel } from "@/lib/tenantModels";
import { getTenantFilter, type TenantContext } from "@/lib/withTenant";
import type { IConsultation } from "@/models/consultation";
import type { IExamenHospitalisation } from "@/models/examenHospit";

export const CODE_PASSAGE_EN_COURS = "PASSAGE_EN_COURS";
export const CODE_ACTE_FACTURABLE_15J = "ACTE_FACTURABLE_15J";
export const MOTIF_NOUVEAU_PASSAGE_MIN = 5;

export type PassageEnCours = {
    CodePrestation: string;
    consultation: any;
    source: "hospitalisation" | "jour";
};

// Un passage est OUVERT si le patient a une hospitalisation en cours (son
// CodePrestation fait foi) ou, à défaut, une consultation du jour non
// annulée. Tant qu'il est ouvert, rien ne doit générer un nouveau N° :
// tout s'ajoute sur le code existant (jour calendaire UTC = Africa/Abidjan).
export async function trouverPassageEnCours(
    connection: mongoose.Connection,
    context: TenantContext,
    patientId: unknown,
    date: Date = new Date()
): Promise<PassageEnCours | null> {
    if (!mongoose.isValidObjectId(patientId)) return null;
    const tenant = getTenantFilter(context);
    const oid = new mongoose.Types.ObjectId(String(patientId));
    const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(connection, "ExamenHospitalisation");
    const Consultation = getTenantModel<IConsultation>(connection, "Consultation");

    const hospit = await ExamenHospitalisation.findOne({
        ...tenant,
        IdPatient: oid,
        statutHospitalisation: "en_cours",
        CodePrestation: { $exists: true, $nin: ["", null] },
    }).sort({ _id: -1 }).lean<any>();
    if (hospit?.CodePrestation) {
        const consultation = await Consultation.findOne({
            ...tenant,
            CodePrestation: hospit.CodePrestation,
        }).lean<any>();
        if (consultation) {
            return { CodePrestation: hospit.CodePrestation, consultation, source: "hospitalisation" };
        }
    }

    const debutJour = new Date(date); debutJour.setUTCHours(0, 0, 0, 0);
    const finJour = new Date(date); finJour.setUTCHours(23, 59, 59, 999);
    const duJour = await Consultation.findOne({
        ...tenant,
        IdPatient: oid,
        Date_consulation: { $gte: debutJour, $lte: finJour },
        StatutAnnulation: { $ne: "validee" },
        CodePrestation: { $exists: true, $nin: ["", null] },
    }).sort({ _id: -1 }).lean<any>();
    if (duJour?.CodePrestation) {
        return { CodePrestation: duJour.CodePrestation, consultation: duJour, source: "jour" };
    }
    return null;
}

export function messagePassageEnCours(p: PassageEnCours): string {
    const c = p.consultation || {};
    const details = [c.designationC, c.Heure_Consultation].filter(Boolean).join(", ");
    const suffix = " Ajoutez l'examen ou l'ordonnance sur ce numéro depuis « Service Patient », ou créez un nouveau N° avec un motif.";
    if (p.source === "hospitalisation") {
        return `Ce patient est hospitalisé : N° ${p.CodePrestation} (${details}).${suffix}`;
    }
    return `Ce patient a déjà un passage en cours : N° ${p.CodePrestation} (${details}).${suffix}`;
}

export function passagePayload(p: PassageEnCours) {
    const c = p.consultation || {};
    return {
        CodePrestation: p.CodePrestation,
        consultationId: c._id,
        designation: c.designationC,
        medecin: c.Medecin,
        heure: c.Heure_Consultation,
        date: c.Date_consulation,
        source: p.source,
        facturee: (c.statutPrescriptionMedecin ?? 2) >= 3,
    };
}

export function reponsePassageEnCours(p: PassageEnCours) {
    return NextResponse.json(
        { error: messagePassageEnCours(p), code: CODE_PASSAGE_EN_COURS, passage: passagePayload(p) },
        { status: 409 }
    );
}

export function lireForcage(data: any): { force: boolean; motif: string; erreur?: string } {
    const force = data?.forcerNouveauPassage === true;
    const motif = String(data?.motifNouveauPassage || "").trim().slice(0, 200);
    if (force && motif.length < MOTIF_NOUVEAU_PASSAGE_MIN) {
        return { force, motif, erreur: `Un motif d'au moins ${MOTIF_NOUVEAU_PASSAGE_MIN} caractères est obligatoire pour créer un nouveau N°.` };
    }
    return { force, motif };
}

// Champs de traçabilité posés sur la consultation créée quand l'utilisateur
// force un nouveau N° malgré un passage ouvert.
export function champsForcage(forcage: { force: boolean; motif: string }, passage: PassageEnCours | null, par?: string) {
    if (!forcage.force || !passage) return {};
    return {
        nouveauPassageForce: true,
        motifNouveauPassage: forcage.motif,
        nouveauPassageForcePar: par || "",
        passagePrecedent: passage.CodePrestation,
    };
}

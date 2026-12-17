import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { ITypeActe } from "@/models/TypeActe";
import { IActeClinique } from "@/models/acteclinique";
import { normaliserLettresCles, reglePourActe, reglePourType } from "@/lib/typeActe";

const WRITE_ROLES = ["admin"];
const WRITE_OPTIONS = { actions: ["parametrage_actes_clinique"] };

// POST : paramétrage par défaut. Pour chaque type d'acte reconnu par les règles,
// attribue une lettre clé unique (ex. "ACC" pour les accouchements) et réécrit
// `lettreCle` des actes dont la désignation correspond, puis ajoute cette lettre
// aux LettresCles du type. La première règle gagne pour chaque acte.
export async function POST(req: NextRequest) {
    const { context, response } = await withTenant(req, WRITE_ROLES, WRITE_OPTIONS);
    if (!context) return response;
    const TypeActe = getTenantModel<ITypeActe>(context.connection, "TypeActe");
    const ActeClinique = getTenantModel<IActeClinique>(context.connection, "ActeClinique");
    try {
        const types = await TypeActe.find().lean();
        const actes = await ActeClinique.find({}, { designationacte: 1, lettreCle: 1 }).lean();

        // type d'acte -> lettre clé de la règle qui s'applique
        const cleParTypeId = new Map<string, string>();
        const typeParId = new Map<string, any>();
        for (const t of types) {
            const regle = reglePourType(t.Designation || "");
            if (regle) cleParTypeId.set(String(t._id), regle.cle);
            typeParId.set(String(t._id), t);
        }

        // Lettres clés couvertes par un type reconnu : un acte portant déjà
        // l'une de ces lettres est rattaché à ce type sans être réécrit.
        const cleVersTypeId = new Map<string, string>();
        for (const [typeId, cle] of cleParTypeId) {
            cleVersTypeId.set(cle, typeId);
        }

        let actesModifies = 0;
        const parType = new Map<string, { modifies: number; actes: string[] }>();
        for (const acte of actes) {
            const designation = acte.designationacte || "";
            const regle = reglePourActe(designation);
            if (!regle) continue;
            const typeId = cleVersTypeId.get(regle.cle);
            if (!typeId) continue;
            const cleActuelle = (acte.lettreCle || "").trim().toUpperCase();
            if (cleActuelle !== regle.cle) {
                await ActeClinique.updateOne({ _id: acte._id }, { $set: { lettreCle: regle.cle } });
                actesModifies++;
                const entree = parType.get(typeId) || { modifies: 0, actes: [] };
                entree.modifies++;
                if (entree.actes.length < 5) entree.actes.push(designation);
                parType.set(typeId, entree);
            }
        }

        // Ajouter la lettre clé de la règle aux LettresCles du type (union).
        const details: { _id: string; Designation: string; cle: string; lettresAjoutees: string[]; actesModifies: number; exemples: string[] }[] = [];
        for (const [typeId, cle] of cleParTypeId) {
            const type = typeParId.get(typeId);
            const existantes = normaliserLettresCles(type.LettresCles);
            if (existantes.includes(cle)) continue;
            await TypeActe.findByIdAndUpdate(typeId, { LettresCles: [...existantes, cle] });
            details.push({
                _id: typeId,
                Designation: type.Designation,
                cle,
                lettresAjoutees: [cle],
                actesModifies: parType.get(typeId)?.modifies || 0,
                exemples: parType.get(typeId)?.actes || [],
            });
        }

        return NextResponse.json({
            typesConcernes: cleParTypeId.size,
            typesModifies: details.length,
            actesModifies,
            details,
        });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

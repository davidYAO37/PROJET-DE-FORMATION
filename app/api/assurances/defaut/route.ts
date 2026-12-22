import { NextRequest, NextResponse } from "next/server";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { IAssurance } from "@/models/assurance";
import { IActeClinique } from "@/models/acteclinique";
import { ITarifAssurance } from "@/models/tarifassurance";
import { ASSURANCES_DEFAUT } from "@/lib/assuranceDefaut";
import { normalizeText } from "@/lib/searchText";
import { avecTenant } from "@/lib/securiteCorps";

const WRITE_ROLES = ["admin"];
// Accès alternatif : utilisateurs ayant l'action "parametrage_assurances"
const WRITE_OPTIONS = { actions: ["parametrage_assurances"] };

// POST : paramétrage par défaut des assurances.
// 1. Crée les assurances standard absentes (ASSURANCES_DEFAUT, liste relevée
//    en base) — match sur codeassurance ou désignation normalisée.
// 2. Pour chaque assurance, complète les tarifs manquants : un tarif par acte
//    initialisé avec les prix catalogue (prixMutuel / prixPreferentiel).
export async function POST(req: NextRequest) {
    const { context, response } = await withTenant(req, WRITE_ROLES, WRITE_OPTIONS);
    if (!context) return response;
    const Assurance = getTenantModel<IAssurance>(context.connection, "Assurance");
    const ActeClinique = getTenantModel<IActeClinique>(context.connection, "ActeClinique");
    const TarifAssurance = getTenantModel<ITarifAssurance>(context.connection, "TarifAssurance");
    try {
        let assurances = await Assurance.find().lean();
        const actes = await ActeClinique.find(
            {},
            { designationacte: 1, lettreCle: 1, coefficient: 1, prixMutuel: 1, prixPreferentiel: 1 }
        ).lean();

        const codesPresents = new Set(assurances.map((a: any) => String(a.codeassurance ?? "").trim()));
        const nomsPresents = new Set(assurances.map((a: any) => normalizeText(a.designationassurance)));
        const assurancesCreees: string[] = [];
        for (const def of ASSURANCES_DEFAUT) {
            if (codesPresents.has(def.codeassurance) || nomsPresents.has(normalizeText(def.designationassurance))) continue;
            const email = `infoassurance@${normalizeText(def.designationassurance).replace(/[^a-z0-9]/g, "")}.ci`;
            await Assurance.create(
                avecTenant(
                    {
                        designationassurance: def.designationassurance,
                        codeassurance: def.codeassurance,
                        telephone: "00000000",
                        email,
                        accepteSurplus: def.accepteSurplus ?? true,
                    },
                    context
                )
            );
            assurancesCreees.push(def.designationassurance);
        }
        if (assurancesCreees.length) assurances = await Assurance.find().lean();

        let tarifsCrees = 0;
        for (const assurance of assurances) {
            const existants = await TarifAssurance.find({ assurance: assurance._id }, { acteId: 1 }).lean();
            const idsExistants = new Set(existants.map((t: any) => String(t.acteId)));
            const nouveaux = actes
                .filter((a: any) => !idsExistants.has(String(a._id)))
                .map((a: any) =>
                    avecTenant(
                        {
                            acte: a.designationacte,
                            acteId: a._id,
                            lettreCle: a.lettreCle ?? "",
                            coefficient: a.coefficient ?? 0,
                            prixmutuel: a.prixMutuel ?? 0,
                            prixpreferenciel: a.prixPreferentiel ?? 0,
                            assurance: assurance._id,
                        },
                        context
                    )
                );
            if (!nouveaux.length) continue;
            try {
                const ins = await TarifAssurance.insertMany(nouveaux, { ordered: false });
                tarifsCrees += ins.length;
            } catch (err: any) {
                // Doublons éventuels (index unique assurance+acteId) : on compte les insérés
                tarifsCrees += err?.insertedDocs?.length ?? 0;
            }
        }

        return NextResponse.json({
            assurancesCreees,
            nbAssurances: assurances.length,
            tarifsCrees,
        });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Types } from "mongoose";
import { db } from "@/db/mongoConnect";
import { Entreprise } from "@/models/entreprise";
import { getTenantConnection } from "@/lib/tenantDb";
import { getLicenceStatus } from "@/lib/licence";
import { hasModuleAccess } from "@/lib/moduleAccess";
import { GESTION_MODULES, type GestionModule } from "@/lib/gestionCatalogue";
import { synchroniserRappels } from "@/lib/gestionRappelsService";

export const runtime = "nodejs";
export const maxDuration = 300;
export async function POST(req: NextRequest) {
  const secret = process.env.GESTION_CRON_SECRET;
  if (!secret || secret.length < 32) return NextResponse.json({ error: "Planificateur non configuré." }, { status: 503 });
  const fourni = req.headers.get("authorization")?.replace(/^Bearer /, "") || "";
  if (Buffer.byteLength(fourni) !== Buffer.byteLength(secret) || !timingSafeEqual(Buffer.from(fourni), Buffer.from(secret))) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  try {
    await db();
    const after = req.nextUrl.searchParams.get("after");
    if (after && !Types.ObjectId.isValid(after)) return NextResponse.json({ error: "Curseur invalide." }, { status: 400 });
    const entreprises = await Entreprise.find({ modules: { $in: Object.keys(GESTION_MODULES) }, ...(after ? { _id: { $gt: new Types.ObjectId(after) } } : {}) }).sort({ _id: 1 }).limit(1).lean();
    let traites = 0; let echecs = 0; let notifications = 0; let mails = 0;
    for (const entreprise of entreprises) {
      if (getLicenceStatus(entreprise as any).isBlocked) continue;
      try {
        const connexion = await getTenantConnection(String(entreprise._id));
        for (const module of Object.keys(GESTION_MODULES) as GestionModule[]) if (entreprise.modules?.includes(module) && hasModuleAccess(entreprise as any, module)) {
          const resultat = await synchroniserRappels(connexion, String(entreprise._id), module, true);
          notifications += resultat.notifications; mails += resultat.mails;
        }
        traites++;
      } catch { echecs++; }
    }
    return NextResponse.json({ traites, echecs, notifications, mails, nextAfter: entreprises.length === 1 ? String(entreprises.at(-1)!._id) : null });
  } catch { return NextResponse.json({ error: "Le traitement des rappels a échoué." }, { status: 500 }); }
}

import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import { IExamenHospitalisation } from "@/models/examenHospit";
import { ILignePrestation } from "@/models/lignePrestation";
import { IFacturation } from "@/models/Facturation";
import { IAssurance } from "@/models/assurance";
import { withTenant } from "@/lib/withTenant";
import { getTenantModel } from "@/lib/tenantModels";
import { extraireChampsProtegesApporteur, verifierModificationsLignesApporteur } from "@/lib/apporteurService";

const READ_ROLES = ["admin", "medecin", "accueil", "caisse", "comptable", "biologiste", "infirmier"];
const WRITE_ROLES = ["admin", "medecin", "biologiste", "infirmier", "caisse"];

// Fonction pour valider les ObjectIds
const isValidObjectId = (value: any): boolean => {
  if (!value) return false;
  if (typeof value !== 'string') return false;
  return mongoose.Types.ObjectId.isValid(value) && String(new mongoose.Types.ObjectId(value)) === value;
};

// Fonction pour nettoyer le payload et convertir les ObjectIds invalides
const cleanPayload = (payload: any): any => {
  const cleaned = { ...payload };

  // Liste des champs qui doivent être des ObjectIds
  const objectIdFields = [
    'IDASSURANCE',
    'IDSOCIETEASSURANCE',
    'IdPatient',
    'idMedecin',
    'idMedecinAnesthesiste',
    'IDSOCIETEPARTENAIRE',
    'IDCHAMBRE',
  ];

  objectIdFields.forEach((field) => {
    if (field in cleaned) {
      const value = cleaned[field];

      // Si la valeur est "RAS" ou autre string invalide, la supprimer
      if (value === "RAS" || value === "" || (typeof value === 'string' && !isValidObjectId(value))) {
        delete cleaned[field];
      }
      // Si c'est un ObjectId valide, le garder
      else if (typeof value === 'string' && isValidObjectId(value)) {
        cleaned[field] = new mongoose.Types.ObjectId(value);
      }
    }
  });

  return cleaned;
};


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

    const examen = await ExamenHospitalisation.findOne({
      CodePrestation: CodePrestation,
      Designationtypeacte: typeActe,
    }).lean();

    if (!examen) {
      return NextResponse.json({ error: "Examen introuvable" }, { status: 404 });
    }

    return NextResponse.json(examen);
  } catch (error: any) {
    console.error("Erreur GET examenhospitalisation:", error);
    return NextResponse.json({ error: "Erreur serveur", message: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { context, response } = await withTenant(req, WRITE_ROLES);
    if (!context) return response;
    const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
    const LignePrestation = getTenantModel<ILignePrestation>(context.connection, "LignePrestation");
    const Facturation = getTenantModel<IFacturation>(context.connection, "Facturation");
    const body = await req.json();
    const { header, lignes, Recupar } = body;

    if (!header || !Array.isArray(lignes) || lignes.length === 0) {
      return NextResponse.json(
        { error: "Payload invalide", message: "Header et lignes requis" },
        { status: 400 }
      );
    }

    // Nettoyer le header avant la mise à jour/création
    const cleanedHeader = cleanPayload(header);

    // Refuse la modification des actes déjà inclus dans un bordereau d'honoraires apporteur
    const refusApporteur = await verifierModificationsLignesApporteur(context.connection, lignes
      .filter((l: any) => l.IDLignePrestation)
      .map((l: any) => ({ id: String(l.IDLignePrestation), doc: extraireChampsProtegesApporteur(l) })));
    if (refusApporteur) return refusApporteur;

    let savedExamen;
    let examenCree = false;
    if (header._id) {
      savedExamen = await ExamenHospitalisation.findByIdAndUpdate(
        header._id,
        { ...cleanedHeader, updatedAt: new Date() },
        { new: true }
      );
      if (!savedExamen) throw new Error("Examen introuvable pour mise à jour");
    } else {
      const existant = await ExamenHospitalisation.findOne({
        CodePrestation: cleanedHeader.CodePrestation,
        Designationtypeacte: cleanedHeader.Designationtypeacte,
      }).lean();
      savedExamen = await ExamenHospitalisation.findOneAndUpdate(
        {
          CodePrestation: cleanedHeader.CodePrestation,
          Designationtypeacte: cleanedHeader.Designationtypeacte,
        },
        { ...cleanedHeader, updatedAt: new Date() },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      );
      examenCree = !existant;
    }

    const factData = {
      ...cleanedHeader,
      idHospitalisation: savedExamen._id,
      DateFacturation: new Date(),
      Heure_Facturation: new Date().toLocaleTimeString("fr-FR"),
      SaisiPar: Recupar,
    };

    const factureSaved = await Facturation.create(factData);
    const lignesCreees: string[] = [];

    try {
      // Enregistrement des lignes
      for (const l of lignes) {
        const ligneDoc = {
          ...l,
          idHospitalisation: savedExamen._id,
          idFacturation: factureSaved._id,
          dateLignePrestation: new Date(),
        };
        if (l.IDLignePrestation) {
          await LignePrestation.findByIdAndUpdate(l.IDLignePrestation, ligneDoc);
        } else {
          const created = await LignePrestation.create(ligneDoc);
          lignesCreees.push(String(created._id));
        }
      }
    } catch (err) {
      // Rollback manuel : supprimer les lignes créées, la facture et l'examen nouvellement créé
      await Promise.allSettled([
        lignesCreees.length > 0 ? LignePrestation.deleteMany({ _id: { $in: lignesCreees } }) : Promise.resolve(),
        Facturation.deleteOne({ _id: factureSaved._id }),
        examenCree ? ExamenHospitalisation.deleteOne({ _id: savedExamen._id }) : Promise.resolve(),
      ]);
      throw err;
    }

    return NextResponse.json({
      success: true,
      message: header._id ? "Examen mis à jour" : "Examen créé",
      id: savedExamen._id,
      lignesCount: lignes.length,
    });
  } catch (error: any) {
    console.error("Erreur POST /api/examenhospitalisationFacture:", error);
    return NextResponse.json(
      { error: "Erreur serveur", message: error.message || "Une erreur est survenue" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { context, response } = await withTenant(req, WRITE_ROLES);
    if (!context) return response;
    const ExamenHospitalisation = getTenantModel<IExamenHospitalisation>(context.connection, "ExamenHospitalisation");
    const { id } = await params;
    const body = await req.json();

    if (!id) {
      return NextResponse.json(
        { error: "ID manquant", message: "L'identifiant de l'examen est requis" },
        { status: 400 }
      );
    }

    // Vérifier que l'examen existe
    const existing = await ExamenHospitalisation.findById(id);
    if (!existing) {
      return NextResponse.json(
        { error: "Examen introuvable", message: "L'examen à mettre à jour n'existe pas" },
        { status: 404 }
      );
    }

    console.log("🔄 Mise à jour ExamenHospitalisation:", { id, bodyKeys: Object.keys(body) });

    // Nettoyer le payload pour éliminer les ObjectIds invalides
    const cleanedBody = cleanPayload(body);

    console.log("✨ Payload nettoyé:", { cleanedKeys: Object.keys(cleanedBody) });

    // Mettre à jour l'examen
    const updated = await ExamenHospitalisation.findByIdAndUpdate(
      id,
      { ...cleanedBody, updatedAt: new Date() },
      { new: true, runValidators: false }
    );

    if (!updated) {
      return NextResponse.json(
        { error: "Examen introuvable", message: "L'examen à mettre à jour n'existe pas après mise à jour" },
        { status: 404 }
      );
    }

    console.log("✅ Examen mis à jour avec succès:", updated._id);

    return NextResponse.json({
      success: true,
      message: "Examen mis à jour avec succès",
      id: updated._id,
      data: updated,
    });
  } catch (error: any) {
    console.error("Erreur PUT /api/examenhospitalisationFacture/[id]:", error);
    return NextResponse.json(
      { error: "Erreur serveur", message: error.message || "Une erreur est survenue lors de la mise à jour" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db/mongoConnect";
import { UserCollection } from "@/models/users.model";
import { requireAuth } from "@/lib/auth";

export const GET = async (req: NextRequest) => {
  try {
    const { user: currentUser, error } = await requireAuth(req, ["admin"], { actions: ["gestion_utilisateurs"] });
    if (error) return error;

    await db();

    // Un admin (non super) ne voit que les utilisateurs de sa propre entreprise
    const filter =
      currentUser!.type === "adminsuper"
        ? {}
        : { entrepriseId: currentUser!.entrepriseId };

    const userCount = await UserCollection.countDocuments(filter);
    const users = await UserCollection.find(filter, {
      _id: 1, nom: 1, prenom: 1, email: 1, type: 1, uid: 1, entrepriseId: 1,
      isLocked: 1, failedAttempts: 1, remainingAttempts: 1, lockedUntil: 1,
      permissions: 1
    }).lean();
    
    return NextResponse.json({
      message: "État de la collection users",
      userCount,
      users: users.map(u => ({
        _id: (u._id as any)?.toString() || "",
        nom: u.nom,
        prenom: u.prenom,
        email: u.email,
        type: u.type,
        uid: u.uid,
        entrepriseId: u.entrepriseId || "",
        isLocked: u.isLocked || false,
        failedAttempts: u.failedAttempts || 0,
        remainingAttempts: u.remainingAttempts || 4,
        lockedUntil: u.lockedUntil || null,
        permissions: u.permissions || null
      }))
    });
  } catch (error) {
    console.error("❌ Erreur:", error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
};

// Le bootstrap du super admin ne passe PAS par une route API : il se fait
// hors-ligne via `node check-users.js` (SUPER_ADMIN_PASSWORD obligatoire,
// aucune valeur par défaut). Une création de compte privilégié exposée en HTTP,
// même limitée à une base vide, serait exploitable pendant le déploiement.
export const POST = async () => {
  return NextResponse.json(
    {
      message:
        "La création du super administrateur se fait via le script check-users.js (SUPER_ADMIN_PASSWORD requis), pas par cette route.",
    },
    { status: 405 }
  );
};

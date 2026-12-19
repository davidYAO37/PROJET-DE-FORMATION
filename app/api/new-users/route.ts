import { db } from "@/db/mongoConnect";
import { UserCollection } from "@/models/users.model";
import { IMedecin } from "@/models/medecin";
import { Entreprise } from "@/models/entreprise";
import { NextRequest, NextResponse } from "next/server";
import { hashPassword, generateLocalUID } from "@/utils/auth";
import { requireAuth, getImpersonateEntrepriseId } from "@/lib/auth";
import { getTenantConnection } from "@/lib/tenantDb";
import { getTenantModel } from "@/lib/tenantModels";
import { sanitizePermissions } from "@/lib/permissions";

// Rôles métier créables par un admin de tenant. "adminsuper" est exclu : il
// ne peut être créé que par un adminsuper existant (ou via check-users.js).
const TYPES_TENANT = new Set([
  "admin", "accueil", "accueil-caisse", "biologiste", "caisse", "comptable",
  "facturation", "infirmier", "sagefemme", "medecin",
  "pharmacien", "radiologue", "technicienlabo",
]);

export const POST = async (req: NextRequest) => {
  try {
    const { user: currentUser, error } = await requireAuth(req, ["admin"], { actions: ["gestion_utilisateurs"] });
    if (error) return error;

    await db();
    const user = await req.json();

    const typeDemande = String(user?.type || "").trim();
    const estSuper = currentUser!.type === "adminsuper";
    const typeValide =
      typeDemande === "adminsuper" ? estSuper : TYPES_TENANT.has(typeDemande);
    if (!typeValide) {
      return NextResponse.json(
        { message: "Type d'utilisateur invalide ou non autorisé." },
        { status: 400 }
      );
    }
    if (!user.nom || !user.prenom || !user.email) {
      return NextResponse.json(
        { message: "Nom, prénom et email sont requis." },
        { status: 400 }
      );
    }

    const impersonatedEntrepriseId = await getImpersonateEntrepriseId(req);
    const requestedEntrepriseId = user.entrepriseId;
    const tenantEntrepriseId = currentUser!.type === "adminsuper"
      ? (impersonatedEntrepriseId || requestedEntrepriseId || currentUser!.entrepriseId)
      : currentUser!.entrepriseId;

    if (!tenantEntrepriseId) {
      return NextResponse.json({ message: "Aucune entreprise valide pour ce tenant." }, { status: 400 });
    }

    const entreprise = await Entreprise.findOne({
      _id: tenantEntrepriseId,
      isActive: true,
      statut: "active",
    }).select("_id modules").lean();

    if (!entreprise) {
      return NextResponse.json({ message: "L'entreprise sélectionnée est introuvable ou inactive." }, { status: 400 });
    }

    if (user.entrepriseId && String(user.entrepriseId) !== String(tenantEntrepriseId)) {
      return NextResponse.json({ message: "L'entreprise de l'utilisateur ne correspond pas au tenant courant." }, { status: 403 });
    }

    if (currentUser!.type !== "adminsuper") {
      user.entrepriseId = currentUser!.entrepriseId;
    } else {
      user.entrepriseId = tenantEntrepriseId;
    }

    // Vérifier si l'email existe déjà
    const exist = await UserCollection.findOne({ email: user.email });
    if (exist) {
      return NextResponse.json({ message: "Cet email est déjà enregistré" }, { status: 400 });
    }

    // Permissions personnalisées : limitées aux modules de licence du tenant.
    // admin/adminsuper gardent l'accès complet, pas besoin de stocker.
    const tenantModules = (entreprise as any).modules as string[] | undefined;
    const isPrivileged = typeDemande === "admin" || typeDemande === "adminsuper";
    const sanitizedPermissions = !isPrivileged
      ? sanitizePermissions(user.permissions, tenantModules)
      : null;
    if (user.permissions != null && !isPrivileged && !sanitizedPermissions) {
      return NextResponse.json({ message: "Permissions invalides." }, { status: 400 });
    }

    // Hasher le mot de passe et générer un UID local
    const hashedPassword = await hashPassword(user.password || user.email); // Utiliser l'email comme mot de passe par défaut
    const localUID = generateLocalUID();

    // Pick-list explicite : seuls ces champs sont écrits (jamais _id,
    // isLocked, uid, entrepriseId ou un type non validé venant du client).
    const newUser = new UserCollection({
      nom: user.nom,
      prenom: user.prenom,
      name: user.name,
      email: String(user.email).toLowerCase().trim(),
      type: typeDemande,
      entrepriseId: user.entrepriseId,
      permissions: sanitizedPermissions || { services: [], actions: [], customized: false },
      password: hashedPassword,
      uid: localUID,
      failedAttempts: 0,
      remainingAttempts: 4,
      isLocked: false,
    });
    await newUser.save();

    // Si l'utilisateur est un médecin ou radiologue, créer automatiquement son profil médecin
    if (typeDemande === "medecin" || typeDemande === "radiologue") {
      try {
        const tenantConnection = await getTenantConnection(user.entrepriseId);
        const Medecin = getTenantModel<IMedecin>(tenantConnection, "Medecin");
        const newMedecin = new Medecin({
          nom: user.nom,
          prenoms: user.prenom,
          EmailMed: user.email,
          entrepriseId: user.entrepriseId,
          userId: newUser._id,
          specialite: typeDemande === "radiologue" ? "Radiologie" : undefined
        });
        await newMedecin.save();
        console.log(`✅ Profil médecin créé automatiquement pour ${user.email}`);
      } catch (medecinError) {
        console.error("❌ Erreur lors de la création du profil médecin:", medecinError);
        // Ne pas bloquer la création de l'utilisateur si le profil médecin échoue
      }
    }

    return NextResponse.json({
      message: "Utilisateur ajouté avec succès",
      user: {
        nom: newUser.nom,
        prenom: newUser.prenom,
        email: newUser.email,
        type: newUser.type,
        uid: newUser.uid,
        permissions: newUser.permissions
      }
    }, { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ message: "Erreur serveur" }, { status: 500 });
  }
}

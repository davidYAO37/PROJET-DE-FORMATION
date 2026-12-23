import { UserCollection } from "@/models/users.model";
import { Entreprise } from "@/models/entreprise";
import { ROLE_ACTIONS, ROLE_SERVICES, sanitizePermissions } from "@/lib/permissions";
import {
  ServicePraticien,
  typeUtilisateurPraticien,
} from "@/lib/medecin";
import { hashPassword } from "@/utils/auth";

/**
 * Création/liaison du compte utilisateur d'une fiche Medecin (médecin,
 * infirmier ou sage-femme — collection unique des praticiens consultants).
 * Serveur uniquement : touche UserCollection et Entreprise (base partagée).
 */

async function modulesEntreprise(entrepriseId?: string): Promise<string[] | undefined> {
  if (!entrepriseId) return undefined;
  try {
    const entreprise = await Entreprise.findById(entrepriseId).select("modules").lean();
    return (entreprise as any)?.modules as string[] | undefined;
  } catch {
    return undefined;
  }
}

/**
 * Permissions d'un praticien non médecin qui consulte : il garde les services
 * de son rôle d'origine + le module "medecin" (écran d'attente des
 * consultations, appels salle d'attente, clôture via attenteMedecin).
 * Avec customized=true les listes stockées sont utilisées telles quelles :
 * les actions par défaut du rôle doivent donc être recopiées explicitement.
 */
export function permissionsPraticienConsultant(type: string, tenantModules?: string[] | null) {
  const services = Array.from(new Set([...(ROLE_SERVICES[type] || []), "medecin"]));
  const actions = [...(ROLE_ACTIONS[type] || [])];
  return sanitizePermissions({ services, actions, customized: true }, tenantModules);
}

/**
 * Ajoute le service "medecin" aux permissions d'un compte existant
 * infirmier/sage-femme afin qu'il accède à la consultation (écrans,
 * appels `peutService("medecin")`). Les droits existants sont préservés :
 * base = permissions personnalisées si définies, sinon valeurs du rôle.
 */
async function completerPermissionsConsultation(user: any, tenantModules?: string[] | null) {
  const type = String(user?.type || "");
  if (type !== "infirmier" && type !== "sagefemme") return;
  const actuelles = user.permissions;
  if (actuelles?.customized === true && (actuelles.services || []).includes("medecin")) return;
  const servicesBase = actuelles?.customized === true
    ? (actuelles.services || [])
    : (ROLE_SERVICES[type] || []);
  const actionsBase = actuelles?.customized === true
    ? (actuelles.actions || [])
    : (ROLE_ACTIONS[type] || []);
  const permissions = sanitizePermissions(
    {
      services: Array.from(new Set([...servicesBase, "medecin"])),
      actions: actionsBase,
      customized: true,
    },
    tenantModules
  );
  if (permissions) {
    await UserCollection.findByIdAndUpdate(user._id, { permissions });
  }
}

export interface ComptePraticienInput {
  medecinId: string;
  nom?: string;
  prenoms?: string;
  email?: string;
  service: ServicePraticien;
  specialite?: string;
  entrepriseId: string;
}

export interface ComptePraticienResultat {
  userId?: unknown;
  email?: string;
  defaultPassword?: string;
  message: string;
}

/**
 * Crée le compte utilisateur d'une fiche praticien ou lie un compte
 * existant de même email dans le tenant. Le `type` du compte dépend du
 * service (médecin → medecin/radiologue, sinon rôle d'origine). Lance une
 * erreur si l'uid `medecin_<id>` est déjà pris.
 */
export async function assurerComptePraticien(input: ComptePraticienInput): Promise<ComptePraticienResultat> {
  const email = (input.email || "").trim().toLowerCase();
  if (!email) {
    return { message: "Pas d'email : aucun compte utilisateur créé." };
  }

  const tenantModules = await modulesEntreprise(input.entrepriseId);
  const type = typeUtilisateurPraticien(input.service, input.specialite);

  const existingUser = await UserCollection.findOne({
    email,
    entrepriseId: input.entrepriseId,
  });
  if (existingUser) {
    await completerPermissionsConsultation(existingUser, tenantModules);
    return {
      userId: existingUser._id,
      email: existingUser.email,
      message: "Utilisateur existant lié au praticien",
    };
  }

  const existingUid = await UserCollection.findOne({ uid: `medecin_${input.medecinId}` });
  if (existingUid) {
    throw new Error("Un utilisateur avec cet identifiant existe déjà");
  }

  const defaultPassword = email;
  const hashedPassword = await hashPassword(defaultPassword);
  const permissions =
    type === "infirmier" || type === "sagefemme"
      ? permissionsPraticienConsultant(type, tenantModules)
      : null;

  const newUser = new UserCollection({
    nom: input.nom,
    prenom: input.prenoms,
    email,
    type,
    entrepriseId: input.entrepriseId,
    uid: `medecin_${input.medecinId}`,
    password: hashedPassword,
    ...(permissions ? { permissions } : {}),
  });
  await newUser.save();

  return {
    userId: newUser._id,
    email,
    defaultPassword,
    message: "Utilisateur créé et lié au praticien",
  };
}

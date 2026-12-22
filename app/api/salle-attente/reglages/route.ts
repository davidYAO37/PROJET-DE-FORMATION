import { NextRequest, NextResponse } from "next/server";
import { accesSalleAttente, erreurSalleAttente } from "@/lib/salleAttenteAcces";
import { getModels, lireReglages, reglagesPublics, modeAnnonce, ErreurSalleAttente } from "@/lib/salleAttenteService";
import { estServiceFile, estModeAnnonce, estGenreVoix, estElementAnnonce, ELEMENTS_ANNONCE, parametresVoix } from "@/lib/salleAttente";

function validerPostes(input: unknown) {
  if (!Array.isArray(input) || input.length > 50) throw new ErreurSalleAttente(400, "Liste de postes invalide (50 maximum).");
  return input.map((p: any) => {
    if (typeof p?.libelle !== "string" || !p.libelle.trim() || p.libelle.length > 100) throw new ErreurSalleAttente(400, "Libellé de poste invalide.");
    if (!estServiceFile(p?.service)) throw new ErreurSalleAttente(400, "Service de poste invalide.");
    return { libelle: p.libelle.trim(), service: p.service };
  });
}

function validerEcrans(input: unknown, existants: any[]) {
  if (!Array.isArray(input) || input.length > 20) throw new ErreurSalleAttente(400, "Liste d'écrans invalide (20 maximum).");
  return input.map((e: any) => {
    if (typeof e?.nom !== "string" || !e.nom.trim() || e.nom.length > 100) throw new ErreurSalleAttente(400, "Nom d'écran invalide.");
    const services = Array.isArray(e.services) ? e.services : [];
    if (services.length > 10 || services.some((s: unknown) => !estServiceFile(s))) throw new ErreurSalleAttente(400, "Services d'écran invalides.");
    const avant = e._id ? existants.find((x: any) => String(x._id) === String(e._id)) : null;
    return {
      ...(avant ? { _id: avant._id } : {}),
      nom: e.nom.trim(),
      services: [...new Set(services)],
      actif: e.actif !== false,
      // Le jeton n'est jamais modifié par cette route (régénération dédiée).
      jetonHash: avant?.jetonHash,
      jetonCreeLe: avant?.jetonCreeLe,
    };
  });
}

export async function GET(req: NextRequest) {
  const { acces, response } = await accesSalleAttente(req);
  if (!acces) return response;
  const reglages = await lireReglages(acces.context.connection, acces.context.entrepriseId!);
  return NextResponse.json({ data: reglagesPublics(reglages) });
}

export async function PUT(req: NextRequest) {
  const { acces, response } = await accesSalleAttente(req);
  if (!acces) return response;
  if (acces.user.type !== "admin" && acces.user.type !== "adminsuper") {
    return NextResponse.json({ error: "Paramétrage réservé à l'administrateur." }, { status: 403 });
  }
  try {
    const text = await req.text();
    if (text.length > 32000) throw new ErreurSalleAttente(413, "Requête trop volumineuse.");
    let body: any;
    try { body = JSON.parse(text); } catch { throw new ErreurSalleAttente(400, "Requête JSON invalide."); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new ErreurSalleAttente(400, "Requête invalide.");

    const { Reglages } = getModels(acces.context.connection);
    const entrepriseId = acces.context.entrepriseId!;
    const courant = await lireReglages(acces.context.connection, entrepriseId);

    const set: any = {};
    if (body.postes !== undefined) set.postes = validerPostes(body.postes);
    if (body.ecrans !== undefined) set.ecrans = validerEcrans(body.ecrans, courant?.ecrans || []);
    if (body.annonce !== undefined) {
      const a = body.annonce;
      if (typeof a !== "object" || a === null) throw new ErreurSalleAttente(400, "Annonce invalide.");
      const repetitions = Number(a.repetitions);
      if (!Number.isInteger(repetitions) || repetitions < 1 || repetitions > 3) throw new ErreurSalleAttente(400, "Répétitions : entier entre 1 et 3.");
      const mode = a.mode === undefined ? modeAnnonce(courant) : a.mode;
      if (!estModeAnnonce(mode)) throw new ErreurSalleAttente(400, "Mode d'annonce invalide (tv, local ou les_deux).");
      // Paramètres de voix : chaque champ absent conserve la valeur courante.
      const voixCourant = parametresVoix(courant?.annonce);
      const genre = a.genre === undefined ? voixCourant.genre : a.genre;
      if (!estGenreVoix(genre)) throw new ErreurSalleAttente(400, "Genre de voix invalide (auto, femme ou homme).");
      const vitesse = a.vitesse === undefined ? voixCourant.vitesse : Number(a.vitesse);
      if (!Number.isFinite(vitesse) || vitesse < 0.5 || vitesse > 1.5) throw new ErreurSalleAttente(400, "Vitesse : entre 0,5 et 1,5.");
      const volume = a.volume === undefined ? voixCourant.volume : Number(a.volume);
      if (!Number.isFinite(volume) || volume < 0 || volume > 1) throw new ErreurSalleAttente(400, "Volume : entre 0 et 1.");
      let elements = voixCourant.elements;
      if (a.elements !== undefined) {
        if (!Array.isArray(a.elements) || !a.elements.length || a.elements.some((e: unknown) => !estElementAnnonce(e))) {
          throw new ErreurSalleAttente(400, "Éléments lus : au moins un parmi code, nom, poste.");
        }
        elements = ELEMENTS_ANNONCE.filter((e) => a.elements.includes(e));
      }
      const intro = a.intro === undefined ? voixCourant.intro : a.intro;
      if (typeof intro !== "string" || intro.trim().length > 30) throw new ErreurSalleAttente(400, "Texte d'introduction : 30 caractères maximum.");
      set.annonce = { voix: a.voix !== false, repetitions, carillon: a.carillon !== false, mode, genre, vitesse, volume, elements, intro: intro.trim() };
    }

    const maj = await Reglages.findOneAndUpdate(
      { entrepriseId },
      { $set: set, $setOnInsert: { entrepriseId } },
      { upsert: true, new: true, runValidators: true }
    ).lean();
    return NextResponse.json({ data: reglagesPublics(maj) });
  } catch (error) {
    return erreurSalleAttente(error);
  }
}

import mongoose, { Model, Schema } from "mongoose";

/**
 * Zone tampon du canal générique "labo" — résultats des automates rattachés à
 * des familles sans table dédiée (immunologie, bactériologie, parasitologie,
 * biologie moléculaire…). Même rôle que NfsTraitement/HormoneTraitement :
 * l'import remplit cette collection, la saisie résultat la consomme, et elle
 * peut être purgée puis réimportée sans toucher aux résultats déjà saisis.
 */
export interface IAutreExamenTraitement extends Document {
    /** Identifiant du résultat côté CONNECT (dédup). */
    id: string;
    /** IDENTIFIANT DE JOINTURE — CodePrestation / prestation / idHospitalisation EM. */
    echantillon: string;
    CodePrestation: string;
    /** Désignation du paramètre — matchée contre ActeParamLabo.Param_designation à la saisie. */
    param: string;
    resultat: string;
    unite: string;
    plage: string;
    /** Interprétation / flag automate (P/N/E, L/H…). */
    statut: string;
    dateAnalyse: Date;
    IDFAMILLE_ACTE_BIOLOGIE?: Schema.Types.ObjectId;
    DejaUtilise: boolean;
    entrepriseId?: string;
}

const AutreExamenTraitementSchema = new Schema<IAutreExamenTraitement>({
    id: String,
    echantillon: String,
    CodePrestation: String,
    param: String,
    resultat: String,
    unite: String,
    plage: String,
    statut: String,
    dateAnalyse: Date,
    IDFAMILLE_ACTE_BIOLOGIE: { type: Schema.Types.ObjectId, ref: "FamilleActeBiologie" },
    DejaUtilise: Boolean,
    entrepriseId: String,
}, { timestamps: true });

export const AutreExamenTraitement: Model<IAutreExamenTraitement> = mongoose.models.AutreExamenTraitement || mongoose.model<IAutreExamenTraitement>("AutreExamenTraitement", AutreExamenTraitementSchema);

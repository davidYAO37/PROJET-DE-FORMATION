import mongoose, { Model, Schema, Types } from "mongoose";

export interface ILigneHonoraireApporteur {
    HonoraireApporteur: Types.ObjectId;
    source?: "LignePrestation" | "Consultation";
    LignePrestation?: Types.ObjectId;
    Consultation?: Types.ObjectId;
    date: Date;
    prestation: string;
    patient?: string;
    montantActe: number;
    taux: number;
    taxe?: number;
    netAPayer: number;
    entrepriseId?: string;
}

const LigneHonoraireApporteurSchema = new Schema<ILigneHonoraireApporteur>({
    HonoraireApporteur: { type: Schema.Types.ObjectId, ref: "HonoraireApporteur", required: true },
    source: { type: String, enum: ["LignePrestation", "Consultation"], default: "LignePrestation" },
    LignePrestation: { type: Schema.Types.ObjectId, ref: "LignePrestation" },
    Consultation: { type: Schema.Types.ObjectId, ref: "Consultation" },
    date: { type: Date, required: true },
    prestation: { type: String, required: true },
    patient: { type: String },
    montantActe: { type: Number, default: 0 },
    taux: { type: Number, default: 0 },
    taxe: { type: Number, default: 0 },
    netAPayer: { type: Number, default: 0 },
    entrepriseId: { type: String },
}, { timestamps: true });

// Empêche la double inclusion d'un même acte ou d'une même consultation
// dans deux bordereaux (sparse : une ligne n'a qu'une seule des deux références)
LigneHonoraireApporteurSchema.index({ LignePrestation: 1 }, { unique: true, sparse: true });
LigneHonoraireApporteurSchema.index({ Consultation: 1 }, { unique: true, sparse: true });

export const LigneHonoraireApporteur: Model<ILigneHonoraireApporteur> = mongoose.models.LigneHonoraireApporteur || mongoose.model<ILigneHonoraireApporteur>("LigneHonoraireApporteur", LigneHonoraireApporteurSchema);

export type Medecin = {
  _id?: string; // facultatif lors de la création       
  nom?: string;
  prenoms?: string;
  specialite?: string;
  service?: string; // "medecin" | "infirmier" | "sagefemme"
  EmailMed?: string;
  TauxHonoraire?: number;
  TauxPrescription?: number;
  TauxExecution?: number;
  TauxAideOperatoire?: number;
  TauxAnesthesiste?: number;
  userId?: string;
};
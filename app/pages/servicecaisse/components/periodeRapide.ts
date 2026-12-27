// Préréglages de période du point de caisse, calculés en heure LOCALE
// du navigateur (semaine française : lundi = premier jour).

export type ClePeriodeRapide =
    | 'aujourdhui'
    | 'hier'
    | 'semaine'
    | 'semaineDerniere'
    | 'mois'
    | 'moisDernier'
    | 'annee'
    | '24h';

export interface PeriodeSaisie {
    dateDebut: string; // "YYYY-MM-DD"
    heureDebut: string; // "HH:mm"
    dateFin: string;
    heureFin: string;
}

const jourLocal = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hhmm = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

const periode = (debut: Date, fin: Date): PeriodeSaisie => ({
    dateDebut: jourLocal(debut),
    heureDebut: hhmm(debut),
    dateFin: jourLocal(fin),
    heureFin: hhmm(fin),
});

// Plage de jours entiers 00:00 → 23:59
const journees = (debut: Date, fin: Date): PeriodeSaisie => ({
    dateDebut: jourLocal(debut),
    heureDebut: '00:00',
    dateFin: jourLocal(fin),
    heureFin: '23:59',
});
const journee = (d: Date): PeriodeSaisie => journees(d, d);

const ajouterJours = (d: Date, jours: number) => {
    const r = new Date(d);
    r.setDate(r.getDate() + jours);
    return r;
};

// Lundi de la semaine de d (semaine française)
const lundiDe = (d: Date) => ajouterJours(d, -((d.getDay() + 6) % 7));

export function calculerPeriodeRapide(cle: ClePeriodeRapide, maintenant: Date): PeriodeSaisie {
    switch (cle) {
        case 'aujourdhui':
            return journee(maintenant);
        case 'hier':
            return journee(ajouterJours(maintenant, -1));
        case 'semaine': {
            const lundi = lundiDe(maintenant);
            return journees(lundi, ajouterJours(lundi, 6));
        }
        case 'semaineDerniere': {
            const lundi = ajouterJours(lundiDe(maintenant), -7);
            return journees(lundi, ajouterJours(lundi, 6));
        }
        case 'mois':
            return journees(
                new Date(maintenant.getFullYear(), maintenant.getMonth(), 1),
                new Date(maintenant.getFullYear(), maintenant.getMonth() + 1, 0),
            );
        case 'moisDernier':
            return journees(
                new Date(maintenant.getFullYear(), maintenant.getMonth() - 1, 1),
                new Date(maintenant.getFullYear(), maintenant.getMonth(), 0),
            );
        case 'annee':
            return journees(
                new Date(maintenant.getFullYear(), 0, 1),
                new Date(maintenant.getFullYear(), 11, 31),
            );
        case '24h':
            return periode(new Date(maintenant.getTime() - 24 * 60 * 60 * 1000), maintenant);
        default:
            return journee(maintenant);
    }
}

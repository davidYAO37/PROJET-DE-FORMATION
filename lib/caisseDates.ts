// Instants réels de paiement pour le point de caisse et les sessions
// (postes à cheval sur deux jours, ex. 9 h → 9 h le lendemain).
// Fuseau métier : Côte d'Ivoire = UTC (Africa/Abidjan), toutes les
// heures sont donc lues/posées en UTC.

export function estMinuitPile(d?: Date | string | null): boolean {
    if (!d) return false;
    const t = new Date(d);
    if (Number.isNaN(t.getTime())) return false;
    return t.getUTCHours() === 0 && t.getUTCMinutes() === 0 && t.getUTCSeconds() === 0 && t.getUTCMilliseconds() === 0;
}

// Instant de paiement d'une consultation : DateFacturation (posée à
// l'encaissement) ; repli sur la date de création puis createdAt.
export function instantConsultation(c: any): Date | null {
    const brut = c?.DateFacturation || c?.Date_consulation || c?.createdAt;
    if (!brut) return null;
    const d = new Date(brut);
    return Number.isNaN(d.getTime()) ? null : d;
}

// Instant de paiement d'une facturation. Les ventes pharmacie stockent une
// date seule (00:00:00.000 UTC) + Heure_Facturation en texte : on reconstitue
// l'instant via createdAt (même jour) sinon via Heure_Facturation.
export function instantFacturation(f: any): Date | null {
    const brut = f?.DateFacturation || f?.DateModif;
    const cree = f?.createdAt ? new Date(f.createdAt) : null;
    const creeValide = cree && !Number.isNaN(cree.getTime()) ? cree : null;
    if (!brut) return creeValide;
    const base = new Date(brut);
    if (Number.isNaN(base.getTime())) return null;
    if (!estMinuitPile(base)) return base;
    if (creeValide &&
        creeValide.getUTCFullYear() === base.getUTCFullYear() &&
        creeValide.getUTCMonth() === base.getUTCMonth() &&
        creeValide.getUTCDate() === base.getUTCDate()) {
        return creeValide;
    }
    const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(f?.Heure_Facturation || '').trim());
    if (m) {
        const h = Number(m[1]);
        const mi = Number(m[2]);
        const s = Number(m[3] || 0);
        if (h < 24 && mi < 60 && s < 60) {
            const t = new Date(base);
            t.setUTCHours(h, mi, s, 0);
            return t;
        }
    }
    return base;
}

export function dansFenetre(d: Date | null | undefined, debut: Date, fin: Date): boolean {
    if (!d) return false;
    const t = new Date(d).getTime();
    return !Number.isNaN(t) && t >= debut.getTime() && t <= fin.getTime();
}

// Filtre Mongo : consultations payées dans la fenêtre (DateFacturation),
// ou non encore payées créées dans la fenêtre (comme avant, Date_consulation).
export function filtreConsultationFenetre(debut: Date, fin: Date) {
    const fenetre = { $gte: debut, $lte: fin };
    return {
        $or: [
            { DateFacturation: fenetre },
            { DateFacturation: { $in: [null] }, Date_consulation: fenetre },
        ],
    };
}

function jourUTC(d: Date, fin: boolean): Date {
    const j = new Date(d);
    if (fin) j.setUTCHours(23, 59, 59, 999);
    else j.setUTCHours(0, 0, 0, 0);
    return j;
}

// Filtre Mongo élargi aux jours UTC entiers : les dates seules à minuit ne
// peuvent pas être tranchées en base, l'instant exact est ensuite vérifié en
// JS avec instantFacturation + dansFenetre.
export function filtreFacturationLarge(debut: Date, fin: Date) {
    const large = { $gte: jourUTC(debut, false), $lte: jourUTC(fin, true) };
    return {
        $or: [
            { DateFacturation: large },
            { DateModif: large },
            { createdAt: large },
        ],
    };
}

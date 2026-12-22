// Liste standard des assurances (relevée en base bd_esaymed).
// `NON ASSURE` est la pseudo-assurance utilisée pour les patients sans couverture.
// telephone/email sont requis par le modèle : valeurs neutres par défaut, modifiables ensuite.

export type AssuranceDefaut = {
    designationassurance: string;
    codeassurance: string;
    accepteSurplus?: boolean;
};

export const ASSURANCES_DEFAUT: AssuranceDefaut[] = [
    { designationassurance: "NON ASSURE", codeassurance: "1" },
    { designationassurance: "GGA", codeassurance: "2", accepteSurplus: true },
    { designationassurance: "ATLANTIQUE ASSURANCE", codeassurance: "3", accepteSurplus: false },
    { designationassurance: "MUPEMENET", codeassurance: "4", accepteSurplus: true },
    { designationassurance: "ASCOMA", codeassurance: "5", accepteSurplus: false },
    { designationassurance: "MUGEFCI", codeassurance: "6", accepteSurplus: true },
    { designationassurance: "SCA INTER", codeassurance: "7", accepteSurplus: true },
    { designationassurance: "COMAR", codeassurance: "8", accepteSurplus: true },
    { designationassurance: "SOGEMAD", codeassurance: "9" },
    { designationassurance: "ALLIANZ", codeassurance: "10" },
    { designationassurance: "AMSA", codeassurance: "11" },
    { designationassurance: "MCI", codeassurance: "12" },
    { designationassurance: "OLEA", codeassurance: "13" },
    { designationassurance: "ANKARA", codeassurance: "14" },
    { designationassurance: "MUDCI", codeassurance: "15" },
    { designationassurance: "NOVELIA", codeassurance: "16" },
    { designationassurance: "GESTOCI", codeassurance: "17" },
    { designationassurance: "SOTRA", codeassurance: "18" },
    { designationassurance: "MADGI", codeassurance: "19" },
    { designationassurance: "WILLIS TOWERS WATSON", codeassurance: "20" },
    { designationassurance: "MUSATRAPCI", codeassurance: "21" },
    { designationassurance: "SERENITY SANTE", codeassurance: "22" },
    { designationassurance: "ODISSEY GS", codeassurance: "23" },
    { designationassurance: "CHORUS GESTION CI", codeassurance: "24" },
    { designationassurance: "AFIYA ASSURANCE", codeassurance: "25" },
    { designationassurance: "NISSI", codeassurance: "26", accepteSurplus: true },
    { designationassurance: "ASSURANCES SUSU", codeassurance: "27", accepteSurplus: true },
    { designationassurance: "MUTREP-CI", codeassurance: "28", accepteSurplus: true },
    { designationassurance: "ACR-AFMA", codeassurance: "29", accepteSurplus: true },
];

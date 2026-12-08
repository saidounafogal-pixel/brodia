/** Réglages automatiques selon le tissu (comme les « Auto Fabrics » des logiciels professionnels) :
 *  densité, compensation de tirage, sous-couche et longueur de point, plus les consignes d'atelier.
 *  Unités : mm. Valeurs de départ prudentes, à affiner avec les retours des brodeurs. */
export type Tissu = {
  code: string; nom: string; exemples: string;
  espacement: number;     // écart entre rangs du remplissage (plus petit = plus dense)
  longueur: number;       // longueur d'un point de remplissage
  compensation: number;   // élargissement des formes pour contrer le tirage du fil
  sousCouche: number;     // écart des rangs de sous-couche (0 = aucune, plus petit = plus solide)
  doubleSousCouche: boolean; // deuxième sous-couche croisée (tissus à poils, mailles)
  densiteSatin: number;   // écart entre deux passages du satin
  entoilage: string; aiguille: string; conseil: string;
};

export const TISSUS: Tissu[] = [
  {
    code: "bazin", nom: "Bazin, damassé", exemples: "bazin riche, getzner, damassé",
    espacement: 0.42, longueur: 3.2, compensation: 0.25, sousCouche: 2.2, doubleSousCouche: false, densiteSatin: 0.38,
    entoilage: "Entoilage à déchirer moyen (tearaway), 1 couche", aiguille: "75/11 pointe fine",
    conseil: "Tendez bien le bazin dans le cadre sans l'étirer : il marque facilement.",
  },
  {
    code: "coton", nom: "Coton, wax, popeline", exemples: "wax, pagne, coton, popeline, lin",
    espacement: 0.42, longueur: 3.2, compensation: 0.22, sousCouche: 2.6, doubleSousCouche: false, densiteSatin: 0.38,
    entoilage: "Entoilage à déchirer moyen, 1 couche", aiguille: "75/11 pointe fine",
    conseil: "Tissu stable : réglages standards.",
  },
  {
    code: "voile", nom: "Voile, soie, mousseline", exemples: "voile, soie, mousseline, organza",
    espacement: 0.48, longueur: 2.8, compensation: 0.2, sousCouche: 3.2, doubleSousCouche: false, densiteSatin: 0.42,
    entoilage: "Entoilage soluble à l'eau (ne se voit pas après lavage), 2 couches", aiguille: "65/9 ou 70/10 pointe fine",
    conseil: "Densité allégée pour ne pas trouer ni froncer le tissu fin.",
  },
  {
    code: "maille", nom: "Maille, jersey, polo", exemples: "t-shirt, polo, jersey, sweat",
    espacement: 0.45, longueur: 3.0, compensation: 0.35, sousCouche: 2.0, doubleSousCouche: true, densiteSatin: 0.4,
    entoilage: "Entoilage à découper (cutaway), il reste et empêche la broderie de se déformer au lavage", aiguille: "75/11 pointe boule",
    conseil: "Ne tirez pas sur la maille en la mettant au cadre. Le cutaway est indispensable pour que la broderie tienne dans le temps.",
  },
  {
    code: "epais", nom: "Jean, toile épaisse", exemples: "jean, gabardine, toile, uniforme",
    espacement: 0.45, longueur: 3.6, compensation: 0.2, sousCouche: 2.6, doubleSousCouche: false, densiteSatin: 0.4,
    entoilage: "Entoilage à déchirer moyen", aiguille: "80/12 ou 90/14",
    conseil: "Tissu épais : densité légèrement réduite pour éviter une broderie rigide.",
  },
  {
    code: "eponge", nom: "Éponge, velours", exemples: "serviette, velours, peignoir",
    espacement: 0.4, longueur: 3.0, compensation: 0.3, sousCouche: 1.8, doubleSousCouche: true, densiteSatin: 0.36,
    entoilage: "Dessous : entoilage à déchirer. Dessus : film soluble pour coucher les poils", aiguille: "75/11 ou 80/12",
    conseil: "Le film soluble sur le dessus empêche les points de disparaître dans les poils.",
  },
];

export const TISSU_DEFAUT = "coton";
export const tissuPar = (code?: string | null): Tissu => TISSUS.find((t) => t.code === code) ?? TISSUS.find((t) => t.code === TISSU_DEFAUT)!;

/** Consignes valables pour tous les tissus, pour une broderie qui dure. */
export const CONSIGNES_DURABILITE = [
  "Fil polyester de broderie (40) : il résiste mieux au lavage, au soleil et à l'eau de Javel que la rayonne.",
  "Changez l'aiguille toutes les 8 à 10 heures de broderie : une aiguille usée effiloche le fil.",
  "Vérifiez la tension : au dos d'une colonne satin, le fil de canette blanc doit occuper environ le tiers du milieu.",
  "Coupez les fils de saut au ras du tissu, sans tirer dessus.",
  "Lavage : à l'envers, à l'eau froide ou tiède, sans frotter la broderie ; repassage sur l'envers.",
];

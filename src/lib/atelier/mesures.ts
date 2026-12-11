export const MESURES = {
cou:["Tour de cou",30,55,39,"Autour de la base du cou"],
carrure:["Carrure dos",30,60,44,"D'une épaule à l'autre, dans le dos"],
epaule:["Longueur d'épaule",10,22,15,"De la base du cou à l'épaule"],
poitrine:["Tour de poitrine",60,160,96,"Autour de la poitrine, sans serrer"],
taille:["Tour de taille",50,160,82,"Autour de la taille naturelle"],
bassin:["Tour de bassin",70,170,99,"Autour de la partie la plus large des hanches"],
long_manche:["Longueur de manche",40,75,60,"De l'épaule au poignet"],
manche_courte:["Manche courte",15,35,24,"De l'épaule au bas de la manche"],
tour_bras:["Tour de bras",20,55,30,"Autour du haut du bras"],
poignet:["Tour de poignet",13,25,17,"Autour du poignet"],
long_haut:["Longueur du haut",55,100,75,"De l'épaule au bas du haut"],
long_boubou:["Longueur du boubou",110,170,140,"De l'épaule au sol"],
long_pantalon:["Longueur du pantalon",80,120,100,"De la taille à la cheville"],
entrejambe:["Entrejambe",60,95,76,"De l'entrejambe à la cheville"],
cuisse:["Tour de cuisse",40,90,58,"Autour du haut de la cuisse"],
genou:["Tour de genou",30,55,40,"Autour du genou"],
bas_pantalon:["Bas de pantalon",18,40,24,"Autour de la cheville"],
tete:["Tour de tête",50,64,56,"Autour de la tête"],
hauteur_poitrine:["Hauteur de poitrine",20,35,26,"De l'épaule au point de poitrine"],
ecart_poitrine:["Écart de poitrine",14,25,19,"Entre les deux points de poitrine"],
long_jupe:["Longueur de jupe",50,120,90,"De la taille au bas de la jupe"],
long_robe:["Longueur de robe",80,160,125,"De l'épaule au bas de la robe"],
dessous_bras:["Tour sous les bras",60,150,85,"Autour du thorax sous les bras"],
} as const;
export type Cle=keyof typeof MESURES;
const boubou:Cle[]=["cou","carrure","poitrine","long_manche","tour_bras","long_boubou","long_haut","taille","long_pantalon","cuisse","bas_pantalon","tete"];
export const MODELES:Record<string,{nom:string;cles:Cle[]}>={
boubou:{nom:"Boubou",cles:boubou},grand_boubou:{nom:"Grand boubou",cles:boubou},
caftan:{nom:"Caftan",cles:["cou","carrure","epaule","poitrine","taille","bassin","long_manche","poignet","long_haut"]},
chemise_pantalon:{nom:"Chemise et pantalon",cles:["cou","carrure","epaule","poitrine","taille","long_manche","poignet","long_haut","bassin","long_pantalon","entrejambe","cuisse","genou","bas_pantalon"]},
tenue_femme:{nom:"Tenue femme",cles:["epaule","carrure","poitrine","hauteur_poitrine","ecart_poitrine","dessous_bras","taille","bassin","long_manche","tour_bras","long_haut","long_jupe"]},
jupe_pagne:{nom:"Jupe ou pagne",cles:["taille","bassin","long_jupe"]},
robe:{nom:"Robe",cles:["epaule","carrure","poitrine","hauteur_poitrine","taille","bassin","long_manche","tour_bras","long_robe"]},
libre:{nom:"Libre",cles:Object.keys(MESURES) as Cle[]}};
export const ETAPES=["recue","coupe","broderie","couture","finition","prete","livree"] as const;
export const LIBELLES=["Reçue","Coupe","Broderie","Couture","Finition","Prête","Livrée"] as const;
export const libelle=(e:string)=>LIBELLES[ETAPES.indexOf(e as typeof ETAPES[number])]??e;
export function valeurValide(c:Cle,v:number){return Number.isFinite(v)&&v>=MESURES[c][1]&&v<=MESURES[c][2]&&Number.isInteger(v*2);}

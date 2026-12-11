export type Atelier={id:string;nom:string;slug:string;couleur:string;role:"gerant"|"employe"|"client";statut:string;whatsapp?:string};
export type Client={id:string;nom:string;prenom:string;telephone:string;sexe:"homme"|"femme";user_id:string|null};
export type Fiche={id:string;client_id:string;modele:string;mesures:Record<string,number>;version:number;prise_le:string};
export type Commande={id:string;client_id:string;numero:string;modele:string;description:string;date_promise:string;etape:"recue"|"coupe"|"broderie"|"couture"|"finition"|"prete"|"livree";prix_total?:number|null;acompte?:number;reste?:number|null;fiche_mesures_id?:string;decision?:'attente'|'acceptee'|'refusee';broderie_item_id?:string|null;motif_refus?:string|null;photo_finie_path?:string|null;personnalisation?:{tissu:string;couleur:string;fil:string;note:string;photo:string;titre:string}|null};
export type Message={id:string;commande_id:string;de_atelier:boolean;type:string;corps:string;created_at:string};
export type Carnet={atelier:Atelier;role:Atelier["role"];clients:Client[];mesures:Fiche[];commandes:Commande[];messages:Message[]};

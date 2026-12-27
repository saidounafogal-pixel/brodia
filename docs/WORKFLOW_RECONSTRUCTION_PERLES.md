# Workflow de reconstruction géométrique des broderies sur grille

Décision du fondateur du 27 décembre 2026. La méthode a d'abord été appliquée à la main par Claude sur
l'encolure Heemaa « Perles d'ivoire, losanges d'or » (BRD-030), puis implémentée dans le moteur :
`src/lib/broderie/perles-grille.ts`, appelé en premier dans `numeriserAtelier` (`src/lib/broderie/numeriser.ts`).

## Quand elle s'applique

Broderies faites de cases régulières : perles, point de croix, motifs « pixelisés » (la plupart des
modèles Heemaa, Yallabai, Teko). Le moteur ne la propose que si le relevé est sûr (`perlesFiables`) :

- une texture fine dans tout le fil (perles et joints), sinon c'est un satin lisse : retour à l'IA ;
- une grille nette (pic de Fourier) sur les deux axes ;
- des joints nettement plus sombres que les centres des cases (rapport ≤ 0,86, ou grille très nette) ;
- au moins 150 perles, au plus 6 fils, un dessin qui recouvre au moins 45 % du fil de la photo.

Sinon, ou si le tailleur refuse le dessin proposé, le parcours IA habituel reprend, sans rien changer.

## Les étapes, dans l'ordre

1. **Fond et fil.** La couleur médiane du bord est le tissu. Chaque pixel reçoit une « saillance » :
   son écart de couleur au tissu (Lab). Le seuil fil / tissu est un seuil d'Otsu.
2. **Pas de la grille.** Il est mesuré séparément en largeur et en hauteur, parce que les cases sont souvent
   rectangulaires (2,087 × 2,553 px sur BRD-030). On cherche d'abord le pic de la transformée de Fourier,
   puis on l'affine au demi-millième de pixel. Si un axe donne un pas presque double de l'autre, c'est une
   rayure (une case sur deux) : on prend la moitié.
3. **Calage.** On cale la grille là où les échantillons sont les plus contrastés : centres des perles et
   vides francs. Décalée, chaque case tomberait à cheval sur une perle et un joint.
4. **Symétries.** On cherche un axe vertical global, puis des axes locaux par bandes horizontales (bandes
   jumelles d'une encolure). Leurs miroirs par l'axe global sont ajoutés.
5. **Lecture par vote.** Chaque case est la moyenne d'elle-même et de ses copies miroir. Une copie n'est
   retenue que si son voisinage de 5 × 5 cases ressemble à celui de la case (corrélation ≥ 0,5). Une
   copie fausse s'écarte donc d'elle-même. Le vote efface le bruit JPEG, les reflets et le filigrane.
6. **Palette des fils.** On fait des k-moyennes en Lab sur les pixels « de cœur » seulement, car les pixels de
   transition créeraient de faux gris. Les groupes à moins de 20 d'écart sont fusionnés, la luminosité
   comptant peu (éclairage).
7. **Formes pleines.** Ce sont les losanges, ronds et filets, toutes couleurs confondues :
   - Une forme compacte (au moins 4,5 cases dans chaque sens, solidité ≥ 0,78, intérieur lisse) est remplie en tatami, en rangs horizontaux.
   - Un filet long et régulier le long de son axe devient une colonne satin.
8. **Perles du fil principal.** Une case est une perle si sa saillance dépasse 1,2 fois le seuil. Elle l'est aussi si elle dépasse 0,75 fois le seuil et son voisinage d'une marge réglable. Puis :
   - **Zones en damier** (diagonales serrées) : une case sur deux, seulement si le damier domine nettement les rayures.
   - **Continuité des diagonales** : une case encadrée par deux perles sur une diagonale, et assez claire, est une perle.
9. **Petits motifs des autres fils.** Ils sont lus sur le masque brut de leur couleur, case par case, et rendus symétriques autour de leur propre colonne :
   - une petite croix (2 à 4,5 cases) devient le gabarit exact « + » de 5 perles ;
   - une perle sans jumelle reçoit son miroir global si la photo y montre ce fil.

   Une perle du fil principal ne double jamais une perle d'un autre fil.
10. **Îlots parasites.** Les groupes de moins de 4 perles, peu contrastés, sont retirés (filigrane, reflet).
11. **Lignes droites.** Les perles alignées (vertical, deux diagonales, horizontal) forment des lignes, les
    plus longues d'abord. Une perle peut appartenir à deux lignes qui se croisent (treillis) : la deuxième
    ligne la traverse d'un simple point droit au lieu de la rebroder. C'est ce qui a rendu les treillis
    fidèles et fait passer BRD-030 de 856 à environ 300 coupes.
12. **Points.** Chaque perle est une petite colonne satin de 5 passages, d'une largeur de 0,95 case, sur
    62 % de l'espacement. On entre au centre de la perle : le fil qui vient de la perle précédente est
    caché sous la perle, et on sort sur le dernier passage. L'ordre de broderie, les raccords cachés, les
    points d'arrêt et la limite de 5 piqûres au même endroit restent ceux du moteur commun (`Design`).
13. **Contrôle et autocorrection.** Le dessin est comparé au fil de la photo (F1 de recouvrement) pour
    9 réglages (seuil × contraste), et le meilleur est gardé. Ensuite le contrôle machine habituel
    s'applique (points trop longs, empilements), puis la validation du dessin par le tailleur.

## Résultat de référence (BRD-030)

Le relevé automatique retrouve, case pour case, la même carte de perles que le relevé manuel. Sur la photo
de 295 × 935 px, il prend environ 2 secondes, sans appel IA :

- 11 900 perles, 537 lignes, 13 formes ;
- environ 80 000 points, 0 point trop long.

## Limites connues

- Il faut au moins 2 px par case sur la photo. En dessous, la grille ne se lit plus.
- Un filet doré d'une seule case, flou sur la photo, peut sortir en pointillés.
- Les petits motifs complexes (au-delà de la croix « + ») sont rendus fidèlement mais un peu plus carrés.
- Un motif lisse dessiné en pixels réguliers peut être pris pour une grille. Le tailleur le voit à la
  validation et peut refuser : l'IA reprend alors.

## Prix des numérisations (même décision du 27/12/2026)

Le prix n'est plus fixé par le fondateur : le système le calcule sur le fichier produit
(`src/lib/tarif-numerisation.ts`).

- Au lancement, 1 crédit d'acompte est pris (`start_design`). Il est rendu en cas d'échec.
- À l'enregistrement, le serveur relit lui-même les DST reçus (`/api/broderie`, `calculerPrix`). Il compte
  les points, les fils, les coupes, les emplacements, et ajoute le coût IA réel de la numérisation.
- Le prix vaut :
  `1 + 0,7 par 10 000 points + 0,5 par fil supplémentaire + 0,4 par 100 coupes + 1 par emplacement
  supplémentaire + 4 par dollar d'IA`, arrondi, entre 2 et 20 crédits.
- Les coefficients sont réglables dans Admin → Tarifs et réglages.
- Les fichiers DST et EXP ne sont délivrés qu'après règlement (`payerMaNumerisation`, puis
  `facturer_design` en base, avec l'acompte déduit). La vérification se fait côté serveur, dans `lienFichier`.
- Les numérisations terminées avant ce changement restent acquises.

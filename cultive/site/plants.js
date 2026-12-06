/* Cultive — les plantes à faire pousser, des plus communes aux plus rares.
 * tier : 1 Commune · 2 Classique · 3 Remarquable · 4 Rare · 5 Légendaire
 * draw : comment la dessiner (type + couleurs).
 */
const TIERS = {
  1: { nom: "Commune",     couleur: "#6E8B78", min: 30 },
  2: { nom: "Classique",   couleur: "#3E8E5E", min: 120 },
  3: { nom: "Remarquable", couleur: "#2D7DBF", min: 240 },
  4: { nom: "Rare",        couleur: "#8B4FC7", min: 360 },
  5: { nom: "Légendaire",  couleur: "#C98E0E", min: 480 },
};

const PLANTS = [
  // ───────────────────────────── Communes ─────────────────────────────
  { id: "tournesol", nom: "Tournesol", latin: "Helianthus annuus", famille: "Astéracées",
    origine: "Amérique du Nord", tier: 1, wiki: "Tournesol",
    desc: "Grande plante annuelle qui peut dépasser 2 mètres, cultivée pour la beauté de son énorme fleur jaune et pour ses graines, dont on tire l'huile de tournesol.",
    faits: [
      "Sa « fleur » est en réalité un capitule : des centaines de petites fleurs serrées les unes contre les autres.",
      "Les jeunes tournesols suivent le soleil d'est en ouest pendant la journée ; une fois en fleur, ils restent tournés vers l'est.",
      "Ses graines sont rangées en spirales qui suivent la suite de Fibonacci (souvent 34 et 55 spirales).",
    ],
    culture: { expo: "Plein soleil", sol: "Riche et bien drainé", floraison: "Juillet à septembre" },
    draw: { type: "radial", c1: "#F6C324", c2: "#6B3E1E", n: 22, h: 150, size: 30, leaf: "#4C8A3F" } },

  { id: "lavande", nom: "Lavande vraie", latin: "Lavandula angustifolia", famille: "Lamiacées",
    origine: "Montagnes du bassin méditerranéen", tier: 1, wiki: "Lavandula angustifolia",
    desc: "Petit arbuste aromatique aux feuilles grises et aux épis violets très parfumés. Emblème de la Provence, on l'utilise en parfumerie, en cuisine et pour ses vertus apaisantes.",
    faits: [
      "Son nom viendrait du latin lavare, « laver » : on parfumait le linge et l'eau du bain avec elle.",
      "Les champs de Provence sont surtout plantés de lavandin, un hybride plus productif que la lavande vraie.",
      "C'est l'une des plantes préférées des abeilles, qui en tirent un miel réputé.",
    ],
    culture: { expo: "Plein soleil", sol: "Pauvre, sec et calcaire", floraison: "Juin à août" },
    draw: { type: "spike", c1: "#8E6CC4", c2: "#6A4C9C", h: 105, stems: 5, leaf: "#8FA89A" } },

  { id: "rosier", nom: "Rosier", latin: "Rosa", famille: "Rosacées",
    origine: "Asie, Europe et Amérique du Nord", tier: 1, wiki: "Rosier",
    desc: "Arbuste cultivé depuis l'Antiquité pour ses fleurs parfumées. Les obtenteurs ont créé des dizaines de milliers de variétés, des petites roses anciennes aux grandes roses modernes.",
    faits: [
      "Ses « épines » sont en fait des aiguillons : elles naissent de l'écorce et se détachent facilement.",
      "Son fruit, le cynorrhodon (surnommé « gratte-cul »), est très riche en vitamine C.",
      "Il faut plusieurs tonnes de pétales pour obtenir un seul kilo d'essence de rose.",
    ],
    culture: { expo: "Soleil", sol: "Riche, frais et argileux", floraison: "Mai à octobre selon les variétés" },
    draw: { type: "rose", c1: "#D8344F", c2: "#A11E36", h: 120, size: 26, leaf: "#3F7A3A" } },

  { id: "tulipe", nom: "Tulipe", latin: "Tulipa gesneriana", famille: "Liliacées",
    origine: "Asie centrale et Turquie", tier: 1, wiki: "Tulipe",
    desc: "Plante à bulbe qui annonce le printemps avec ses fleurs en coupe. Les Pays-Bas en ont fait leur emblème et en produisent des milliards de bulbes chaque année.",
    faits: [
      "Au XVIIe siècle aux Pays-Bas, la « tulipomanie » fit atteindre des prix fous à certains bulbes, avant un krach en 1637.",
      "Son nom viendrait du mot turc ou persan désignant le turban, dont la fleur rappelle la forme.",
      "Les célèbres tulipes « flammées » de cette époque devaient leurs motifs à un virus transmis par les pucerons.",
    ],
    culture: { expo: "Soleil", sol: "Léger et bien drainé", floraison: "Mars à mai (bulbes plantés à l'automne)" },
    draw: { type: "tulip", c1: "#E8463C", c2: "#B52A23", h: 110, size: 26, leaf: "#5A9A57" } },

  { id: "marguerite", nom: "Grande marguerite", latin: "Leucanthemum vulgare", famille: "Astéracées",
    origine: "Europe", tier: 1, wiki: "Grande marguerite",
    desc: "Vivace des prairies au cœur jaune et aux longs rayons blancs. Rustique et généreuse, elle fleurit tout le début de l'été.",
    faits: [
      "Le cœur jaune et les « pétales » blancs sont deux sortes de fleurs : tubulées au centre, ligulées autour.",
      "C'est la fleur du célèbre jeu « Il m'aime, un peu, beaucoup, passionnément… ».",
      "Elle pousse spontanément dans les prés et au bord des chemins de presque toute la France.",
    ],
    culture: { expo: "Soleil", sol: "Ordinaire, pas trop sec", floraison: "Mai à juillet" },
    draw: { type: "radial", c1: "#FFFFFF", c2: "#F2C230", n: 18, h: 115, size: 22, leaf: "#4F8F49", stems: 2 } },

  { id: "coquelicot", nom: "Coquelicot", latin: "Papaver rhoeas", famille: "Papavéracées",
    origine: "Eurasie et Afrique du Nord", tier: 1, wiki: "Coquelicot",
    desc: "Fleur sauvage des champs de blé aux pétales rouges froissés comme du papier de soie. Elle colore les bords des routes dès le mois de mai.",
    faits: [
      "Ses graines peuvent attendre des dizaines d'années dans le sol et germer dès que la terre est retournée.",
      "Au Royaume-Uni, il symbolise le souvenir des soldats de la Grande Guerre ; en France, c'est le bleuet.",
      "Chaque fleur ne dure qu'un ou deux jours, mais la plante en produit beaucoup.",
    ],
    culture: { expo: "Soleil", sol: "Pauvre, fraîchement remué", floraison: "Mai à juillet (semis sur place)" },
    draw: { type: "poppy", c1: "#E3241B", c2: "#1A1A1A", h: 120, size: 26, leaf: "#5E9A4E", stems: 2 } },

  { id: "pelargonium", nom: "Géranium des balcons", latin: "Pelargonium × hortorum", famille: "Géraniacées",
    origine: "Afrique du Sud", tier: 1, wiki: "Pelargonium",
    desc: "La fleur des balcons et des fenêtres par excellence, qui fleurit sans relâche de mai aux premières gelées en boules rouges, roses ou blanches.",
    faits: [
      "Le « géranium » des balcons est en réalité un pélargonium ; les vrais géraniums sont des vivaces rustiques.",
      "Les pélargoniums ont été rapportés d'Afrique du Sud en Europe au XVIIe siècle.",
      "Le pélargonium odorant donne une huile essentielle au parfum de rose.",
    ],
    culture: { expo: "Plein soleil", sol: "Terreau bien drainé", floraison: "Mai à octobre (à rentrer l'hiver)" },
    draw: { type: "umbel", c1: "#E83A4F", c2: "#C42639", h: 95, size: 22, leaf: "#4E8C45", stems: 2 } },

  { id: "hortensia", nom: "Hortensia", latin: "Hydrangea macrophylla", famille: "Hydrangéacées",
    origine: "Japon", tier: 1, wiki: "Hortensia",
    desc: "Arbuste aux énormes boules de fleurs bleues, roses ou blanches, star des jardins bretons et normands.",
    faits: [
      "Sa couleur dépend du sol : en terre acide, l'aluminium le rend bleu ; en sol calcaire, il reste rose.",
      "Les grandes « fleurs » colorées sont surtout des sépales décoratifs ; les vraies fleurs fertiles sont minuscules.",
      "Son nom de genre, Hydrangea, signifie « vase à eau » en grec : il a toujours soif.",
    ],
    culture: { expo: "Mi-ombre", sol: "Frais, humifère, plutôt acide", floraison: "Juin à septembre" },
    draw: { type: "umbel", c1: "#7FA3E0", c2: "#B18AD8", h: 90, size: 34, leaf: "#3F7F44", stems: 3 } },

  { id: "muguet", nom: "Muguet", latin: "Convallaria majalis", famille: "Asparagacées",
    origine: "Europe et Asie", tier: 1, wiki: "Muguet",
    desc: "Petite plante de sous-bois aux clochettes blanches au parfum puissant, offerte en porte-bonheur le 1er mai.",
    faits: [
      "La tradition d'offrir du muguet le 1er mai remonterait au roi Charles IX, en 1561.",
      "Toute la plante est toxique, y compris l'eau du vase.",
      "Il s'étend grâce à des tiges souterraines et forme de grands tapis en sous-bois.",
    ],
    culture: { expo: "Ombre ou mi-ombre", sol: "Frais et humifère", floraison: "Avril à mai" },
    draw: { type: "bells", c1: "#FFFFFF", c2: "#E6EFE6", h: 85, leaf: "#3D8A4A" } },

  { id: "romarin", nom: "Romarin", latin: "Salvia rosmarinus", famille: "Lamiacées",
    origine: "Bassin méditerranéen", tier: 1, wiki: "Romarin",
    desc: "Arbrisseau aromatique toujours vert, aux petites fleurs bleu pâle, indispensable en cuisine méditerranéenne.",
    faits: [
      "Depuis la fin des années 2010, les botanistes le rangent parmi les sauges : son nom officiel est devenu Salvia rosmarinus.",
      "Son ancien nom vient du latin ros marinus, « rosée de mer » : il pousse volontiers près des côtes.",
      "Il fleurit souvent en plein hiver, une ressource précieuse pour les abeilles.",
    ],
    culture: { expo: "Plein soleil", sol: "Sec et bien drainé", floraison: "Février à mai (parfois toute l'année)" },
    draw: { type: "shrub", c1: "#9DB4E8", c2: "#6F8FD6", h: 85, leaf: "#5F7D63", fine: true } },

  // ───────────────────────────── Classiques ─────────────────────────────
  { id: "pivoine", nom: "Pivoine", latin: "Paeonia lactiflora", famille: "Paeoniacées",
    origine: "Chine et Sibérie", tier: 2, wiki: "Pivoine",
    desc: "Vivace aux fleurs énormes, doubles et parfumées, qui ne fleurit que quelques semaines au printemps mais peut vivre des décennies au même endroit.",
    faits: [
      "En Chine, on la surnomme la « reine des fleurs » ; elle y est cultivée depuis plus de mille ans.",
      "Les fourmis attirées par le nectar des boutons ne sont pas nécessaires : la fleur s'ouvre très bien sans elles.",
      "Son nom viendrait de Péan, le médecin des dieux dans la mythologie grecque.",
    ],
    culture: { expo: "Soleil", sol: "Riche et profond", floraison: "Mai à juin" },
    draw: { type: "rose", c1: "#F4A7BE", c2: "#E27A9A", h: 105, size: 32, leaf: "#3E7B45", lush: true } },

  { id: "lilas", nom: "Lilas commun", latin: "Syringa vulgaris", famille: "Oléacées",
    origine: "Balkans", tier: 2, wiki: "Lilas commun",
    desc: "Arbuste rustique aux grappes de petites fleurs mauves ou blanches au parfum inimitable, qui embaume les jardins au printemps.",
    faits: [
      "Il est de la même famille que l'olivier et le jasmin.",
      "Il est arrivé en Europe de l'Ouest au XVIe siècle, depuis l'Empire ottoman.",
      "Il a donné son nom à une couleur : le mauve « lilas ».",
    ],
    culture: { expo: "Soleil", sol: "Ordinaire, même calcaire", floraison: "Avril à mai" },
    draw: { type: "shrub", c1: "#B892D6", c2: "#9C6FC4", h: 120, leaf: "#3F7A44", cones: true } },

  { id: "glycine", nom: "Glycine de Chine", latin: "Wisteria sinensis", famille: "Fabacées",
    origine: "Chine", tier: 2, wiki: "Glycine de Chine",
    desc: "Liane vigoureuse aux longues grappes pendantes bleu-mauve, qui habille les façades et les pergolas au printemps.",
    faits: [
      "Une glycine peut vivre plus d'un siècle ; au Japon, certaines couvrent des centaines de mètres carrés.",
      "Elle est de la famille des pois et des haricots ; ses graines, dans des gousses veloutées, sont toxiques.",
      "Son nom vient du grec glukus, « doux », en référence à son parfum sucré.",
    ],
    culture: { expo: "Soleil", sol: "Frais et profond", floraison: "Avril à mai (support solide indispensable)" },
    draw: { type: "hanging", c1: "#A58BD8", c2: "#7E64C0", h: 150, leaf: "#5C9450" } },

  { id: "camelia", nom: "Camélia", latin: "Camellia japonica", famille: "Théacées",
    origine: "Japon, Chine et Corée", tier: 2, wiki: "Camellia japonica",
    desc: "Arbuste au feuillage vernissé qui fleurit en plein hiver, avec des fleurs parfaites comme sculptées dans la cire.",
    faits: [
      "Il est du même genre que le théier (Camellia sinensis), dont les feuilles donnent le thé.",
      "Coco Chanel en avait fait l'emblème de sa maison de couture.",
      "Il fleurit de janvier à avril, quand presque rien d'autre ne fleurit au jardin.",
    ],
    culture: { expo: "Mi-ombre", sol: "Acide (terre de bruyère), frais", floraison: "Janvier à avril" },
    draw: { type: "shrub", c1: "#E2475E", c2: "#FFFFFF", h: 115, leaf: "#245E35", bigflowers: true } },

  { id: "magnolia", nom: "Magnolia à grandes fleurs", latin: "Magnolia grandiflora", famille: "Magnoliacées",
    origine: "Sud-est des États-Unis", tier: 2, wiki: "Magnolia grandiflora",
    desc: "Grand arbre au feuillage persistant et brillant, aux immenses fleurs blanches au parfum citronné.",
    faits: [
      "Les magnolias sont apparus avant les abeilles : leurs fleurs sont pollinisées par des coléoptères.",
      "Le genre porte le nom de Pierre Magnol, botaniste de Montpellier.",
      "Ses fleurs peuvent dépasser 25 centimètres de diamètre.",
    ],
    culture: { expo: "Soleil ou mi-ombre", sol: "Profond, frais, plutôt acide", floraison: "Juin à septembre" },
    draw: { type: "tree", c1: "#2E5E3A", c2: "#FFFFFF", h: 150, flowers: "big", leaf: "#2E5E3A" } },

  { id: "iris", nom: "Iris des jardins", latin: "Iris germanica", famille: "Iridacées",
    origine: "Bassin méditerranéen", tier: 2, wiki: "Iris germanica",
    desc: "Vivace aux feuilles en lame d'épée et aux fleurs sophistiquées, dans une palette de couleurs presque infinie.",
    faits: [
      "La fleur de lys des rois de France serait en fait un iris stylisé.",
      "Iris était la messagère des dieux grecs, personnification de l'arc-en-ciel, comme les couleurs de la fleur.",
      "Séché pendant des années, son rhizome donne le « beurre d'iris », l'une des matières les plus chères de la parfumerie.",
    ],
    culture: { expo: "Soleil", sol: "Bien drainé, calcaire", floraison: "Mai à juin" },
    draw: { type: "iris", c1: "#5B5FC7", c2: "#F2C230", h: 130, size: 34, leaf: "#6E9C88" } },

  { id: "dahlia", nom: "Dahlia", latin: "Dahlia × hortensis", famille: "Astéracées",
    origine: "Mexique", tier: 2, wiki: "Dahlia",
    desc: "Plante à tubercules aux fleurs spectaculaires, de quelques centimètres à la taille d'une assiette, qui illumine la fin de l'été.",
    faits: [
      "C'est la fleur nationale du Mexique.",
      "Les Aztèques consommaient ses tubercules.",
      "Il doit son nom au botaniste suédois Anders Dahl.",
    ],
    culture: { expo: "Soleil", sol: "Riche et frais", floraison: "Juillet à octobre (tubercules à rentrer l'hiver)" },
    draw: { type: "dahlia", c1: "#E96B2F", c2: "#F2B24C", h: 125, size: 30, leaf: "#3F7A3A" } },

  { id: "hibiscus", nom: "Hibiscus de Syrie", latin: "Hibiscus syriacus", famille: "Malvacées",
    origine: "Asie de l'Est", tier: 2, wiki: "Hibiscus syriacus",
    desc: "Arbuste rustique couvert tout l'été de grandes fleurs en trompette, blanches, roses ou bleues au cœur pourpre.",
    faits: [
      "Malgré son nom, il ne vient pas de Syrie mais d'Asie de l'Est.",
      "C'est la fleur nationale de la Corée du Sud, le mugunghwa.",
      "Chaque fleur ne dure qu'une journée, mais l'arbuste en produit tout l'été.",
    ],
    culture: { expo: "Soleil", sol: "Ordinaire, bien drainé", floraison: "Juillet à octobre" },
    draw: { type: "shrub", c1: "#D99AD6", c2: "#8E1F5C", h: 125, leaf: "#3E7A42", bigflowers: true } },

  { id: "agapanthe", nom: "Agapanthe", latin: "Agapanthus africanus", famille: "Amaryllidacées",
    origine: "Afrique du Sud", tier: 2, wiki: "Agapanthus",
    desc: "Grande vivace aux longues tiges couronnées d'une sphère de fleurs bleues en trompette, très élégante en massif ou en pot.",
    faits: [
      "Son nom signifie « fleur d'amour » en grec.",
      "Chaque boule rassemble souvent plusieurs dizaines de petites fleurs en trompette.",
      "Elle fleurit mieux quand ses racines sont à l'étroit dans leur pot.",
    ],
    culture: { expo: "Soleil", sol: "Bien drainé", floraison: "Juillet à août" },
    draw: { type: "umbel", c1: "#5D7FD6", c2: "#3E5FB8", h: 150, size: 26, leaf: "#4E8C55", star: true } },

  { id: "bougainvillier", nom: "Bougainvillier", latin: "Bougainvillea spectabilis", famille: "Nyctaginacées",
    origine: "Brésil", tier: 2, wiki: "Bougainvillea",
    desc: "Liane épineuse des pays chauds, couverte de couleurs éclatantes, emblème des villas méditerranéennes.",
    faits: [
      "Ses couleurs vives ne sont pas des pétales mais des bractées ; les vraies fleurs sont petites et blanches, au centre.",
      "Il porte le nom de l'explorateur Bougainville, dont l'expédition autour du monde l'a fait connaître en Europe.",
      "Jeanne Barret, qui participait à ce voyage déguisée en homme, fut la première femme à faire le tour du monde.",
    ],
    culture: { expo: "Plein soleil", sol: "Bien drainé (craint le gel)", floraison: "Mai aux premières fraîcheurs" },
    draw: { type: "shrub", c1: "#D9248C", c2: "#F5F0F5", h: 130, leaf: "#477E3E" } },

  // ───────────────────────────── Remarquables ─────────────────────────────
  { id: "olivier", nom: "Olivier", latin: "Olea europaea", famille: "Oléacées",
    origine: "Bassin méditerranéen", tier: 3, wiki: "Olivier",
    desc: "Arbre sacré de la Méditerranée, au feuillage argenté et au tronc noueux, qui peut traverser les siècles.",
    faits: [
      "Certains oliviers ont plus de 2 000 ans et donnent encore des olives.",
      "Le rameau d'olivier est un symbole de paix depuis l'Antiquité.",
      "Il faut environ 5 à 6 kg d'olives pour obtenir un litre d'huile.",
    ],
    culture: { expo: "Plein soleil", sol: "Sec et bien drainé", floraison: "Mai à juin (olives à l'automne)" },
    draw: { type: "tree", c1: "#8FA58E", c2: "#2F3A2C", h: 135, flowers: "olives", leaf: "#8FA58E", gnarled: true } },

  { id: "ginkgo", nom: "Ginkgo", latin: "Ginkgo biloba", famille: "Ginkgoacées",
    origine: "Chine", tier: 3, wiki: "Ginkgo biloba",
    desc: "Arbre aux feuilles en éventail qui deviennent jaune d'or à l'automne. Il est le dernier représentant d'un groupe très ancien.",
    faits: [
      "Seul survivant d'une lignée vieille de plus de 200 millions d'années, c'est un « fossile vivant ».",
      "Plusieurs ginkgos ont survécu à la bombe atomique d'Hiroshima, à moins de 2 km de l'explosion.",
      "Les graines des arbres femelles sentent le beurre rance : on plante surtout des mâles en ville.",
    ],
    culture: { expo: "Soleil", sol: "Ordinaire", floraison: "Feuillage doré en automne" },
    draw: { type: "tree", c1: "#E7C53A", c2: "#C9A322", h: 150, flowers: "fans", leaf: "#E7C53A" } },

  { id: "erable_japon", nom: "Érable du Japon", latin: "Acer palmatum", famille: "Sapindacées",
    origine: "Japon, Corée et Chine", tier: 3, wiki: "Acer palmatum",
    desc: "Petit arbre gracieux aux feuilles finement découpées, qui s'embrase de rouge à l'automne. L'âme des jardins japonais.",
    faits: [
      "Au Japon, aller admirer les érables rouges en automne a un nom : le momijigari.",
      "Ses fruits, les samares, tournoient comme des hélicoptères en tombant.",
      "Il en existe plus de mille variétés, aux feuilles plus ou moins découpées.",
    ],
    culture: { expo: "Mi-ombre, à l'abri du vent", sol: "Frais et acide", floraison: "Couleurs d'automne flamboyantes" },
    draw: { type: "tree", c1: "#C8322A", c2: "#E3562E", h: 120, flowers: "none", leaf: "#C8322A", layered: true } },

  { id: "cerisier_japon", nom: "Cerisier du Japon", latin: "Prunus serrulata", famille: "Rosacées",
    origine: "Japon, Chine et Corée", tier: 3, wiki: "Prunus serrulata",
    desc: "Arbre d'ornement qui se couvre au printemps d'un nuage de fleurs roses : le sakura, symbole du Japon.",
    faits: [
      "Le hanami, la contemplation des cerisiers en fleurs, est une tradition japonaise de plus de mille ans.",
      "Sa floraison ne dure qu'une à deux semaines : elle symbolise la beauté de ce qui est éphémère.",
      "La plupart des cerisiers d'ornement ne donnent pas de cerises comestibles.",
    ],
    culture: { expo: "Soleil", sol: "Frais et bien drainé", floraison: "Mars à avril" },
    draw: { type: "tree", c1: "#F6B7CB", c2: "#F28DB0", h: 140, flowers: "blossom", leaf: "#F6B7CB" } },

  { id: "lotus", nom: "Lotus sacré", latin: "Nelumbo nucifera", famille: "Nélumbonacées",
    origine: "Asie", tier: 3, wiki: "Nelumbo nucifera",
    desc: "Plante aquatique aux feuilles rondes posées sur l'eau et aux fleurs roses majestueuses, sacrée dans l'hindouisme et le bouddhisme.",
    faits: [
      "Ses feuilles sont superhydrophobes : l'eau perle et emporte la poussière, c'est « l'effet lotus ».",
      "Une graine de lotus d'environ 1 300 ans, retrouvée en Chine, a réussi à germer.",
      "Sa fleur sait se réchauffer et maintenir une température d'environ 30 à 35 °C.",
    ],
    culture: { expo: "Plein soleil", sol: "Bassin, eau peu profonde", floraison: "Juillet à août" },
    draw: { type: "lotus", c1: "#F3A3BF", c2: "#FFF2F6", h: 90, leaf: "#4E9A5B" } },

  { id: "edelweiss", nom: "Edelweiss", latin: "Leontopodium nivale subsp. alpinum", famille: "Astéracées",
    origine: "Montagnes d'Europe", tier: 3, wiki: "Edelweiss",
    desc: "Petite étoile laineuse des sommets, symbole des Alpes, qui pousse dans les rochers à haute altitude.",
    faits: [
      "Son duvet blanc la protège du froid, du dessèchement et des rayons UV de l'altitude.",
      "Elle pousse en général entre 1 800 et 3 000 mètres, sur des rochers calcaires.",
      "Elle est protégée dans plusieurs pays alpins : on l'admire sans la cueillir.",
    ],
    culture: { expo: "Plein soleil", sol: "Calcaire, très drainé (rocaille)", floraison: "Juillet à septembre" },
    draw: { type: "edelweiss", c1: "#F3F1EA", c2: "#D9D27A", h: 70, size: 24, leaf: "#A9B5A6" } },

  { id: "davidia", nom: "Arbre aux mouchoirs", latin: "Davidia involucrata", famille: "Nyssacées",
    origine: "Chine", tier: 3, wiki: "Davidia involucrata",
    desc: "Arbre étonnant qui se couvre en mai de grandes bractées blanches pendantes, comme des mouchoirs accrochés aux branches.",
    faits: [
      "Ses bractées blanches font penser à des mouchoirs… ou à des colombes posées sur les branches.",
      "Il porte le nom du père Armand David, missionnaire et naturaliste français, qui l'a découvert en Chine en 1869.",
      "Il ne fleurit souvent qu'après une dizaine d'années, voire plus.",
    ],
    culture: { expo: "Mi-ombre", sol: "Frais et profond", floraison: "Mai" },
    draw: { type: "tree", c1: "#4E8A4A", c2: "#FFFFFF", h: 145, flowers: "handkerchief", leaf: "#4E8A4A" } },

  { id: "strelitzia", nom: "Oiseau de paradis", latin: "Strelitzia reginae", famille: "Strélitziacées",
    origine: "Afrique du Sud", tier: 3, wiki: "Strelitzia reginae",
    desc: "Plante tropicale dont la fleur orange et bleue ressemble à la tête d'un oiseau exotique coiffé d'une crête.",
    faits: [
      "Sa fleur imite une tête d'oiseau à crête orange, posée sur un bec vert.",
      "Elle est dédiée à la reine Charlotte, née duchesse de Mecklembourg-Strelitz.",
      "Les oiseaux qui se posent dessus pour boire le nectar ouvrent la fleur et se couvrent de pollen.",
    ],
    culture: { expo: "Soleil", sol: "Riche et drainé (véranda en climat froid)", floraison: "Hiver et printemps" },
    draw: { type: "strelitzia", c1: "#F28A1E", c2: "#3C5BC8", h: 120, leaf: "#3F7A58" } },

  // ───────────────────────────── Rares ─────────────────────────────
  { id: "meconopsis", nom: "Pavot bleu de l'Himalaya", latin: "Meconopsis betonicifolia", famille: "Papavéracées",
    origine: "Himalaya, Tibet et Yunnan", tier: 4, wiki: "Meconopsis betonicifolia",
    desc: "Pavot d'un bleu ciel presque irréel, rêve de nombreux jardiniers car il est très difficile à réussir.",
    faits: [
      "C'est l'un des très rares pavots d'un bleu pur.",
      "Il est réputé capricieux : il exige fraîcheur, humidité et des étés pas trop chauds.",
      "Il a été popularisé en Europe au début du XXe siècle par les expéditions des « chasseurs de plantes ».",
    ],
    culture: { expo: "Mi-ombre", sol: "Frais, acide et humifère", floraison: "Juin" },
    draw: { type: "poppy", c1: "#6FA8E8", c2: "#F2C230", h: 120, size: 26, leaf: "#7E9B73", stems: 2 } },

  { id: "sabot_venus", nom: "Sabot de Vénus", latin: "Cypripedium calceolus", famille: "Orchidacées",
    origine: "Europe et Asie", tier: 4, wiki: "Sabot de Vénus",
    desc: "La plus spectaculaire des orchidées sauvages d'Europe, avec son sabot jaune entouré de pétales pourpres torsadés.",
    faits: [
      "C'est la plus grande orchidée sauvage d'Europe, et une espèce protégée en France.",
      "Sa graine, fine comme de la poussière, ne germe qu'avec l'aide d'un champignon du sol.",
      "Il peut falloir une dizaine d'années entre la graine et la première fleur.",
    ],
    culture: { expo: "Mi-ombre (sous-bois clairs)", sol: "Calcaire et frais", floraison: "Mai à juin" },
    draw: { type: "slipper", c1: "#F2CF2E", c2: "#6E2A2A", h: 100, leaf: "#4D8A4F" } },

  { id: "dionee", nom: "Dionée attrape-mouche", latin: "Dionaea muscipula", famille: "Droséracées",
    origine: "Caroline du Nord et du Sud (États-Unis)", tier: 4, wiki: "Dionaea muscipula",
    desc: "Plante carnivore dont les feuilles se referment comme des mâchoires sur les insectes imprudents.",
    faits: [
      "À l'état sauvage, elle ne pousse que dans une petite région autour de Wilmington, en Caroline (États-Unis).",
      "Son piège ne se ferme que si deux de ses poils sensibles sont touchés en moins d'une trentaine de secondes.",
      "Darwin la considérait comme « l'une des plantes les plus merveilleuses du monde ».",
    ],
    culture: { expo: "Plein soleil", sol: "Tourbe blonde, eau de pluie uniquement", floraison: "Repos hivernal au frais" },
    draw: { type: "dionaea", c1: "#7CB342", c2: "#C62828", h: 60, leaf: "#7CB342" } },

  { id: "wollemia", nom: "Pin de Wollemi", latin: "Wollemia nobilis", famille: "Araucariacées",
    origine: "Australie (Nouvelle-Galles du Sud)", tier: 4, wiki: "Wollemia nobilis",
    desc: "Conifère que l'on croyait éteint depuis des millions d'années, découvert vivant en 1994 dans un canyon australien.",
    faits: [
      "Connu seulement par des fossiles, il a été découvert vivant en 1994 dans un canyon près de Sydney.",
      "Il reste moins d'une centaine d'arbres adultes sauvages, dont l'emplacement est tenu secret.",
      "Lors des grands incendies de 2019-2020, les pompiers ont réussi à protéger le dernier bosquet sauvage.",
    ],
    culture: { expo: "Mi-ombre", sol: "Bien drainé, légèrement acide", floraison: "Conifère (pas de fleurs)" },
    draw: { type: "conifer", c1: "#3F6B4B", c2: "#5E8C67", h: 150, leaf: "#3F6B4B" } },

  { id: "welwitschia", nom: "Welwitschia", latin: "Welwitschia mirabilis", famille: "Welwitschiacées",
    origine: "Désert du Namib (Namibie et Angola)", tier: 4, wiki: "Welwitschia mirabilis",
    desc: "Plante du désert à l'allure de pieuvre, qui ne produit que deux feuilles dans toute sa très longue vie.",
    faits: [
      "Elle n'a que deux feuilles dans toute sa vie : elles poussent sans jamais s'arrêter et s'effilochent au vent.",
      "Certaines welwitschias auraient plus de 1 000 ans.",
      "Dans le désert du Namib, elle profite de l'humidité des brouillards venus de l'océan.",
    ],
    culture: { expo: "Plein soleil, chaleur", sol: "Sableux, très drainé", floraison: "Presque impossible hors serre" },
    draw: { type: "welwitschia", c1: "#5F7F3E", c2: "#B5653A", h: 30, leaf: "#5F7F3E" } },

  { id: "puya", nom: "Reine des Andes", latin: "Puya raimondii", famille: "Broméliacées",
    origine: "Andes (Pérou et Bolivie)", tier: 4, wiki: "Puya raimondii",
    desc: "Géante des hauts plateaux andins qui attend des décennies avant de dresser un immense épi de milliers de fleurs, puis meurt.",
    faits: [
      "Elle met plusieurs dizaines d'années, parfois jusqu'à 80 ou 100 ans, avant de fleurir une seule fois, puis meurt.",
      "Son épi de fleurs peut dépasser 7 mètres de haut et porter des milliers de fleurs.",
      "Elle pousse entre 3 000 et 4 800 mètres d'altitude.",
    ],
    culture: { expo: "Plein soleil, haute altitude", sol: "Rocailleux", floraison: "Une seule fois dans sa vie" },
    draw: { type: "puya", c1: "#DCE5C0", c2: "#7E9A62", h: 170, leaf: "#7E9A62" } },

  // ───────────────────────────── Légendaires ─────────────────────────────
  { id: "rafflesia", nom: "Rafflésie d'Arnold", latin: "Rafflesia arnoldii", famille: "Rafflésiacées",
    origine: "Sumatra et Bornéo", tier: 5, wiki: "Rafflesia arnoldii",
    desc: "La plus grande fleur du monde, qui surgit directement du sol de la forêt tropicale, sans feuilles ni tige.",
    faits: [
      "Sa fleur peut atteindre environ 1 mètre de diamètre et peser près de 10 kg.",
      "Elle n'a ni feuilles, ni tige, ni racines : c'est un parasite qui vit caché dans une liane.",
      "Elle sent la viande pourrie pour attirer les mouches qui la pollinisent.",
    ],
    culture: { expo: "Forêt tropicale humide", sol: "Vit dans sa liane hôte", floraison: "Impossible à cultiver" },
    draw: { type: "rafflesia", c1: "#B8322A", c2: "#F1E2D0", h: 0, leaf: "#4E7A3B" } },

  { id: "arum_titan", nom: "Arum titan", latin: "Amorphophallus titanum", famille: "Aracées",
    origine: "Sumatra", tier: 5, wiki: "Amorphophallus titanum",
    desc: "Une inflorescence géante qui peut dépasser la taille d'un homme et dont chaque floraison attire les foules dans les jardins botaniques.",
    faits: [
      "Elle forme la plus grande inflorescence non ramifiée du monde, qui peut dépasser 3 mètres.",
      "Elle ne fleurit qu'après plusieurs années, et la floraison ne s'épanouit que 24 à 48 heures.",
      "Son spadice chauffe et libère une odeur de cadavre qui attire les insectes pollinisateurs.",
    ],
    culture: { expo: "Serre tropicale chaude et humide", sol: "Énorme tubercule (parfois plus de 100 kg)", floraison: "Tous les quelques années" },
    draw: { type: "titan", c1: "#7A1F3D", c2: "#E8D9A8", h: 175, leaf: "#4E7A3B" } },

  { id: "orchidee_fantome", nom: "Orchidée fantôme", latin: "Dendrophylax lindenii", famille: "Orchidacées",
    origine: "Floride et Cuba", tier: 5, wiki: "Dendrophylax lindenii",
    desc: "Orchidée sans feuilles dont la fleur blanche semble flotter dans l'air des marais de Floride.",
    faits: [
      "Elle n'a pas de feuilles : ses racines vertes, collées aux troncs, font la photosynthèse.",
      "Sa fleur blanche semble flotter dans le vide, d'où son nom.",
      "Son éperon à nectar est si long que seuls de grands papillons de nuit à longue trompe peuvent la polliniser.",
    ],
    culture: { expo: "Marais boisés, ombre", sol: "Fixée aux troncs", floraison: "Presque impossible à cultiver" },
    draw: { type: "ghost", c1: "#FFFFFF", c2: "#7A6A55", h: 120, leaf: "#8FA37C" } },

  { id: "cafe_marron", nom: "Café marron", latin: "Ramosmania rodriguesii", famille: "Rubiacées",
    origine: "Île Rodrigues (Maurice)", tier: 5, wiki: "Ramosmania rodriguesii",
    desc: "Petit arbuste de la famille du caféier, revenu de nulle part : on le croyait disparu à jamais.",
    faits: [
      "On le croyait éteint jusqu'à ce qu'un seul pied sauvage soit retrouvé en 1980.",
      "Des boutures envoyées aux jardins botaniques de Kew, à Londres, ont permis de le sauver.",
      "Il a fallu des années aux botanistes de Kew pour réussir enfin à obtenir des graines.",
    ],
    culture: { expo: "Climat tropical", sol: "Conservé en jardins botaniques", floraison: "Fleurs blanches en étoile" },
    draw: { type: "shrub", c1: "#FFFFFF", c2: "#F3EBD8", h: 105, leaf: "#2F5E3A", star: true } },

  { id: "middlemist", nom: "Camélia « Middlemist's Red »", latin: "Camellia japonica 'Middlemist's Red'", famille: "Théacées",
    origine: "Chine (rapporté à Londres en 1804)", tier: 5, wiki: "en:Middlemist's Red",
    desc: "Peut-être la fleur la plus rare du monde : on n'en connaît que deux exemplaires.",
    faits: [
      "Il a été rapporté de Chine en 1804 par le pépiniériste londonien John Middlemist.",
      "On n'en connaît que deux exemplaires : l'un dans une serre de Chiswick House à Londres, l'autre à Waitangi, en Nouvelle-Zélande.",
      "Malgré son nom, ses fleurs sont plutôt rose foncé que rouges.",
    ],
    culture: { expo: "Serre fraîche", sol: "Acide et frais", floraison: "Février à avril" },
    draw: { type: "rose", c1: "#D9466B", c2: "#B02A50", h: 110, size: 28, leaf: "#245E35", camellia: true } },

  { id: "encephalartos", nom: "Cycas de Wood", latin: "Encephalartos woodii", famille: "Zamiacées",
    origine: "Afrique du Sud", tier: 5, wiki: "Encephalartos woodii",
    desc: "La plante la plus solitaire du monde : un seul individu sauvage a jamais été trouvé.",
    faits: [
      "Un seul pied sauvage a jamais été trouvé, en 1895, dans la forêt de Ngoye en Afrique du Sud.",
      "C'était un mâle : tous les exemplaires du monde sont des clones de ce pied, et il n'a jamais pu faire de graines.",
      "Les cycas comme lui existaient déjà au temps des dinosaures.",
    ],
    culture: { expo: "Soleil", sol: "Drainé (jardins botaniques)", floraison: "Cônes, pas de fleurs" },
    draw: { type: "cycad", c1: "#3E6B3A", c2: "#C9A24A", h: 140, leaf: "#3E6B3A" } },
];

const PLANT_BY_ID = Object.fromEntries(PLANTS.map(p => [p.id, p]));

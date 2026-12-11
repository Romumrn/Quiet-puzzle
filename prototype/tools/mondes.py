# Les soixante-dix mondes, dans l'ordre de la carte.
#
# La couleur change A CHAQUE monde, sur un cycle court de dix teintes :
# rose, violet, bleu, bleu ciel, vert, jaune, doré, orange, rouge, blanc.
# Soixante-dix mondes font donc exactement sept tours, et chaque dixième monde
# (blanc) revient naturellement sur le rose du suivant.
#
# Les mondes 31 à 50 (quatrième et cinquième tours) reprennent le sujet en
# plantes à fleurs de plus en plus exotiques (orchidée, passiflore, monstera,
# oiseau de paradis, bananier...), en gardant le même nom que REALMS et la
# même teinte de papier que leur position dans le cycle.
#
# Les mondes 51 à 70 (sixième et septième tours) reviennent à de vraies fleurs
# précieuses et lumineuses (pois de senteur, clématite, pivoine, lotus...),
# dessinées pleines et bien visibles, sur des feuilles vertes franches. Leur
# sujet n'est plus « small X » comme plus haut : sur papier pâle (ciel, vert,
# blanc, doré), de petites fleurs pâles disparaissent, il a donc fallu les
# écrire « many clearly visible ... in full bloom », et dire la couleur franche
# (bleu cobalt, vert foncé pour les blancs). Chaque ligne porte le texte exact
# qui a donné l'image retenue ; ne le « corrigez » pas sans régénérer.
# Les noms de 51 à 70 sont provisoires, tant que IDENTITY ne les a pas repris.
#
# Colonnes : clé, nom affiché, sujet à dessiner, palette des fleurs,
#            puis (couleur du papier en RVB, teinte HSL du monde).
#
# L'ordre de cette table est celui de `REALMS` dans generator/realms.js et celui
# des règles `.realm:nth-child()` dans styles/main.css : les trois doivent
# rester alignés.

# Chaque teinte porte son papier (RVB) et son angle HSL. L'angle alimente `--h`
# dans REALMS : sans lui, un monde vert garderait le halo rose de l'ancienne
# organisation. Il ne touche pas aux couleurs des blocs, qui viennent de
# `palette` et restent inchangées.
ROSE   = ((248, 234, 238), 345)
VIOLET = ((240, 232, 246), 275)
BLEU   = ((228, 233, 246), 225)
CIEL   = ((226, 239, 247), 200)
VERT   = ((230, 242, 233), 145)
JAUNE  = ((247, 243, 219),  55)
DORE   = ((246, 236, 214),  40)
ORANGE = ((250, 232, 218),  25)
ROUGE  = ((250, 230, 228),   5)
BLANC  = ((246, 242, 236),  30)

MONDES = [
    # — premier tour —
    ("01", "Peaceful Sakura", "small soft pink sakura blossoms",              "dusty pink and blush pastel colours",        ROSE),
    ("02", "Wisteria Veil",   "long hanging wisteria clusters in pale mauve", "soft mauve and lavender pastel colours",     VIOLET),
    ("03", "Blue Lys",        "small pale blue lily flowers",                "powder blue and periwinkle pastel colours",  BLEU),
    ("04", "Forget Me Not",   "tiny pale sky blue forget me not flowers",    "pale sky blue pastel colours",               CIEL),
    ("05", "Eucalyptus Calm", "small round sage eucalyptus leaves",          "soft sage green pastel colours",             VERT),
    ("06", "Mimosa Sun",      "tiny round fluffy yellow mimosa flowers",     "mimosa yellow and pale wheat pastel colours",JAUNE),
    ("07", "Golden Ginkgo",   "small golden fan shaped ginkgo leaves",       "warm gold and pale amber pastel colours",    DORE),
    ("08", "Autumn Elm",      "small orange elm leaves",                     "soft orange and terracotta pastel colours",  ORANGE),
    ("09", "Winter Maple",    "small red maple leaves",                      "muted crimson and dusty rose pastel colours",ROUGE),
    ("10", "Apple Blossom",   "small white apple blossoms with pale hearts", "creamy white and soft blush pastel colours", BLANC),
    # — deuxième tour —
    ("11", "Quiet Camellia",  "small pink camellia flowers",                 "soft rose and powder pink pastel colours",   ROSE),
    ("12", "Lilac Drift",     "small lilac flower clusters",                 "soft lilac pastel colours",                  VIOLET),
    ("13", "Cornflower Blue", "small blue cornflowers",                      "cornflower blue pastel colours",             BLEU),
    ("14", "Morning Glory",   "small pale blue morning glory flowers",       "soft sky blue pastel colours",               CIEL),
    ("15", "Sage Fern",       "small delicate fern fronds",                  "pale sage and celadon pastel colours",       VERT),
    ("16", "Honey Acacia",    "small honey yellow acacia flowers",           "honey yellow and cream pastel colours",      JAUNE),
    ("17", "Amber Birch",     "small amber birch leaves",                    "amber and pale wheat pastel colours",        DORE),
    ("18", "Apricot Branch",  "small apricot coloured leaves",               "soft apricot pastel colours",                ORANGE),
    ("19", "Red Berry",       "tiny red berries on bare twigs",              "soft red and pale rose pastel colours",      ROUGE),
    ("20", "Snow Willow",     "slender willow twigs under soft snow",        "white and pale blue grey pastel colours",    BLANC),
    # — troisième tour —
    ("21", "Blush Plum",      "small deep pink plum blossoms",               "deep blush pink and soft rose pastel colours",ROSE),
    ("22", "Lavender Field",  "small lavender flower spikes",                "lavender and pale violet pastel colours",    VIOLET),
    ("23", "Blue Hydrangea",  "small blue hydrangea florets",                "soft blue and periwinkle pastel colours",    BLEU),
    ("24", "Winter Frost",    "tiny frosted buds under light snow",          "cool pale blue and white pastel colours",    CIEL),
    ("25", "Bamboo Breeze",   "slender bamboo leaves",                       "soft bamboo green pastel colours",           VERT),
    ("26", "Yellow Broom",    "small yellow broom flowers",                  "bright pale yellow pastel colours",          JAUNE),
    ("27", "Wheat Field",     "slender golden wheat ears",                   "golden wheat and pale straw pastel colours", DORE),
    ("28", "Copper Beech",    "small copper beech leaves",                   "copper and warm orange pastel colours",      ORANGE),
    ("29", "Crimson Vine",    "small crimson vine leaves",                   "crimson and dusty red pastel colours",       ROUGE),
    ("30", "Silver Mist",     "tiny silver grey seed pods",                  "silver grey and pale pearl pastel colours",  BLANC),
    # — quatrième tour : plantes à fleurs exotiques —
    ("31", "Ivory Magnolia",  "small pink phalaenopsis orchid blossoms",     "soft blush pink and ivory pastel colours",   ROSE),
    ("32", "Dusk Iris",       "small violet passionflower blooms",           "soft violet and plum pastel colours",        VIOLET),
    ("33", "Deep Cornflower", "small blue vanda orchid flowers",             "deep cornflower blue pastel colours",        BLEU),
    ("34", "Pale Larkspur",   "small pale blue plumbago flowers",            "pale powder blue pastel colours",            CIEL),
    ("35", "Moss Cedar",      "small monstera deliciosa leaves",             "soft moss green pastel colours",             VERT),
    ("36", "Late Mimosa",     "small yellow heliconia flowers",              "warm mimosa yellow pastel colours",          JAUNE),
    ("37", "Bronze Ginkgo",   "small golden banana flower bracts",           "bronze and warm gold pastel colours",        DORE),
    ("38", "Ember Maple",     "small orange bird of paradise flowers",       "ember orange pastel colours",                ORANGE),
    ("39", "Garnet Sorrel",   "small red anthurium flowers",                 "garnet red pastel colours",                  ROUGE),
    ("40", "Frost Aster",     "small white frangipani flowers",              "frosted white pastel colours",               BLANC),
    # — cinquième tour : encore plus exotique —
    ("41", "Winter Peony",    "small pink torch ginger flowers",             "soft peony pink pastel colours",             ROSE),
    ("42", "Violet Thistle",  "small violet bougainvillea bracts",           "soft thistle violet pastel colours",         VIOLET),
    ("43", "Indigo Flax",     "small blue agapanthus flowers",               "indigo blue pastel colours",                 BLEU),
    ("44", "Glacier Sage",    "small pale lavender blue jacaranda blossoms", "glacier pale blue pastel colours",           CIEL),
    ("45", "Pine Shadow",     "small tropical areca palm fronds",            "soft pine green pastel colours",             VERT),
    ("46", "Amber Reed",      "small yellow hibiscus flowers",               "amber yellow pastel colours",                JAUNE),
    ("47", "Rust Alder",      "small bronze ti plant leaves",                "rust and bronze pastel colours",             DORE),
    ("48", "Cinder Rowan",    "small orange canna lily flowers",             "cinder orange pastel colours",               ORANGE),
    ("49", "Crimson Yew",     "small red king protea flowers",               "crimson red pastel colours",                 ROUGE),
    ("50", "Last Light",      "small white bird of paradise flowers",        "soft ivory white pastel colours",            BLANC),
    # — sixième tour : fleurs précieuses, bien visibles —
    ("51", "Sweet Pea",         "many clearly visible pink sweet pea flowers, ruffled butterfly shaped blossoms along a curling stem, with green leaves and tendrils",
                                "soft rose and blush pink pastel colours with fresh green",                  ROSE),
    ("52", "Violet Clematis",   "many clearly visible violet clematis flowers in full bloom, large star shaped blossoms with pointed petals and green leaves",
                                "soft violet and lilac pastel colours with fresh green",                     VIOLET),
    ("53", "Delphinium Blue",   "many clearly visible blue delphinium flowers, dense spikes of blue blossoms with green leaves",
                                "delicate cornflower blue pastel colours with fresh green",                  BLEU),
    ("54", "Bluebell Wood",     "many large bright blue bluebell flowers, deep sky blue drooping bell shaped blossoms along an arching stem, with green leaves",
                                "saturated sky blue and cobalt blue pastel colours with fresh green",        CIEL),
    ("55", "Hop Garden",        "many clearly visible papery pale green hop cones hanging in clusters like small pine cones, with dark green leaves",
                                "pale green and soft olive pastel colours",                                  VERT),
    ("56", "Butter Freesia",    "many clearly visible yellow freesia flowers, funnel shaped blossoms along a curved stem with green leaves",
                                "soft butter yellow pastel colours with fresh green",                        JAUNE),
    ("57", "Golden Ranunculus", "many large golden ranunculus flowers in full bloom, round layered petal blossoms in deep golden yellow, with dark green leaves",
                                "saturated golden yellow and amber pastel colours with fresh green",         DORE),
    ("58", "Nasturtium Glow",   "many clearly visible orange nasturtium flowers in full bloom with round green leaves",
                                "soft orange and apricot pastel colours with fresh green",                   ORANGE),
    ("59", "Scarlet Poppy",     "many clearly visible red poppy flowers in full bloom with soft silky petals and green leaves",
                                "soft red and pale rose pastel colours with fresh green",                    ROUGE),
    ("60", "White Gardenia",    "many clearly visible white gardenia flowers in full bloom with glossy dark green leaves",
                                "white and deep green pastel colours",                                       BLANC),
    # — septième tour : fleurs précieuses, bien visibles —
    ("61", "Silk Peony",        "many clearly visible pink peony flowers in full bloom, large layered ruffled blossoms with green leaves",
                                "soft peony pink pastel colours with fresh green",                           ROSE),
    ("62", "Plum Anemone",      "many clearly visible violet anemone flowers in full bloom with dark purple centres and green leaves",
                                "soft violet and plum pastel colours with fresh green",                      VIOLET),
    ("63", "Indigo Iris",       "many clearly visible blue iris flowers in full bloom, with sword shaped green leaves",
                                "indigo and soft blue pastel colours with fresh green",                      BLEU),
    ("64", "Grape Hyacinth",    "many large bright blue grape hyacinth flowers, dense clusters of deep blue bell blossoms, with dark green leaves",
                                "saturated sky blue and cobalt blue pastel colours with dark green leaves",  CIEL),
    ("65", "Celadon Hellebore", "many clearly visible pale green hellebore flowers with pink blushed edges, wide open cup shaped blossoms, with dark green leaves",
                                "pale celadon green and blush pink pastel colours",                          VERT),
    ("66", "Spring Daffodil",   "many clearly visible pale yellow daffodil flowers with trumpet centres and green leaves",
                                "pale lemon yellow pastel colours with fresh green",                         JAUNE),
    ("67", "Sunflower Field",   "many large golden sunflowers in full bloom, golden yellow petals with brown centres, with dark green leaves",
                                "saturated golden yellow and amber pastel colours with fresh green",         DORE),
    ("68", "Coral Dahlia",      "many clearly visible orange dahlia flowers in full bloom, round layered blossoms with green leaves",
                                "soft orange and coral pastel colours with fresh green",                     ORANGE),
    ("69", "Velvet Rose",       "many clearly visible deep red rose flowers in full bloom, layered petal blossoms with dark green leaves",
                                "saturated crimson red pastel colours with fresh green",                     ROUGE),
    ("70", "White Lotus",       "large clearly visible white lotus flowers in full bloom with pink tipped petals, and round green lotus leaves",
                                "white, soft pink and fresh green pastel colours",                           BLANC),
]

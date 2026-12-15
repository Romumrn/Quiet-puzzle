# Les quatre-vingt-dix mondes dessinés, dans l'ordre de la carte.
#
# La couleur change A CHAQUE monde, sur un cycle court de dix teintes :
# rose, violet, bleu, bleu ciel, vert, jaune, doré, orange, rouge, blanc.
# Quatre-vingt-dix mondes font donc exactement neuf tours, et chaque dixième monde
# (blanc) revient naturellement sur le rose du suivant.
#
# Les mondes 31 à 50 (quatrième et cinquième tours) reprennent le sujet en
# plantes à fleurs de plus en plus exotiques (orchidée, passiflore, monstera,
# oiseau de paradis, bananier...), en gardant le même nom que REALMS et la
# même teinte de papier que leur position dans le cycle.
#
# Les mondes 51 à 100 (sixième au dixième tour) reviennent à de vraies fleurs
# précieuses et lumineuses (pois de senteur, clématite, pivoine, lotus...),
# dessinées pleines et bien visibles, sur des feuilles vertes franches. Leur
# sujet n'est plus « small X » comme plus haut : sur papier pâle (ciel, vert,
# blanc, doré), de petites fleurs pâles disparaissent, il a donc fallu les
# écrire « many clearly visible ... in full bloom », et dire la couleur franche
# (bleu cobalt, vert foncé pour les blancs). Chaque ligne porte le texte exact
# qui a donné l'image retenue ; ne le « corrigez » pas sans régénérer.
# Les noms de 51 à 100 sont provisoires, tant que IDENTITY ne les a pas repris.
#
# À partir du 51, des insectes (papillons, abeilles, libellules, coccinelles)
# volent autour des fleurs : c'est ce qui marque ce nouvel arc, les cinquante
# mondes de 51 à 100. Ils ne sont pas dans le prompt, le modèle les dessine trop
# petits : tools/insectes.py les dessine à part et les pose sur la branche. Leurs
# couleurs suivent celles des fleurs de leur monde ; voir INSECTES, en bas.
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
    # — huitième et neuvième tours : fleurs précieuses, et les insectes arrivent —
    ("71", "Pink Magnolia", "many clearly visible pink magnolia flowers in full bloom, large cup shaped blossoms on bare twigs, with green leaves",
         "soft rose and blush pink pastel colours with fresh green", ROSE),
    ("72", "Pansy", "many clearly visible deep violet pansy flowers in full bloom, velvety blossoms with dark centres, with green leaves",
         "saturated violet and plum pastel colours with fresh green", VIOLET),
    ("73", "Blue Poppy", "many clearly visible blue poppy flowers in full bloom, silky sky blue petals with golden centres, with green leaves",
         "delicate cornflower blue pastel colours with fresh green", BLEU),
    ("74", "Chicory", "many large bright blue chicory flowers, deep sky blue daisy shaped blossoms along a slender stem, with green leaves",
         "saturated sky blue and cobalt blue pastel colours with fresh green", CIEL),
    ("75", "Olive Grove", "many clearly visible olive branches with slender silvery green leaves and small green olives, with dark green leaves",
         "pale green and soft olive pastel colours", VERT),
    ("76", "Forsythia", "many clearly visible bright yellow forsythia flowers in full bloom along arching bare twigs, with green leaves, with a honey bee flying near the flowers, small, delicate and clearly visible",
         "saturated lemon yellow pastel colours with fresh green", JAUNE),
    ("77", "Golden Chain", "many large golden laburnum flowers, long hanging clusters of deep golden yellow blossoms, with dark green leaves, with honey bees flying near the flowers, small, delicate and clearly visible",
         "saturated golden yellow and amber pastel colours with fresh green", DORE),
    ("78", "Marigold", "many clearly visible orange marigold flowers in full bloom, round ruffled blossoms with green leaves",
         "soft orange and apricot pastel colours with fresh green", ORANGE),
    ("79", "Red Tulip", "many clearly visible deep red tulip flowers in full bloom, cup shaped blossoms with long green leaves",
         "saturated crimson red pastel colours with fresh green", ROUGE),
    ("80", "White Jasmine", "many clearly visible white jasmine flowers in full bloom, small star shaped blossoms, with glossy dark green leaves",
         "white and deep green pastel colours", BLANC),
    # — neuvième tour —
    ("81", "Pink Cosmos", "many clearly visible pink cosmos flowers in full bloom, flat daisy shaped blossoms with yellow centres, with feathery green leaves",
         "soft rose and blush pink pastel colours with fresh green", ROSE),
    ("82", "Crocus", "many clearly visible violet crocus flowers in full bloom, goblet shaped blossoms with orange centres, with thin green leaves",
         "saturated violet and lilac pastel colours with fresh green", VIOLET),
    ("83", "Lupin", "many clearly visible blue lupin flowers, tall dense spikes of blue and violet blossoms with green leaves",
         "delicate cornflower blue pastel colours with fresh green", BLEU),
    ("84", "Blue Sage", "many large bright blue salvia flowers, slender spikes of deep azure blue blossoms, with green leaves",
         "saturated sky blue and cobalt blue pastel colours with dark green leaves", CIEL),
    ("85", "Ivy", "many clearly visible ivy leaves, lobed glossy leaves along a climbing vine, with dark green leaves",
         "pale green and soft olive pastel colours", VERT),
    ("86", "Buttercup", "many clearly visible bright yellow buttercup flowers in full bloom, glossy cup shaped blossoms, with green leaves, with a honey bee flying near the flowers, small, delicate and clearly visible",
         "saturated lemon yellow pastel colours with fresh green", JAUNE),
    ("87", "Rudbeckia", "many large golden black eyed susan flowers in full bloom, golden yellow petals with dark brown centres, with dark green leaves, with a fuzzy bumblebee flying near the flowers, small, delicate and clearly visible",
         "saturated golden yellow and amber pastel colours with fresh green", DORE),
    ("88", "Tiger Lily", "many clearly visible orange tiger lily flowers in full bloom, spotted curled petals, with green leaves",
         "soft orange and apricot pastel colours with fresh green", ORANGE),
    ("89", "Amaryllis", "many clearly visible deep red amaryllis flowers in full bloom, large trumpet shaped blossoms, with green leaves",
         "saturated crimson red pastel colours with fresh green", ROUGE),
    ("90", "White Camellia", "many clearly visible white camellia flowers in full bloom, layered petal blossoms with golden centres, with glossy dark green leaves",
         "white and deep green pastel colours", BLANC),
    # — dixième tour : fin des cinquante mondes d'insectes (51 à 100) —
    ("91", "Pink Carnation", "many clearly visible pink carnation flowers in full bloom, frilled petal blossoms with slender green leaves",
         "soft rose and blush pink pastel colours with fresh green", ROSE),
    ("92", "Violet Aster", "many clearly visible violet aster flowers in full bloom, daisy shaped blossoms with yellow centres and green leaves",
         "soft violet and lilac pastel colours with fresh green", VIOLET),
    ("93", "Columbine", "many clearly visible blue columbine flowers in full bloom, spurred bell shaped blossoms with lobed green leaves",
         "delicate cornflower blue pastel colours with fresh green", BLEU),
    ("94", "Sky Scabious", "many large bright blue scabious flowers, round pincushion blossoms of deep sky blue on thin stems, with green leaves",
         "saturated sky blue and cobalt blue pastel colours with fresh green", CIEL),
    ("95", "Oak Leaves", "many clearly visible oak leaves with deep lobes and small brown acorns, with dark green leaves",
         "pale green and soft olive pastel colours", VERT),
    ("96", "Lemon Branch", "many clearly visible yellow lemons hanging on a branch among small white blossoms, with glossy green leaves",
         "saturated lemon yellow pastel colours with fresh green", JAUNE),
    ("97", "Honeysuckle", "many large golden honeysuckle flowers, long tubular blossoms in clusters of deep golden yellow, with dark green leaves",
         "saturated golden yellow and amber pastel colours with fresh green", DORE),
    ("98", "Orange Zinnia", "many clearly visible orange zinnia flowers in full bloom, round layered blossoms with green leaves",
         "soft orange and coral pastel colours with fresh green", ORANGE),
    ("99", "Coral Blossom", "many clearly visible red cherries hanging in pairs on thin stalks, with green leaves",
         "saturated crimson red pastel colours with fresh green", ROUGE),
    ("100", "White Peony", "many clearly visible white peony flowers in full bloom, large layered blossoms with glossy dark green leaves",
         "white and deep green pastel colours", BLANC),
]

# Les insectes de chaque monde : [(nom du sprite, échelle), ...]. Les noms sont ceux de
# SPRITES dans tools/insectes.py. L'échelle 1 est le grand insecte près des fleurs,
# 0.62 le petit plus bas ; une coccinelle peut en avoir trois. Les couleurs suivent
# celles des fleurs ; le jaune des abeilles reste aux mondes jaunes et dorés.
INSECTES = {
    "51": [("A", 1), ("A", .62)],             "61": [("S", 1), ("A", .62)],
    "52": [("J", 1), ("J", .62)],             "62": [("R", 1), ("J", .62)],
    "53": [("M", 1), ("M", .62)],             "63": [("C", 1), ("M", .62)],
    "54": [("D", 1), ("D", .62)],             "64": [("C", 1), ("D", .62)],
    "55": [("K", 1), ("E", 1), ("E", .8)],    "65": [("K", 1), ("E", .9), ("E", .7)],
    "56": [("L", 1), ("F", .62)],             "66": [("F", 1), ("L", .62)],
    "57": [("F2", 1), ("B", .62)],            "67": [("B", 1), ("F", .62)],
    "58": [("G", 1), ("G", .62)],             "68": [("G", 1), ("G", .62)],
    "59": [("E", 1.2), ("H", .7), ("E", .8)], "69": [("H", 1), ("E", 1), ("E", .8)],
    "60": [("I", 1), ("I", .62)],             "70": [("I", 1), ("I", .62)],
    "71": [("A", 1), ("A", .62)],             "81": [("A", 1), ("S", .62)],
    "72": [("J", 1), ("J", .62)],             "82": [("R", 1), ("J", .62)],
    "73": [("C", 1), ("C", .62)],             "83": [("M", 1), ("C", .62)],
    "74": [("D", 1), ("D", .62)],             "84": [("C", 1), ("D", .62)],
    "75": [("E", 1.3), ("E", 1), ("E", .8)],  "85": [("K", 1), ("E", 1), ("E", .8)],
    "76": [("F", 1), ("F", .62)],             "86": [("L", 1), ("L", .62)],
    "77": [("F2", 1), ("F", .62)],            "87": [("B", 1), ("B", .62)],
    "78": [("G", 1), ("G", .62)],             "88": [("G", 1), ("G", .62)],
    "79": [("E", 1.3), ("E", 1), ("E", .8)],  "89": [("H", 1), ("E", 1), ("E", .8)],
    "80": [("I", 1), ("I", .62)],             "90": [("I", 1), ("I", .62)],
    "91": [("A", 1), ("S", .62)],             "96": [("L", 1), ("F", .62)],
    "92": [("J", 1), ("R", .62)],             "97": [("F2", 1), ("B", .62)],
    "93": [("M", 1), ("C", .62)],             "98": [("G", 1), ("G", .62)],
    "94": [("D", 1), ("C", .62)],             "99": [("E", 1.3), ("H", .7), ("E", .8)],
    "95": [("K", 1), ("E", 1), ("E", .8)],    "100": [("I", 1), ("I", .62)],
}

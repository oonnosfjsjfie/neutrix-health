#!/usr/bin/env python3
"""
Builds frontend/assets/food/foods.json for the Food Checker.

Every food has ONE fixed serving (grams or ml) and nutrients per 100 g as eaten.
Sources (the "src" code on each food):
  I = IFCT 2017, Indian Food Composition Tables (National Institute of Nutrition)
  U = USDA FoodData Central
  R = typical Kerala home recipe, worked out from IFCT 2017 / USDA ingredient values
  L = typical packet label
  W = WHO formula (ORS)
GI values are only filled where a published value exists (Atkinson et al., International Tables of
Glycemic Index 2021). Everything else is None - the checker then uses the carbohydrate amount instead.

Values are approximate (recipes vary from house to house). A dietitian should review this file before
it is relied on; the page says so.

Run:  python3 tool/build_foods.py
"""
import json, os

FOODS = []
# nutrients per 100 g: kcal, protein, carbs, added/free sugar, fat, saturated fat, fibre,
#                      sodium mg, potassium mg, phosphorus mg, fluid ml
def F(id, en, ml, al, cat, sv, m_en, m_ml, n, tags='', alg='', tex='normal', gi=None, src='R', caff=0, cu='kl'):
    kcal, p, c, s, f, sf, fib, na, k, ph, fl = n
    FOODS.append({
        'id': id, 'en': en, 'ml': ml, 'al': al, 'cat': cat, 'g': sv, 'm': [m_en, m_ml],
        'n': {'kcal': kcal, 'p': p, 'c': c, 's': s, 'f': f, 'sf': sf, 'fib': fib, 'na': na, 'k': k, 'ph': ph, 'fl': fl},
        'tags': [t for t in tags.split() if t], 'alg': [a for a in alg.split() if a], 'tex': tex, 'gi': gi, 'src': src, 'caff': caff, 'cu': cu,
    })

# ---------------- Breakfast ----------------
F('puttu', 'Puttu (rice)', 'അരിപ്പുട്ട്', 'puttu rice puttu', 'breakfast', 150, '1 piece', '1 കുറ്റി', (190, 3.6, 37, 0, 3.5, 2.8, 2.2, 120, 75, 70, 0), 'coconut')
F('puttu_wheat', 'Wheat puttu', 'ഗോതമ്പ് പുട്ട്', 'gothambu puttu', 'breakfast', 150, '1 piece', '1 കുറ്റി', (200, 6, 36, 0, 3.8, 2.9, 4.5, 120, 170, 140, 0), 'coconut', 'gluten')
F('puttu_ragi', 'Ragi puttu', 'റാഗി പുട്ട്', 'panjipullu puttu finger millet', 'breakfast', 150, '1 piece', '1 കുറ്റി', (180, 4, 34, 0, 3.5, 2.8, 4, 110, 190, 130, 0), 'coconut calcium')
F('appam', 'Appam (palappam)', 'അപ്പം (പാലപ്പം)', 'palappam vellayappam', 'breakfast', 120, '2 pieces', '2 എണ്ണം', (165, 3, 33, 2, 2, 1.5, 0.8, 180, 60, 50, 0), 'coconut', tex='soft')
F('idiyappam', 'Idiyappam', 'ഇടിയപ്പം', 'string hoppers noolappam', 'breakfast', 120, '3 pieces', '3 എണ്ണം', (150, 2.8, 33, 0, 0.5, 0.1, 0.8, 90, 40, 45, 0), tex='soft')
F('idli', 'Idli', 'ഇഡ്ഡലി', 'iddali idly', 'breakfast', 80, '2 idlis', '2 എണ്ണം', (145, 4.5, 29, 0, 0.6, 0.1, 1.5, 250, 70, 60, 0), tex='soft')
F('dosa', 'Dosa (plain)', 'ദോശ', 'dosha dosai', 'breakfast', 80, '1 dosa', '1 എണ്ണം', (168, 4, 28, 0, 4.5, 0.8, 1.2, 240, 80, 65, 0))
F('masala_dosa', 'Masala dosa', 'മസാല ദോശ', 'masala dosha', 'breakfast', 180, '1 dosa', '1 എണ്ണം', (190, 3.8, 28, 0, 7, 1.5, 2, 330, 220, 70, 0), 'potato')
F('uttapam', 'Uttapam', 'ഊത്തപ്പം', 'oothappam', 'breakfast', 120, '1 piece', '1 എണ്ണം', (160, 4.5, 27, 0, 4, 0.8, 1.8, 250, 130, 70, 0))
F('upma', 'Upma (rava)', 'ഉപ്പുമാവ്', 'uppumavu rava upma', 'breakfast', 150, '1 cup', '1 കപ്പ്', (150, 3.5, 22, 0, 5, 1, 1.5, 300, 60, 40, 0), '', 'gluten', tex='soft')
F('chapati', 'Chapati', 'ചപ്പാത്തി', 'chappathi roti phulka', 'breakfast', 80, '2 chapatis', '2 എണ്ണം', (263, 8.5, 50, 0, 3.5, 0.7, 6, 250, 200, 180, 0), '', 'gluten', gi=62)
F('parotta', 'Kerala parotta', 'പൊറോട്ട', 'porotta paratha barotta', 'breakfast', 100, '1 parotta', '1 എണ്ണം', (320, 7, 45, 0, 13, 5, 1.8, 380, 100, 90, 0), 'maida trans', 'gluten')
F('poori', 'Poori', 'പൂരി', 'puri', 'breakfast', 60, '2 pooris', '2 എണ്ണം', (360, 7, 44, 0, 17, 3, 3, 300, 120, 110, 0), 'fried', 'gluten')
F('pathiri', 'Pathiri', 'പത്തിരി', 'ari pathiri', 'breakfast', 80, '2 pathiris', '2 എണ്ണം', (190, 3, 40, 0, 1.5, 1, 1, 150, 40, 40, 0), tex='soft')
F('oats', 'Oats porridge with milk', 'ഓട്സ് കഞ്ഞി (പാൽ)', 'oats kanji oatmeal', 'breakfast', 200, '1 bowl', '1 പാത്രം', (90, 4, 13, 0, 2.5, 1, 1.5, 45, 150, 120, 75), 'calcium', 'milk gluten', tex='soft', gi=55)
F('ragi_kurukku', 'Ragi porridge (no sugar)', 'റാഗി കുറുക്ക് (പഞ്ചസാര ഇല്ലാതെ)', 'ragi kurukku panjipullu', 'breakfast', 200, '1 bowl', '1 പാത്രം', (75, 2.5, 12, 0, 2, 1, 1.2, 30, 130, 90, 75), 'calcium', 'milk', tex='soft')
F('kanji', 'Rice kanji', 'കഞ്ഞി', 'kanji rice porridge conjee', 'breakfast', 300, '1 bowl', '1 പാത്രം', (45, 0.9, 10, 0, 0.1, 0, 0.2, 120, 15, 15, 85), tex='soft')
F('kanji_payar', 'Kanji with green gram', 'കഞ്ഞിയും പയറും', 'kanji payar', 'breakfast', 350, '1 bowl', '1 പാത്രം', (70, 3, 13, 0, 0.5, 0.2, 1.8, 150, 110, 60, 65), tex='soft')
F('bread_white', 'White bread', 'വൈറ്റ് ബ്രെഡ്', 'bread slice', 'breakfast', 50, '2 slices', '2 കഷണം', (265, 8.5, 49, 5, 3.3, 0.7, 2.7, 490, 120, 100, 0), 'maida processed', 'gluten', tex='soft', gi=75, src='L')
F('bread_brown', 'Whole wheat bread', 'ഗോതമ്പ് ബ്രെഡ്', 'brown bread atta bread', 'breakfast', 56, '2 slices', '2 കഷണം', (250, 12, 42, 5, 3.5, 0.7, 6, 450, 250, 200, 0), 'processed', 'gluten', tex='soft', src='L')

# ---------------- Rice ----------------
F('rice_white', 'White rice', 'ചോറ് (വെള്ള അരി)', 'chor choru rice sapad', 'rice', 200, '1 plate', '1 പ്ലേറ്റ്', (130, 2.7, 28, 0, 0.3, 0.1, 0.4, 2, 35, 43, 0), tex='soft', gi=73, src='U')
F('rice_matta', 'Matta rice (Kerala red rice)', 'കുത്തരി ചോറ്', 'kuthari matta red rice choru', 'rice', 200, '1 plate', '1 പ്ലേറ്റ്', (120, 2.6, 26, 0, 0.5, 0.1, 1.5, 2, 70, 75, 0), tex='soft', src='I')
F('rice_brown', 'Brown rice', 'ബ്രൗൺ റൈസ്', 'brown rice', 'rice', 200, '1 plate', '1 പ്ലേറ്റ്', (112, 2.3, 23.5, 0, 0.8, 0.2, 1.8, 5, 79, 83, 0), gi=68, src='U')
F('biryani', 'Chicken biryani', 'ചിക്കൻ ബിരിയാണി', 'biriyani thalassery malabar', 'rice', 350, '1 plate', '1 പ്ലേറ്റ്', (180, 7.5, 22, 0, 7, 2.5, 0.8, 380, 150, 100, 0), 'spicy')
F('ghee_rice', 'Ghee rice', 'നെയ്‌ച്ചോറ്', 'neichoru neychoru', 'rice', 200, '1 plate', '1 പ്ലേറ്റ്', (190, 3, 28, 0, 7, 4.5, 0.5, 250, 50, 45, 0))
F('curd_rice', 'Curd rice', 'തൈര് സാദം', 'thayir sadam curd rice', 'rice', 200, '1 bowl', '1 പാത്രം', (120, 3, 18, 0, 3.8, 2.2, 0.4, 250, 80, 60, 0), '', 'milk', tex='soft')
F('fried_rice', 'Veg fried rice', 'വെജ് ഫ്രൈഡ് റൈസ്', 'fried rice chinese', 'rice', 250, '1 plate', '1 പ്ലേറ്റ്', (170, 3.5, 26, 0, 5.5, 1, 1.2, 500, 90, 60, 0), 'processed', 'soy')

# ---------------- Curries & vegetables ----------------
F('sambar', 'Sambar', 'സാമ്പാർ', 'sambhar', 'curry', 150, '1 bowl', '1 പാത്രം', (65, 3, 9, 0, 2, 0.4, 2.5, 330, 220, 55, 70), 'sour', tex='soft')
F('rasam', 'Rasam', 'രസം', 'rasam', 'curry', 150, '1 cup', '1 കപ്പ്', (25, 1, 4, 0, 0.8, 0.2, 0.5, 350, 120, 20, 90), 'spicy sour', tex='liquid')
F('parippu', 'Parippu curry (dal)', 'പരിപ്പ് കറി', 'dal parippu', 'curry', 150, '1 bowl', '1 പാത്രം', (110, 6, 14, 0, 3.5, 1.8, 3, 280, 280, 120, 55), tex='soft')
F('kadala', 'Kadala curry', 'കടലക്കറി', 'chickpea kadala black chana', 'curry', 150, '1 bowl', '1 പാത്രം', (150, 7, 17, 0, 6, 4, 6, 350, 300, 140, 40), 'coconut spicy', gi=28)
F('cherupayar', 'Cherupayar curry (green gram)', 'ചെറുപയർ കറി', 'payar moong green gram', 'curry', 150, '1 bowl', '1 പാത്രം', (120, 7, 15, 0, 3.5, 2.5, 5, 300, 330, 130, 45), 'coconut')
F('avial', 'Avial', 'അവിയൽ', 'aviyal', 'curry', 150, '1 bowl', '1 പാത്രം', (110, 2.5, 9, 0, 7.5, 6, 3, 250, 260, 55, 0), 'coconut', 'milk')
F('thoran_cabbage', 'Cabbage thoran', 'കാബേജ് തോരൻ', 'cabbage thoran', 'curry', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (90, 2, 8, 0, 6, 5, 3, 220, 190, 40, 0), 'coconut vitK_low')
F('thoran_beans', 'Beans thoran', 'ബീൻസ് തോരൻ', 'beans thoran payar thoran', 'curry', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (90, 2.2, 8, 0, 6, 5, 3.5, 220, 220, 45, 0), 'coconut')
F('cheera', 'Cheera thoran (amaranth)', 'ചീര തോരൻ', 'cheera red spinach amaranth', 'curry', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (80, 3.5, 6, 0, 5.5, 4.5, 3, 230, 450, 60, 0), 'coconut vitK oxalate iron')
F('palak', 'Palak (spinach) curry', 'പാലക് കറി', 'palak spinach saag', 'curry', 120, '1 small bowl', '1 ചെറിയ പാത്രം', (90, 3, 6, 0, 6, 1.5, 2.5, 300, 470, 50, 0), 'vitK oxalate iron')
F('muringa', 'Drumstick leaves thoran', 'മുരിങ്ങയില തോരൻ', 'muringayila moringa', 'curry', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (110, 6, 9, 0, 6, 5, 4, 220, 350, 80, 0), 'coconut vitK iron calcium')
F('olan', 'Olan', 'ഓലൻ', 'olan ash gourd', 'curry', 150, '1 bowl', '1 പാത്രം', (70, 2, 7, 0, 4, 3.5, 2, 200, 230, 40, 30), 'coconut', tex='soft')
F('pulissery', 'Pulissery / moru curry', 'പുളിശ്ശേരി / മോര് കറി', 'moru curry kalan pulisseri', 'curry', 150, '1 bowl', '1 പാത്രം', (70, 2.2, 6, 0, 4, 3, 0.8, 280, 150, 60, 70), 'coconut sour', 'milk', tex='soft')
F('erissery', 'Erissery (pumpkin)', 'എരിശ്ശേരി', 'erisseri mathanga pumpkin', 'curry', 150, '1 bowl', '1 പാത്രം', (110, 3.5, 13, 0, 5, 4, 3.5, 240, 280, 70, 0), 'coconut')
F('koottu', 'Koottu curry', 'കൂട്ടുകറി', 'kootu curry', 'curry', 150, '1 bowl', '1 പാത്രം', (130, 4.5, 14, 0, 6, 5, 4.5, 260, 260, 90, 0), 'coconut')
F('vendakka', 'Okra (vendakka) stir fry', 'വെണ്ടയ്ക്ക മെഴുക്കുപുരട്ടി', 'vendakka bhindi ladies finger mezhukkupuratti', 'curry', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (110, 2, 8, 0, 8, 1, 3.5, 200, 260, 55, 0))
F('stew_veg', 'Vegetable stew (ishtu)', 'വെജിറ്റബിൾ സ്റ്റ്യൂ (ഇഷ്ടു)', 'ishtu stew', 'curry', 150, '1 bowl', '1 പാത്രം', (100, 2, 9, 0, 6.5, 5.5, 2, 250, 260, 45, 40), 'coconut potato', tex='soft')
F('pavakka', 'Bitter gourd thoran', 'പാവയ്ക്ക തോരൻ', 'pavakka karela bitter gourd', 'curry', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (95, 2.5, 7, 0, 6.5, 5.5, 3, 200, 280, 55, 0), 'coconut')
F('raw_papaya_thoran', 'Raw papaya thoran', 'പപ്പായ തോരൻ (പച്ച)', 'kappalanga omakka papaya thoran', 'curry', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (70, 1, 8, 0, 4, 3.5, 2.5, 200, 200, 15, 0), 'coconut raw_papaya')
F('kappa', 'Tapioca (boiled)', 'കപ്പ പുഴുങ്ങിയത്', 'kappa cassava tapioca maracheeni', 'curry', 200, '1 bowl', '1 പാത്രം', (155, 1.2, 37, 0, 0.3, 0.1, 1.8, 150, 270, 27, 0), tex='soft')
F('kappa_puzhukku', 'Kappa puzhukku', 'കപ്പ പുഴുക്ക്', 'kappa vevichathu mashed tapioca', 'curry', 200, '1 bowl', '1 പാത്രം', (165, 1.4, 35, 0, 3, 2.5, 2.5, 220, 260, 35, 0), 'coconut', tex='soft')
F('potato', 'Potato (boiled)', 'ഉരുളക്കിഴങ്ങ് (പുഴുങ്ങിയത്)', 'potato urulakizhangu aloo', 'curry', 150, '1 medium', '1 ഇടത്തരം', (87, 1.9, 20, 0, 0.1, 0, 1.8, 5, 380, 44, 0), 'potato', tex='soft', gi=78, src='U')
F('sweet_potato', 'Sweet potato (boiled)', 'മധുരക്കിഴങ്ങ് (പുഴുങ്ങിയത്)', 'madhurakizhangu sweet potato', 'curry', 150, '1 medium', '1 ഇടത്തരം', (76, 1.4, 18, 0, 0.1, 0, 2.5, 27, 230, 32, 0), tex='soft', gi=63, src='U')
F('chutney', 'Coconut chutney', 'തേങ്ങ ചട്ണി', 'chutney chammanthi wet', 'curry', 40, '2 tablespoons', '2 ടേബിൾസ്പൂൺ', (200, 2.5, 7, 0, 18, 15, 5, 400, 240, 70, 0), 'coconut', tex='soft')
F('chammanthi', 'Dry chammanthi', 'ചമ്മന്തി (ഉണക്ക)', 'chammanthi podi chutney powder', 'curry', 30, '1 tablespoon', '1 ടേബിൾസ്പൂൺ', (280, 3, 10, 0, 25, 21, 7, 900, 300, 80, 0), 'coconut spicy')
F('pickle_mango', 'Mango pickle', 'മാങ്ങ അച്ചാർ', 'manga achar pickle kadumanga', 'curry', 15, '1 teaspoon', '1 ടീസ്പൂൺ', (160, 1, 8, 0, 14, 2, 2, 2500, 150, 20, 0), 'pickle spicy sour')
F('pickle_lime', 'Lime pickle', 'നാരങ്ങ അച്ചാർ', 'naranga achar lemon pickle', 'curry', 15, '1 teaspoon', '1 ടീസ്പൂൺ', (120, 1, 10, 0, 8, 1, 3, 2800, 120, 20, 0), 'pickle spicy sour citrus')
F('pappadam', 'Pappadam (fried)', 'പപ്പടം', 'pappadam papad appalam', 'curry', 10, '1 pappadam', '1 എണ്ണം', (450, 18, 45, 0, 22, 4, 7, 1800, 600, 250, 0), 'fried processed')
F('salad', 'Salad (cucumber, carrot, onion)', 'സാലഡ്', 'salad', 'curry', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (25, 1, 5, 0, 0.2, 0, 1.8, 30, 180, 25, 0))
F('cucumber', 'Cucumber', 'വെള്ളരിക്ക', 'vellarikka cucumber', 'curry', 100, '1 cup slices', '1 കപ്പ് കഷണം', (15, 0.7, 3.6, 0, 0.1, 0, 0.5, 2, 147, 24, 95), src='U')
F('tomato', 'Tomato (raw)', 'തക്കാളി', 'thakkali tomato', 'curry', 100, '1 medium', '1 ഇടത്തരം', (18, 0.9, 3.9, 0, 0.2, 0, 1.2, 5, 237, 24, 0), 'sour', src='U')
F('carrot', 'Carrot (raw)', 'കാരറ്റ്', 'carrot', 'curry', 80, '1 medium', '1 ഇടത്തരം', (41, 0.9, 10, 0, 0.2, 0, 2.8, 69, 320, 35, 0), gi=39, src='U')
F('beetroot', 'Beetroot (boiled)', 'ബീറ്റ്റൂട്ട്', 'beetroot beet', 'curry', 80, '1/2 cup', '1/2 കപ്പ്', (44, 1.7, 10, 0, 0.2, 0, 2, 77, 305, 38, 0), 'oxalate', tex='soft', src='U')
F('soya','Soya chunks curry', 'സോയ ചങ്ക്സ് കറി', 'soya meal maker', 'curry', 150, '1 bowl', '1 പാത്രം', (150, 12, 10, 0, 6, 1.5, 4, 380, 380, 200, 30), 'spicy', 'soy')

# ---------------- Egg, meat & fish ----------------
F('egg_boiled', 'Boiled egg', 'പുഴുങ്ങിയ മുട്ട', 'mutta egg boiled', 'meat', 50, '1 egg', '1 മുട്ട', (155, 12.6, 1.1, 0, 10.6, 3.3, 0, 125, 126, 172, 0), '', 'egg', tex='soft', src='U')
F('egg_white', 'Egg whites (boiled)', 'മുട്ടയുടെ വെള്ള', 'egg white', 'meat', 66, '2 egg whites', '2 മുട്ടയുടെ വെള്ള', (52, 11, 0.7, 0, 0.2, 0, 0, 166, 163, 15, 0), '', 'egg', tex='soft', src='U')
F('omelette', 'Omelette', 'ഓംലെറ്റ്', 'omlet omelet', 'meat', 70, '1 egg omelette', '1 മുട്ട', (170, 11, 2, 0, 13, 3, 0.3, 300, 150, 160, 0), '', 'egg', tex='soft')
F('egg_roast', 'Egg roast', 'മുട്ട റോസ്റ്റ്', 'mutta roast egg curry', 'meat', 120, '1 egg with masala', '1 മുട്ട + മസാല', (160, 6.5, 6, 0, 12, 2.5, 1.5, 380, 200, 100, 0), 'spicy', 'egg')
F('chicken_curry', 'Chicken curry', 'ചിക്കൻ കറി', 'kozhi curry chicken', 'meat', 150, '1 bowl (3-4 pieces)', '1 പാത്രം (3-4 കഷണം)', (165, 14, 4, 0, 10.5, 4, 1, 380, 230, 140, 30), 'spicy coconut')
F('chicken_stew', 'Chicken stew', 'ചിക്കൻ സ്റ്റ്യൂ', 'chicken ishtu', 'meat', 150, '1 bowl', '1 പാത്രം', (150, 12, 5, 0, 9, 6, 1, 330, 220, 120, 40), 'coconut', tex='soft')
F('chicken_fry', 'Chicken fry', 'ചിക്കൻ ഫ്രൈ', 'kozhi varuthathu chicken 65 fried chicken', 'meat', 100, '4-5 pieces', '4-5 കഷണം', (260, 22, 8, 0, 15, 3.5, 0.5, 550, 250, 190, 0), 'fried spicy')
F('chicken_grilled', 'Grilled / boiled chicken (no skin)', 'ഗ്രിൽഡ് / പുഴുങ്ങിയ ചിക്കൻ', 'chicken breast grilled boiled', 'meat', 100, '1 piece (palm size)', '1 കഷണം (ഉള്ളംകൈ വലുപ്പം)', (165, 31, 0, 0, 3.6, 1, 0, 150, 256, 228, 0), tex='soft', src='U')
F('chicken_soup', 'Chicken clear soup', 'ചിക്കൻ സൂപ്പ്', 'chicken soup clear', 'meat', 250, '1 bowl', '1 പാത്രം', (25, 3, 1, 0, 1, 0.3, 0, 300, 80, 35, 95), tex='clear')
F('chicken_liver', 'Chicken liver roast', 'ചിക്കൻ ലിവർ റോസ്റ്റ്', 'liver karal', 'meat', 80, '1 small bowl', '1 ചെറിയ പാത്രം', (190, 20, 3, 0, 11, 3, 0.5, 400, 260, 300, 0), 'organ purine_high vitA_high iron spicy')
F('beef_fry', 'Beef fry (ularthiyathu)', 'ബീഫ് ഉലർത്തിയത്', 'beef fry ularthiyathu irachi', 'meat', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (290, 24, 5, 0, 19, 7, 1, 500, 320, 200, 0), 'redmeat purine_med spicy coconut')
F('beef_curry', 'Beef curry', 'ബീഫ് കറി', 'beef curry irachi curry', 'meat', 150, '1 bowl', '1 പാത്രം', (190, 16, 4, 0, 12, 5, 0.8, 380, 260, 150, 30), 'redmeat purine_med spicy')
F('mutton_curry', 'Mutton curry', 'മട്ടൺ കറി', 'mutton aadu goat curry', 'meat', 150, '1 bowl', '1 പാത്രം', (200, 15, 4, 0, 14, 6, 0.8, 380, 250, 150, 30), 'redmeat purine_med spicy')
F('fish_curry', 'Fish curry (kudampuli, red)', 'മീൻ കറി (കുടംപുളി)', 'meen curry fish curry kudampuli', 'fish', 150, '1 bowl (2 pieces)', '1 പാത്രം (2 കഷണം)', (120, 12, 3, 0, 6.5, 1.2, 0.8, 450, 250, 160, 30), 'spicy sour', 'fish')
F('fish_molee', 'Fish molee (coconut milk)', 'മീൻ മോളി', 'fish moilee molee', 'fish', 150, '1 bowl (2 pieces)', '1 പാത്രം (2 കഷണം)', (140, 12, 4, 0, 8.5, 6.5, 0.6, 380, 260, 160, 40), 'coconut', 'fish', tex='soft')
F('fish_fry', 'Fish fry', 'മീൻ വറുത്തത്', 'meen varuthathu fish fry ayala mathi fry', 'fish', 80, '2 pieces', '2 കഷണം', (230, 21, 3, 0, 15, 3.5, 0.5, 550, 330, 280, 0), 'fried spicy', 'fish')
F('fish_steamed', 'Steamed / grilled fish', 'ആവിയിൽ വേവിച്ച / ഗ്രിൽഡ് മീൻ', 'steamed fish grilled fish', 'fish', 100, '1 piece (palm size)', '1 കഷണം (ഉള്ളംകൈ വലുപ്പം)', (110, 21, 0, 0, 2.5, 0.6, 0, 150, 350, 220, 0), '', 'fish', tex='soft', src='U')
F('mathi_curry', 'Sardine (mathi) curry', 'മത്തി കറി', 'mathi chaala sardine curry', 'fish', 150, '1 bowl (3 fish)', '1 പാത്രം (3 മീൻ)', (150, 14, 3, 0, 9, 2.5, 0.8, 450, 280, 240, 30), 'purine_high spicy sour', 'fish')
F('karimeen', 'Karimeen pollichathu', 'കരിമീൻ പൊള്ളിച്ചത്', 'karimeen pearl spot pollichathu', 'fish', 150, '1 fish', '1 മീൻ', (180, 18, 4, 0, 10.5, 3, 0.8, 450, 300, 200, 0), 'spicy', 'fish')
F('neymeen_fry', 'Seer fish (neymeen) fry', 'നെയ്മീൻ വറുത്തത്', 'neymeen king fish seer fish', 'fish', 80, '1 piece', '1 കഷണം', (220, 22, 3, 0, 13, 3, 0.5, 500, 400, 260, 0), 'fried spicy mercury_mod', 'fish')
F('sravu', 'Shark (sravu) curry', 'സ്രാവ് കറി', 'sravu shark', 'fish', 150, '1 bowl', '1 പാത്രം', (130, 16, 3, 0, 6, 1.5, 0.6, 450, 220, 180, 30), 'spicy mercury_high', 'fish')
F('prawn', 'Prawn roast', 'ചെമ്മീൻ റോസ്റ്റ്', 'chemmeen prawn shrimp konju', 'fish', 100, '1 small bowl', '1 ചെറിയ പാത്രം', (180, 18, 5, 0, 10, 2, 1, 650, 220, 230, 0), 'purine_med spicy', 'shellfish')
F('crab', 'Crab curry', 'ഞണ്ട് കറി', 'njandu crab', 'fish', 150, '1 bowl', '1 പാത്രം', (120, 13, 3.5, 0, 6, 3, 0.6, 500, 250, 200, 30), 'spicy coconut', 'shellfish')
F('dry_fish', 'Dried fish fry', 'ഉണക്കമീൻ വറുത്തത്', 'unakka meen karuvadu dry fish', 'fish', 30, '1 small piece', '1 ചെറിയ കഷണം', (320, 50, 2, 0, 12, 3, 0, 3500, 600, 600, 0), 'salted fried purine_med', 'fish')

# ---------------- Milk & curd ----------------
F('milk', 'Milk (toned)', 'പാൽ', 'paal milk', 'dairy', 200, '1 glass', '1 ഗ്ലാസ്', (58, 3.1, 4.7, 0, 3, 1.9, 0, 45, 150, 95, 88), 'calcium', 'milk', tex='liquid', gi=39, src='I')
F('curd', 'Curd (plain)', 'തൈര്', 'thairu yogurt dahi', 'dairy', 100, '1 small cup', '1 ചെറിയ കപ്പ്', (60, 3.1, 4.7, 0, 3, 2, 0, 45, 140, 90, 0), 'calcium', 'milk', tex='soft', src='I')
F('buttermilk', 'Buttermilk (salted, sambharam)', 'സംഭാരം / മോര്', 'moru sambharam buttermilk chaas', 'dairy', 200, '1 glass', '1 ഗ്ലാസ്', (20, 1, 1.8, 0, 0.6, 0.4, 0, 200, 60, 40, 95), '', 'milk', tex='liquid')
F('paneer', 'Paneer', 'പനീർ', 'paneer cottage cheese', 'dairy', 50, '5-6 cubes', '5-6 കഷണം', (265, 18, 1.2, 0, 21, 13, 0, 30, 100, 260, 0), 'calcium', 'milk', tex='soft', src='I')
F('paneer_masala', 'Paneer butter masala', 'പനീർ ബട്ടർ മസാല', 'paneer butter masala', 'dairy', 150, '1 bowl', '1 പാത്രം', (200, 8, 8, 2, 15, 8, 1, 400, 180, 160, 0), '', 'milk')
F('cheese', 'Cheese slice (processed)', 'ചീസ് സ്ലൈസ്', 'cheese', 'dairy', 20, '1 slice', '1 സ്ലൈസ്', (300, 18, 5, 0, 23, 14, 0, 1200, 100, 700, 0), 'processed phos_add', 'milk', tex='soft', src='L')

# ---------------- Snacks ----------------
F('pazham_pori', 'Pazham pori (banana fritter)', 'പഴംപൊരി', 'pazhampori ethakkappam banana fritter', 'snack', 70, '1 piece', '1 എണ്ണം', (280, 3, 38, 3, 13, 2.5, 2, 60, 300, 40, 0), 'fried maida', 'gluten')
F('uzhunnu_vada', 'Uzhunnu vada', 'ഉഴുന്നുവട', 'medu vada uzhunnu vada', 'snack', 40, '1 vada', '1 എണ്ണം', (300, 9, 30, 0, 16, 2.5, 4, 400, 300, 180, 0), 'fried')
F('parippu_vada', 'Parippu vada', 'പരിപ്പുവട', 'parippu vada dal vada', 'snack', 40, '1 vada', '1 എണ്ണം', (330, 11, 32, 0, 17, 2.5, 6, 400, 350, 200, 0), 'fried')
F('banana_chips', 'Banana chips', 'ഏത്തക്ക ഉപ്പേരി', 'kaya varuthathu chips upperi', 'snack', 30, '1 small handful', '1 പിടി', (520, 2.3, 58, 0, 32, 28, 4, 450, 550, 50, 0), 'fried coconut')
F('samosa', 'Samosa', 'സമോസ', 'samosa', 'snack', 60, '1 samosa', '1 എണ്ണം', (310, 5, 32, 0, 18, 3.5, 3, 450, 250, 70, 0), 'fried maida trans potato', 'gluten')
F('egg_puff', 'Egg puffs', 'മുട്ട പഫ്സ്', 'puffs egg puffs bakery', 'snack', 90, '1 puff', '1 എണ്ണം', (330, 8, 28, 0, 21, 10, 1.2, 450, 120, 100, 0), 'maida trans', 'egg gluten')
F('cutlet', 'Chicken cutlet', 'ചിക്കൻ കട്‌ലറ്റ്', 'cutlet', 'snack', 60, '1 cutlet', '1 എണ്ണം', (240, 12, 18, 0, 13, 2.5, 1.5, 450, 250, 130, 0), 'fried potato', 'gluten')
F('unniyappam', 'Unniyappam', 'ഉണ്ണിയപ്പം', 'unniappam', 'snack', 50, '2 pieces', '2 എണ്ണം', (330, 4, 50, 18, 13, 6, 2, 30, 250, 70, 0), 'fried sweet')
F('kozhukatta', 'Kozhukatta', 'കൊഴുക്കട്ട', 'kozhukatta modak', 'snack', 80, '2 pieces', '2 എണ്ണം', (200, 3, 35, 10, 5, 4.5, 2.5, 40, 120, 60, 0), 'sweet coconut', tex='soft')
F('achappam', 'Achappam', 'അച്ചപ്പം', 'achappam rose cookie', 'snack', 30, '3 pieces', '3 എണ്ണം', (480, 7, 55, 15, 25, 14, 1, 50, 120, 100, 0), 'fried sweet coconut', 'egg')
F('murukku', 'Murukku', 'മുറുക്ക്', 'murukku chakli', 'snack', 30, '1 small handful', '1 പിടി', (520, 9, 55, 0, 30, 6, 4, 600, 200, 150, 0), 'fried')
F('peanuts', 'Roasted peanuts (salted)', 'കപ്പലണ്ടി (ഉപ്പിട്ട്)', 'kappalandi nilakadala groundnut peanut', 'snack', 30, '1 small handful', '1 പിടി', (585, 24, 16, 0, 50, 7, 8, 400, 650, 360, 0), '', 'peanut')
F('almonds', 'Almonds (unsalted)', 'ബദാം', 'badam almond', 'snack', 15, '10 almonds', '10 എണ്ണം', (580, 21, 9, 0, 50, 3.8, 12, 1, 730, 480, 0), 'calcium', 'treenut', src='U')
F('cashew', 'Cashew nuts', 'കശുവണ്ടി', 'kasuvandi cashew andiparippu', 'snack', 15, '8 cashews', '8 എണ്ണം', (553, 18, 30, 0, 44, 7.8, 3.3, 12, 660, 590, 0), '', 'treenut', src='U')
F('walnuts', 'Walnuts', 'വാൾനട്ട്', 'walnut akhrot', 'snack', 15, '4 halves', '4 പകുതി', (654, 15, 7, 0, 65, 6, 6.7, 2, 441, 346, 0), '', 'treenut', src='U')
F('chips', 'Potato chips (packet)', 'പൊട്ടറ്റോ ചിപ്സ് (പാക്കറ്റ്)', 'lays chips crisps', 'snack', 30, '1 small packet', '1 ചെറിയ പാക്കറ്റ്', (540, 6.5, 53, 0, 34, 10, 4, 550, 1270, 150, 0), 'fried processed potato', src='L')
F('noodles', 'Instant noodles', 'ഇൻസ്റ്റന്റ് നൂഡിൽസ്', 'maggi noodles', 'snack', 250, '1 packet (cooked)', '1 പാക്കറ്റ് (വേവിച്ചത്)', (125, 2.6, 17, 0, 5, 2.3, 0.8, 450, 50, 40, 40), 'processed maida', 'gluten', tex='soft', src='L')
F('marie', 'Marie biscuits', 'മേരി ബിസ്കറ്റ്', 'marie biscuit', 'snack', 25, '4 biscuits', '4 എണ്ണം', (440, 8, 75, 22, 12, 6, 2, 350, 120, 100, 0), 'processed maida sweet', 'gluten', src='L')
F('cream_biscuit', 'Cream biscuits', 'ക്രീം ബിസ്കറ്റ്', 'cream biscuit bourbon', 'snack', 30, '3 biscuits', '3 എണ്ണം', (480, 5, 70, 35, 20, 10, 1.5, 300, 100, 80, 0), 'processed maida sweet trans', 'gluten milk', src='L')
F('rusk', 'Rusk', 'റസ്ക്', 'rusk', 'snack', 20, '2 pieces', '2 എണ്ണം', (410, 11, 72, 12, 8, 4, 3, 350, 150, 120, 0), 'processed maida sweet', 'gluten', src='L')

# ---------------- Sweets ----------------
F('pal_payasam', 'Pal payasam', 'പാൽ പായസം', 'payasam paal payasam kheer palada', 'sweet', 150, '1 cup', '1 കപ്പ്', (170, 4, 26, 18, 5.5, 3.5, 0.2, 50, 150, 100, 50), 'sweet', 'milk', tex='soft')
F('ada_pradhaman', 'Ada pradhaman', 'അട പ്രഥമൻ', 'pradhaman ada payasam', 'sweet', 150, '1 cup', '1 കപ്പ്', (210, 2, 32, 22, 8.5, 7.5, 1, 30, 250, 50, 45), 'sweet coconut', tex='soft')
F('ladoo', 'Ladoo', 'ലഡ്ഡു', 'laddu ladu boondi', 'sweet', 40, '1 ladoo', '1 എണ്ണം', (450, 6, 58, 40, 21, 9, 1, 60, 150, 100, 0), 'sweet fried')
F('gulab_jamun', 'Gulab jamun', 'ഗുലാബ് ജാമുൻ', 'gulab jamun', 'sweet', 80, '2 pieces', '2 എണ്ണം', (320, 4.5, 50, 38, 11, 5, 0.5, 60, 80, 80, 0), 'sweet fried', 'milk gluten', tex='soft')
F('halwa', 'Kozhikode halwa', 'കോഴിക്കോടൻ ഹൽവ', 'halwa', 'sweet', 50, '1 piece', '1 കഷണം', (380, 1, 65, 45, 14, 5, 0.5, 40, 30, 20, 0), 'sweet', 'treenut')
F('jaggery', 'Jaggery', 'ശർക്കര', 'sharkara jaggery gur vellam', 'sweet', 20, '1 small piece', '1 ചെറിയ കഷണം', (383, 0.4, 95, 95, 0.1, 0, 0, 30, 750, 40, 0), 'sweet', src='I')
F('sugar', 'Sugar', 'പഞ്ചസാര', 'panchasara sugar', 'sweet', 5, '1 teaspoon', '1 ടീസ്പൂൺ', (400, 0, 100, 100, 0, 0, 0, 1, 2, 0, 0), 'sweet', gi=65, src='U')
F('honey', 'Honey', 'തേൻ', 'then honey', 'sweet', 7, '1 teaspoon', '1 ടീസ്പൂൺ', (304, 0.3, 82, 82, 0, 0, 0.2, 4, 52, 4, 0), 'sweet', gi=61, src='U')
F('dark_choc', 'Dark chocolate', 'ഡാർക്ക് ചോക്ലേറ്റ്', 'chocolate', 'sweet', 20, '2 small squares', '2 ചെറിയ കഷണം', (550, 7.8, 45, 24, 43, 24, 11, 20, 715, 310, 0), 'sweet chocolate', 'milk', src='U', caff=15)
F('ice_cream', 'Ice cream', 'ഐസ്ക്രീം', 'icecream', 'sweet', 60, '1 scoop', '1 സ്കൂപ്പ്', (207, 3.5, 24, 21, 11, 7, 0.7, 80, 200, 105, 30), 'sweet', 'milk', tex='soft', src='U')
F('custard', 'Custard / pudding', 'കസ്റ്റാർഡ് / പുഡ്ഡിംഗ്', 'custard pudding caramel', 'sweet', 150, '1 cup', '1 കപ്പ്', (120, 3.5, 19, 12, 3.5, 2, 0, 60, 150, 90, 70), 'sweet', 'milk egg', tex='soft')
F('jelly', 'Jelly', 'ജെല്ലി', 'jelly jello', 'sweet', 120, '1 cup', '1 കപ്പ്', (62, 1.2, 14, 14, 0, 0, 0, 45, 2, 10, 85), 'sweet', tex='clear', src='L')

# ---------------- Fruits ----------------
F('banana', 'Banana (poovan / small)', 'പൂവൻ പഴം', 'pazham banana poovan njalipoovan kadali', 'fruit', 70, '1 small banana', '1 ചെറിയ പഴം', (100, 1.2, 24, 0, 0.3, 0.1, 2.4, 1, 360, 25, 0), tex='soft', gi=51, src='I')
F('nendran', 'Nendran banana (ripe)', 'നേന്ത്രപ്പഴം', 'ethapazham nendran ethakka', 'fruit', 150, '1 banana', '1 പഴം', (120, 1.2, 30, 0, 0.3, 0.1, 2.3, 2, 400, 30, 0), tex='soft', src='I')
F('nendran_steamed', 'Steamed nendran banana', 'പുഴുങ്ങിയ നേന്ത്രപ്പഴം', 'puzhungiya ethapazham steamed banana', 'fruit', 150, '1 banana', '1 പഴം', (120, 1.2, 30, 0, 0.3, 0.1, 2.3, 2, 380, 30, 0), tex='soft')
F('red_banana', 'Red banana (chenkadali)', 'ചെങ്കദളി', 'chenkadali red banana', 'fruit', 100, '1 banana', '1 പഴം', (100, 1.3, 24, 0, 0.3, 0.1, 2.6, 2, 400, 28, 0), tex='soft', src='I')
F('apple', 'Apple', 'ആപ്പിൾ', 'apple', 'fruit', 150, '1 medium', '1 ഇടത്തരം', (52, 0.3, 14, 0, 0.2, 0, 2.4, 1, 107, 11, 0), gi=36, src='U')
F('orange', 'Orange', 'ഓറഞ്ച്', 'orange narangam', 'fruit', 130, '1 medium', '1 ഇടത്തരം', (47, 0.9, 12, 0, 0.1, 0, 2.4, 0, 181, 14, 0), 'citrus sour', gi=43, src='U')
F('mosambi', 'Sweet lime (mosambi)', 'മുസമ്പി', 'mosambi musambi sweet lime', 'fruit', 150, '1 fruit', '1 എണ്ണം', (43, 0.8, 9.3, 0, 0.3, 0, 1.5, 2, 160, 20, 0), 'citrus', src='I')
F('grapefruit', 'Grapefruit / pomelo (babloos naranga)', 'ബബ്ലൂസ് നാരങ്ങ / ഗ്രേപ്ഫ്രൂട്ട്', 'babloos pomelo grapefruit kambili naranga', 'fruit', 150, '1 cup segments', '1 കപ്പ് അല്ലികൾ', (38, 0.8, 9.6, 0, 0.1, 0, 1, 0, 216, 17, 0), 'grapefruit citrus sour', src='U')
F('papaya', 'Papaya (ripe)', 'പപ്പായ (പഴുത്തത്)', 'omakka kappalanga papaya', 'fruit', 150, '1 cup pieces', '1 കപ്പ് കഷണം', (43, 0.5, 11, 0, 0.3, 0.1, 1.7, 8, 182, 10, 0), tex='soft', gi=60, src='U')
F('mango', 'Mango (ripe)', 'മാമ്പഴം', 'manga mango mambazham', 'fruit', 150, '1 cup pieces', '1 കപ്പ് കഷണം', (60, 0.8, 15, 0, 0.4, 0.1, 1.6, 1, 168, 14, 0), tex='soft', gi=51, src='U')
F('pineapple', 'Pineapple', 'കൈതച്ചക്ക', 'kaithachakka pineapple', 'fruit', 150, '1 cup pieces', '1 കപ്പ് കഷണം', (50, 0.5, 13, 0, 0.1, 0, 1.4, 1, 109, 8, 0), 'sour', gi=59, src='U')
F('watermelon', 'Watermelon', 'തണ്ണിമത്തൻ', 'thannimathan watermelon', 'fruit', 150, '1 cup pieces', '1 കപ്പ് കഷണം', (30, 0.6, 7.6, 0, 0.2, 0, 0.4, 1, 112, 11, 92), tex='soft', gi=76, src='U')
F('guava', 'Guava', 'പേരയ്ക്ക', 'perakka guava', 'fruit', 100, '1 medium', '1 ഇടത്തരം', (68, 2.6, 14, 0, 1, 0.3, 5.4, 2, 417, 40, 0), src='U')
F('grapes', 'Grapes', 'മുന്തിരി', 'munthiri grapes', 'fruit', 100, '1 cup', '1 കപ്പ്', (69, 0.7, 18, 0, 0.2, 0.1, 0.9, 2, 191, 20, 0), gi=59, src='U')
F('pomegranate', 'Pomegranate', 'മാതളനാരങ്ങ', 'mathalanaranga pomegranate anar', 'fruit', 100, '1/2 cup seeds', '1/2 കപ്പ് അല്ലി', (83, 1.7, 19, 0, 1.2, 0.1, 4, 3, 236, 36, 0), src='U')
F('jackfruit', 'Jackfruit (ripe)', 'ചക്കപ്പഴം', 'chakka chakkapazham jackfruit', 'fruit', 100, '5 bulbs', '5 ചുള', (95, 1.7, 23, 0, 0.6, 0.2, 1.5, 2, 448, 21, 0), src='U')
F('chikoo', 'Sapota (chikoo)', 'സപ്പോട്ട', 'sapota chikku chikoo', 'fruit', 100, '1 fruit', '1 എണ്ണം', (83, 0.4, 20, 0, 1.1, 0.2, 5.3, 12, 193, 12, 0), tex='soft', src='U')
F('dates', 'Dates (dry)', 'ഈന്തപ്പഴം', 'eenthapazham dates khajoor', 'fruit', 24, '3 dates', '3 എണ്ണം', (282, 2.5, 75, 0, 0.4, 0, 8, 2, 656, 62, 0), 'iron', gi=42, src='U')
F('amla', 'Amla (gooseberry)', 'നെല്ലിക്ക', 'nellikka amla gooseberry', 'fruit', 30, '2 amlas', '2 എണ്ണം', (44, 0.9, 10, 0, 0.6, 0, 4.3, 1, 198, 27, 0), 'sour', src='U')
F('custard_apple', 'Custard apple', 'ആത്തച്ചക്ക', 'aathachakka seethapazham sitaphal', 'fruit', 100, '1/2 fruit', '1/2 എണ്ണം', (94, 2, 24, 0, 0.3, 0, 4.4, 9, 247, 21, 0), tex='soft', src='U')
F('starfruit', 'Star fruit (carambola)', 'ചതുരപ്പുളി / കാരമ്പോള', 'starfruit carambola chathurapuli', 'fruit', 90, '1 fruit', '1 എണ്ണം', (31, 1, 6.7, 0, 0.3, 0, 2.8, 2, 133, 12, 0), 'starfruit oxalate sour', src='U')
F('bilimbi', 'Bilimbi (irumban puli)', 'ഇരുമ്പൻ പുളി', 'irumban puli bilimbi pulichi', 'fruit', 30, '2-3 fruits', '2-3 എണ്ണം', (25, 0.6, 5, 0, 0.1, 0, 1, 2, 100, 10, 0), 'bilimbi oxalate sour')

# ---------------- Drinks & soups ----------------
F('coconut_water', 'Tender coconut water', 'കരിക്കിൻ വെള്ളം', 'karikku elaneer tender coconut water', 'drink', 250, '1 glass', '1 ഗ്ലാസ്', (19, 0.7, 3.7, 0, 0.2, 0.2, 0, 105, 250, 20, 95), tex='clear', src='U')
F('tea', 'Tea with milk and sugar', 'ചായ (പാലും പഞ്ചസാരയും)', 'chaya tea chai', 'drink', 150, '1 cup', '1 കപ്പ്', (40, 1, 6, 5, 1, 0.6, 0, 15, 60, 30, 95), 'caffeine', 'milk', tex='liquid', caff=30)
F('black_tea', 'Black tea (no sugar)', 'കട്ടൻ ചായ (പഞ്ചസാര ഇല്ലാതെ)', 'kattan chaya black tea', 'drink', 150, '1 cup', '1 കപ്പ്', (1, 0, 0.3, 0, 0, 0, 0, 3, 37, 1, 99), 'caffeine', tex='clear', src='U', caff=30)
F('coffee', 'Coffee with milk and sugar', 'കാപ്പി (പാലും പഞ്ചസാരയും)', 'kappi coffee', 'drink', 150, '1 cup', '1 കപ്പ്', (45, 1, 6.5, 5, 1.2, 0.8, 0, 15, 100, 30, 95), 'caffeine', 'milk', tex='liquid', caff=70)
F('lime_sweet', 'Lime juice with sugar', 'നാരങ്ങാവെള്ളം (മധുരം)', 'naranga vellam lime juice nimbu', 'drink', 250, '1 glass', '1 ഗ്ലാസ്', (30, 0, 8, 7, 0, 0, 0, 2, 20, 2, 95), 'citrus sour sweet', tex='clear')
F('lime_salt', 'Lime juice with salt', 'നാരങ്ങാവെള്ളം (ഉപ്പ്)', 'uppu naranga vellam salt lime soda', 'drink', 250, '1 glass', '1 ഗ്ലാസ്', (5, 0, 1, 0, 0, 0, 0, 200, 20, 2, 98), 'citrus sour', tex='clear')
F('sugarcane', 'Sugarcane juice', 'കരിമ്പിൻ ജ്യൂസ്', 'karimbu sugarcane juice', 'drink', 250, '1 glass', '1 ഗ്ലാസ്', (70, 0.2, 18, 17, 0, 0, 0, 5, 80, 5, 85), 'juice sweet', tex='clear')
F('orange_juice', 'Orange juice (fresh, no sugar)', 'ഓറഞ്ച് ജ്യൂസ് (പഞ്ചസാര ഇല്ലാതെ)', 'orange juice', 'drink', 200, '1 glass', '1 ഗ്ലാസ്', (45, 0.7, 10.4, 8.4, 0.2, 0, 0.2, 1, 200, 17, 88), 'juice citrus sour', tex='liquid', gi=50, src='U')
F('fruit_drink', 'Packet fruit drink', 'പാക്കറ്റ് ഫ്രൂട്ട് ഡ്രിങ്ക്', 'frooti maaza slice packet juice', 'drink', 200, '1 small pack', '1 ചെറിയ പാക്കറ്റ്', (60, 0, 15, 14, 0, 0, 0, 15, 20, 5, 85), 'juice processed sweet', tex='clear', src='L')
F('cola', 'Cola / soft drink', 'കോള / സോഫ്റ്റ് ഡ്രിങ്ക്', 'coke pepsi cola soda soft drink', 'drink', 300, '1 can', '1 കാൻ', (42, 0, 10.6, 10.6, 0, 0, 0, 4, 2, 10, 89), 'processed phos_add carbonated caffeine sweet', tex='clear', gi=59, src='L', caff=30)
F('ors', 'ORS (oral rehydration solution)', 'ORS (ഒ.ആർ.എസ്)', 'ors electral', 'drink', 200, '1 glass', '1 ഗ്ലാസ്', (5.4, 0, 1.35, 1.35, 0, 0, 0, 172, 78, 0, 99), tex='clear', src='W')
F('health_drink', 'Malted health drink with milk', 'ഹെൽത്ത് ഡ്രിങ്ക് (പാലിൽ)', 'horlicks boost bournvita complan', 'drink', 200, '1 glass', '1 ഗ്ലാസ്', (70, 3.5, 10, 5, 2, 1.3, 0.2, 70, 170, 120, 85), 'processed', 'milk gluten', tex='liquid', src='L')
F('jeera_water', 'Jeera water', 'ജീരകവെള്ളം', 'jeerakavellam cumin water dahashamani', 'drink', 250, '1 glass', '1 ഗ്ലാസ്', (1, 0, 0.2, 0, 0, 0, 0, 2, 10, 1, 100), tex='clear')
F('kanji_water', 'Rice kanji water', 'കഞ്ഞിവെള്ളം', 'kanji vellam rice water', 'drink', 200, '1 glass', '1 ഗ്ലാസ്', (15, 0.2, 3.5, 0, 0, 0, 0, 80, 10, 5, 97), tex='clear')
F('dal_water', 'Dal water', 'പരിപ്പുവെള്ളം', 'parippu vellam dal soup', 'drink', 200, '1 glass', '1 ഗ്ലാസ്', (20, 1.2, 3, 0, 0.2, 0.1, 0.3, 150, 60, 20, 95), tex='liquid')
F('veg_soup', 'Vegetable clear soup', 'വെജിറ്റബിൾ ക്ലിയർ സൂപ്പ്', 'veg soup clear soup', 'drink', 250, '1 bowl', '1 പാത്രം', (15, 0.6, 2.5, 0, 0.3, 0.1, 0.5, 250, 100, 15, 96), tex='clear')
F('tomato_soup', 'Tomato soup', 'തക്കാളി സൂപ്പ്', 'tomato soup thakkali', 'drink', 250, '1 bowl', '1 പാത്രം', (35, 1, 6, 1, 1, 0.2, 0.8, 300, 200, 20, 90), 'sour', tex='liquid')
F('beer', 'Beer', 'ബിയർ', 'beer', 'drink', 330, '1 bottle (330 ml)', '1 കുപ്പി (330 ml)', (43, 0.5, 3.6, 0, 0, 0, 0, 4, 27, 14, 92), 'alcohol purine_high carbonated', 'gluten', tex='clear', src='U')
F('toddy', 'Toddy (kallu)', 'കള്ള്', 'kallu toddy palm wine', 'drink', 250, '1 glass', '1 ഗ്ലാസ്', (50, 0.3, 5, 0, 0, 0, 0, 10, 100, 10, 90), 'alcohol', tex='clear')
F('liquor', 'Whisky / brandy / rum', 'മദ്യം (വിസ്കി / ബ്രാണ്ടി / റം)', 'whisky brandy rum vodka liquor alcohol madyam', 'drink', 60, '1 peg (60 ml)', '1 പെഗ് (60 ml)', (250, 0, 0, 0, 0, 0, 0, 1, 2, 3, 60), 'alcohol', tex='clear', src='U')

# ---------------- Salt, oil & extras ----------------
F('salt', 'Salt', 'ഉപ്പ്', 'uppu salt', 'extra', 5, '1 teaspoon', '1 ടീസ്പൂൺ', (0, 0, 0, 0, 0, 0, 0, 38758, 8, 0, 0), 'salt', src='U')
F('salt_sub', 'Low-sodium salt (potassium salt)', 'ലോ സോഡിയം ഉപ്പ് (പൊട്ടാസ്യം ഉപ്പ്)', 'lona low sodium salt saltlite potassium chloride', 'extra', 5, '1 teaspoon', '1 ടീസ്പൂൺ', (0, 0, 0, 0, 0, 0, 0, 20000, 25000, 0, 0), 'salt_sub', src='L')
F('ghee', 'Ghee', 'നെയ്യ്', 'neyyu ghee', 'extra', 5, '1 teaspoon', '1 ടീസ്പൂൺ', (900, 0, 0, 0, 100, 62, 0, 0, 0, 0, 0), '', src='I')
F('coconut_oil', 'Coconut oil', 'വെളിച്ചെണ്ണ', 'velichenna coconut oil', 'extra', 5, '1 teaspoon', '1 ടീസ്പൂൺ', (900, 0, 0, 0, 100, 87, 0, 0, 0, 0, 0), 'coconut', src='U')
F('grated_coconut', 'Grated coconut', 'ചിരകിയ തേങ്ങ', 'thenga coconut grated', 'extra', 20, '2 tablespoons', '2 ടേബിൾസ്പൂൺ', (354, 3.3, 6.2, 0, 33, 30, 9, 20, 356, 113, 0), 'coconut', src='U')

# Foods from the rest of India and the world (tool/foods_world*.py)
import importlib.util, glob
MEAS = {
    'plate': ('1 plate', '1 പ്ലേറ്റ്'), 'bowl': ('1 bowl', '1 പാത്രം'), 'sb': ('1 small bowl', '1 ചെറിയ പാത്രം'), 'cup': ('1 cup', '1 കപ്പ്'),
    'hcup': ('1/2 cup', '1/2 കപ്പ്'), 'glass': ('1 glass', '1 ഗ്ലാസ്'), 'piece': ('1 piece', '1 എണ്ണം'), 'p2': ('2 pieces', '2 എണ്ണം'),
    'p3': ('3 pieces', '3 എണ്ണം'), 'p4': ('4 pieces', '4 എണ്ണം'), 'p6': ('6 pieces', '6 എണ്ണം'), 'slice': ('1 slice', '1 കഷണം'),
    's2': ('2 slices', '2 കഷണം'), 'tbsp': ('1 tablespoon', '1 ടേബിൾസ്പൂൺ'), 'tsp': ('1 teaspoon', '1 ടീസ്പൂൺ'), 'handful': ('1 small handful', '1 പിടി'),
    'serving': ('1 serving', 'ഒരു തവണ'), 'can': ('1 can', '1 കാൻ'), 'bottle': ('1 bottle', '1 കുപ്പി'), 'scoop': ('1 scoop', '1 സ്കൂപ്പ്'),
    'medium': ('1 medium', '1 ഇടത്തരം'), 'small': ('1 small', '1 ചെറുത്'), 'large': ('1 large', '1 വലുത്'), 'skewer': ('1 skewer', '1 കോൽ'),
    'roll': ('1 roll', '1 റോൾ'), 'egg': ('1 egg', '1 മുട്ട'), 'shot': ('1 shot (30 ml)', '1 ഷോട്ട് (30 ml)'), 'peg': ('1 peg (60 ml)', '1 പെഗ് (60 ml)'),
    'mug': ('1 mug', '1 മഗ്'), 'pack': ('1 packet', '1 പാക്കറ്റ്'), 'wedge': ('1 wedge', '1 കഷണം'), 'fillet': ('1 fillet', '1 കഷണം'),
}
def W(id, en, ml, cat, cu, sv, mk, n, tags='', alg='', tex='normal', al='', gi=None, src='U', caff=0):
    m = MEAS[mk]
    F(id, en, ml, (al + ' ' + en.lower().replace('(', ' ').replace(')', ' ').replace(',', ' ')).strip(), cat, sv, m[0], m[1], n, tags, alg, tex, gi, src, caff, cu)
WORLD_SW = {}
for _p in sorted(glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'foods_world*.py'))):
    _spec = importlib.util.spec_from_file_location(os.path.basename(_p)[:-3], _p)
    _m = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_m)
    _m.add(W)
    WORLD_SW.update(getattr(_m, 'SW', {}))

# Healthier swaps (the page only offers a swap when it is better for this patient)
SWAPS = {
    'parotta': ['chapati', 'puttu_wheat', 'idiyappam'], 'poori': ['chapati', 'idiyappam'], 'bread_white': ['bread_brown', 'chapati'],
    'masala_dosa': ['dosa', 'idli'], 'upma': ['oats', 'idli'], 'puttu': ['puttu_ragi', 'puttu_wheat'], 'appam': ['idiyappam', 'idli'],
    'rice_white': ['rice_matta', 'rice_brown'], 'biryani': ['rice_matta', 'chicken_curry'], 'ghee_rice': ['rice_matta'], 'fried_rice': ['rice_matta'],
    'pazham_pori': ['nendran_steamed', 'banana'], 'uzhunnu_vada': ['idli', 'kozhukatta'], 'parippu_vada': ['kadala', 'idli'],
    'banana_chips': ['almonds', 'walnuts', 'apple'], 'samosa': ['idli', 'salad'], 'egg_puff': ['egg_boiled', 'omelette'], 'cutlet': ['chicken_grilled'],
    'murukku': ['almonds', 'salad'], 'chips': ['almonds', 'salad', 'cucumber'], 'noodles': ['idiyappam', 'upma'], 'marie': ['apple', 'almonds'],
    'cream_biscuit': ['apple', 'almonds'], 'rusk': ['apple', 'almonds'], 'peanuts': ['almonds', 'walnuts'],
    'chicken_fry': ['chicken_curry', 'chicken_grilled', 'chicken_stew'], 'beef_fry': ['chicken_curry', 'fish_curry', 'kadala'],
    'beef_curry': ['chicken_curry', 'fish_molee'], 'mutton_curry': ['chicken_curry', 'fish_molee'], 'chicken_liver': ['chicken_curry', 'egg_boiled'],
    'fish_fry': ['fish_molee', 'fish_steamed', 'fish_curry'], 'neymeen_fry': ['fish_steamed', 'fish_molee'], 'sravu': ['fish_curry', 'fish_molee'],
    'mathi_curry': ['fish_molee', 'chicken_stew'], 'prawn': ['fish_steamed', 'chicken_curry'], 'dry_fish': ['fish_steamed', 'fish_curry'],
    'karimeen': ['fish_steamed', 'fish_molee'], 'egg_roast': ['egg_boiled', 'omelette'], 'chicken_curry': ['chicken_stew', 'chicken_grilled'],
    'fish_curry': ['fish_molee', 'fish_steamed'], 'pickle_mango': ['salad', 'chutney'], 'pickle_lime': ['salad', 'chutney'], 'pappadam': ['salad', 'cucumber'],
    'chammanthi': ['chutney', 'salad'], 'cheese': ['paneer', 'curd'], 'paneer_masala': ['paneer', 'parippu'], 'buttermilk': ['curd'],
    'pal_payasam': ['ragi_kurukku', 'papaya'], 'ada_pradhaman': ['ragi_kurukku', 'papaya'], 'ladoo': ['dates', 'apple'], 'gulab_jamun': ['apple', 'papaya'],
    'halwa': ['dates', 'apple'], 'jaggery': ['apple', 'guava'], 'sugar': [], 'honey': [], 'dark_choc': ['almonds', 'apple'], 'ice_cream': ['curd', 'papaya'],
    'custard': ['curd', 'ragi_kurukku'], 'unniyappam': ['kozhukatta', 'nendran_steamed'], 'achappam': ['almonds'],
    'nendran': ['apple', 'papaya', 'guava'], 'nendran_steamed': ['apple', 'papaya'], 'banana': ['apple', 'papaya', 'guava'], 'red_banana': ['apple', 'papaya'],
    'jackfruit': ['apple', 'papaya'], 'mango': ['apple', 'papaya', 'guava'], 'chikoo': ['apple', 'guava'], 'dates': ['apple', 'guava'], 'grapes': ['apple', 'guava'],
    'guava': ['apple', 'papaya'], 'watermelon': ['apple', 'guava'], 'orange': ['apple', 'papaya'], 'pineapple': ['apple', 'papaya'], 'grapefruit': ['orange', 'apple'],
    'starfruit': ['apple', 'papaya'], 'bilimbi': ['apple'], 'potato': ['rice_matta', 'idiyappam'], 'sweet_potato': ['rice_matta'], 'kappa': ['rice_matta', 'chapati'],
    'kappa_puzhukku': ['rice_matta', 'chapati'], 'cheera': ['thoran_cabbage', 'thoran_beans'], 'palak': ['thoran_cabbage', 'thoran_beans'],
    'muringa': ['thoran_cabbage', 'thoran_beans'], 'raw_papaya_thoran': ['thoran_beans', 'thoran_cabbage'], 'tomato_soup': ['veg_soup', 'chicken_soup'],
    'coconut_water': ['jeera_water', 'kanji_water'], 'tea': ['black_tea'], 'coffee': ['black_tea', 'milk'], 'lime_sweet': ['lime_salt', 'jeera_water'],
    'lime_salt': ['jeera_water'], 'sugarcane': ['jeera_water', 'buttermilk'], 'orange_juice': ['orange', 'apple'], 'fruit_drink': ['apple', 'jeera_water'],
    'cola': ['jeera_water', 'buttermilk'], 'health_drink': ['milk'], 'beer': ['jeera_water'], 'toddy': ['jeera_water'], 'liquor': ['jeera_water'],
    'rasam': ['veg_soup', 'parippu'], 'sambar': ['parippu', 'olan'], 'kadala': ['cherupayar', 'parippu'], 'avial': ['olan', 'thoran_cabbage'],
    'soya': ['parippu', 'egg_boiled'], 'salt': [], 'salt_sub': ['salt'], 'ghee': ['coconut_oil'], 'coconut_oil': [],
    'dosa': ['idli'], 'kanji': ['oats'], 'milk': [], 'paneer': ['curd'], 'omelette': ['egg_boiled'], 'puttu_wheat': ['puttu_ragi'],
}

SWAPS.update(WORLD_SW)
# A few foods named in Malayalam/Manglish ways people type in search
for f in FOODS:
    f['sw'] = SWAPS.get(f['id'], [])

ids = [f['id'] for f in FOODS]
assert len(ids) == len(set(ids)), 'duplicate id'
for f in FOODS:
    for s in f['sw']:
        assert s in ids, f"swap {s} missing for {f['id']}"
    for k, v in f['n'].items():
        assert isinstance(v, (int, float)) and v >= 0, (f['id'], k)
    assert f['tex'] in ('clear', 'liquid', 'soft', 'normal'), f['id']
    assert f['cat'] in ('breakfast', 'rice', 'curry', 'meat', 'fish', 'dairy', 'snack', 'sweet', 'fruit', 'drink', 'extra'), f['id']
    assert f['n']['s'] <= f['n']['c'] + 0.01, ('sugar more than carbs', f['id'])

SOURCES = {
    'I': 'IFCT 2017 (Indian Food Composition Tables, National Institute of Nutrition)',
    'U': 'USDA FoodData Central',
    'R': 'Typical Kerala home recipe, worked out from IFCT 2017 / USDA ingredient values',
    'L': 'Typical packet label',
    'W': 'WHO ORS formula',
}
out = {'version': '2026-12-01', 'reviewed': False, 'sources': SOURCES,
       'gi_source': 'Atkinson FS et al., International Tables of Glycemic Index and Glycemic Load Values 2021', 'foods': FOODS}
path = os.path.join(os.path.dirname(__file__), '..', 'frontend', 'assets', 'food', 'foods.json')
os.makedirs(os.path.dirname(path), exist_ok=True)
with open(path, 'w', encoding='utf-8') as fh:
    json.dump(out, fh, ensure_ascii=False, separators=(',', ':'))
print(len(FOODS), 'foods ->', os.path.normpath(path), os.path.getsize(path), 'bytes')

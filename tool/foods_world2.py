# East and Southeast Asia. Values per 100 g as eaten: (kcal, protein, carbs, added sugar, fat, sat fat, fibre, Na mg, K mg, P mg, fluid ml)
# Typical restaurant recipes, worked out from USDA FoodData Central (approximate).
SW = {
    'pad_thai': ['tom_yum', 'som_tam'], 'green_curry': ['tom_yum', 'tom_kha'], 'red_curry': ['tom_yum'], 'massaman': ['tom_yum', 'green_curry'],
    'tom_kha': ['tom_yum'], 'mango_sticky_rice': ['mango', 'papaya'], 'thai_fried_rice': ['rice_white', 'som_tam'], 'thai_iced_tea': ['green_tea'],
    'fried_rice_cn': ['rice_white', 'steamed_fish_cn'], 'sweet_sour_pork': ['kung_pao', 'steamed_fish_cn'], 'spring_rolls_fried': ['fresh_rolls', 'dim_sum_har_gow'],
    'chow_mein': ['wonton_soup', 'rice_white'], 'peking_duck': ['steamed_fish_cn', 'kung_pao'], 'general_tso': ['kung_pao', 'steamed_fish_cn'],
    'ramen': ['miso_soup', 'soba'], 'tempura': ['yakitori', 'steamed_fish_cn'], 'tonkatsu': ['yakitori', 'teriyaki_chicken'], 'katsu_curry': ['teriyaki_chicken'],
    'instant_ramen': ['soba', 'miso_soup'], 'korean_fried_chicken': ['bulgogi', 'bibimbap'], 'tteokbokki': ['kimbap', 'bibimbap'],
    'kimchi': ['cucumber'], 'ramyeon': ['soba'], 'nasi_goreng': ['rice_white', 'chicken_satay'], 'mee_goreng': ['pho'], 'laksa': ['pho'],
    'rendang': ['chicken_satay', 'gado_gado'], 'pho': ['fresh_rolls'], 'banh_mi': ['fresh_rolls'], 'bubble_tea': ['green_tea'], 'adobo': ['sinigang'],
    'char_kway_teow': ['pho', 'rice_white'], 'nasi_lemak': ['rice_white', 'chicken_satay'], 'mochi': ['fruit_salad'], 'soy_sauce': ['lemon_juice'],
}

def add(W):
    # ---------- Thailand ----------
    W('green_curry', 'Thai green curry (chicken)', 'തായ് ഗ്രീൻ കറി', 'meat', 'th', 250, 'bowl', (150, 9, 6, 2, 10.5, 8, 1, 420, 230, 120, 40), 'coconut spicy', 'fish', al='gaeng keow wan thai curry')
    W('red_curry', 'Thai red curry (chicken)', 'തായ് റെഡ് കറി', 'meat', 'th', 250, 'bowl', (155, 9, 6, 2, 11, 8.5, 1, 440, 230, 120, 40), 'coconut spicy', 'fish', al='gaeng phed')
    W('massaman', 'Massaman curry', 'മസ്സമൻ കറി', 'meat', 'th', 250, 'bowl', (170, 8, 11, 4, 11, 7.5, 1.5, 380, 300, 110, 30), 'coconut potato', 'peanut fish')
    W('panang', 'Panang curry', 'പനാങ് കറി', 'meat', 'th', 250, 'bowl', (175, 10, 6, 3, 12.5, 9, 1, 420, 240, 120, 30), 'coconut spicy', 'peanut fish')
    W('pad_thai', 'Pad thai', 'പാഡ് തായ്', 'rice', 'th', 300, 'plate', (180, 7, 24, 5, 6.5, 1.2, 1.2, 450, 120, 80, 0), 'processed', 'peanut egg fish shellfish', al='phad thai noodles')
    W('pad_see_ew', 'Pad see ew', 'പാഡ് സീ ഇയൂ', 'rice', 'th', 300, 'plate', (170, 7, 23, 3, 6, 1.2, 1, 550, 130, 80, 0), 'processed', 'soy egg')
    W('thai_fried_rice', 'Thai fried rice (khao pad)', 'തായ് ഫ്രൈഡ് റൈസ്', 'rice', 'th', 300, 'plate', (170, 6, 26, 1, 5, 1, 0.8, 480, 110, 70, 0), 'processed', 'egg fish', al='khao pad')
    W('tom_yum', 'Tom yum soup', 'ടോം യം സൂപ്പ്', 'drink', 'th', 300, 'bowl', (35, 4, 3, 1, 1, 0.3, 0.5, 450, 180, 50, 90), 'spicy sour', 'shellfish fish', tex='liquid', al='tom yam goong')
    W('tom_kha', 'Tom kha gai (coconut soup)', 'ടോം ഖാ ഗായ്', 'drink', 'th', 300, 'bowl', (110, 5, 4, 1.5, 8.5, 7, 0.5, 400, 200, 60, 80), 'coconut sour', 'fish', tex='liquid')
    W('som_tam', 'Som tam (green papaya salad)', 'സോം ടാം (പപ്പായ സാലഡ്)', 'curry', 'th', 150, 'sb', (60, 2, 11, 5, 1.5, 0.2, 2.5, 600, 230, 30, 0), 'spicy sour raw_papaya', 'peanut fish shellfish', al='papaya salad')
    W('larb', 'Larb (minced meat salad)', 'ലാർബ്', 'meat', 'th', 150, 'sb', (150, 17, 5, 1, 7, 2, 1, 550, 300, 160, 0), 'spicy sour', 'fish')
    W('chicken_satay', 'Chicken satay with peanut sauce', 'ചിക്കൻ സാറ്റേ', 'meat', 'th', 120, 'p4', (230, 20, 7, 4, 13.5, 3, 1.2, 500, 320, 200, 0), '', 'peanut soy', al='sate')
    W('mango_sticky_rice', 'Mango sticky rice', 'മാംഗോ സ്റ്റിക്കി റൈസ്', 'sweet', 'th', 200, 'plate', (210, 2.5, 38, 14, 6, 5, 1, 60, 150, 40, 0), 'sweet coconut')
    W('thai_iced_tea', 'Thai iced tea', 'തായ് ഐസ്ഡ് ടീ', 'drink', 'th', 300, 'glass', (75, 1, 13, 12, 2, 1.3, 0, 30, 60, 30, 85), 'caffeine sweet', 'milk', tex='liquid', caff=40)
    # ---------- China ----------
    W('fried_rice_cn', 'Egg fried rice', 'എഗ് ഫ്രൈഡ് റൈസ്', 'rice', 'cn', 300, 'plate', (175, 5, 27, 0, 5.5, 1, 0.7, 480, 90, 70, 0), 'processed', 'soy egg')
    W('chow_mein', 'Chow mein (chicken)', 'ചൗ മെയിൻ', 'rice', 'cn', 300, 'plate', (170, 8, 22, 2, 6, 1, 1.5, 560, 150, 90, 0), 'processed maida', 'soy gluten egg', al='noodles lo mein')
    W('kung_pao', 'Kung pao chicken', 'കുങ് പാവോ ചിക്കൻ', 'meat', 'cn', 200, 'sb', (190, 15, 8, 4, 11, 2, 1.5, 650, 300, 160, 0), 'spicy processed', 'peanut soy')
    W('sweet_sour_pork', 'Sweet and sour pork', 'സ്വീറ്റ് ആൻഡ് സോർ പോർക്ക്', 'meat', 'cn', 200, 'sb', (240, 10, 25, 14, 11, 3, 0.8, 450, 220, 110, 0), 'fried sweet redmeat', 'gluten soy')
    W('general_tso', 'General Tso’s chicken', 'ജനറൽ സോ ചിക്കൻ', 'meat', 'cn', 200, 'sb', (260, 13, 25, 12, 12, 2.2, 0.8, 600, 200, 130, 0), 'fried sweet spicy', 'gluten soy egg')
    W('mapo_tofu', 'Mapo tofu', 'മാപോ ടോഫു', 'curry', 'cn', 200, 'bowl', (130, 9, 4, 1, 9, 2, 0.8, 600, 220, 130, 20), 'spicy', 'soy')
    W('peking_duck', 'Peking duck', 'പീക്കിംഗ് ഡക്ക്', 'meat', 'cn', 150, 'serving', (330, 19, 8, 4, 25, 8, 0.3, 450, 200, 160, 0), 'processed', 'gluten soy')
    W('char_siu', 'Char siu (BBQ pork)', 'ചാർ സിയു', 'meat', 'cn', 100, 'serving', (270, 22, 12, 10, 15, 5, 0, 700, 300, 200, 0), 'redmeat sweet processed', 'soy')
    W('steamed_fish_cn', 'Cantonese steamed fish', 'ചൈനീസ് ആവി മീൻ', 'fish', 'cn', 150, 'fillet', (110, 19, 1, 0.5, 3.5, 0.7, 0, 400, 380, 220, 0), '', 'fish soy', tex='soft')
    W('wonton_soup', 'Wonton soup', 'വോണ്ടൺ സൂപ്പ്', 'drink', 'cn', 300, 'bowl', (50, 3.5, 6, 0, 1.2, 0.4, 0.3, 450, 80, 40, 85), 'maida', 'gluten shellfish', tex='liquid')
    W('hot_sour_soup', 'Hot and sour soup', 'ഹോട്ട് ആൻഡ് സോർ സൂപ്പ്', 'drink', 'cn', 300, 'bowl', (40, 2.5, 5, 1, 1.2, 0.3, 0.5, 450, 90, 40, 88), 'spicy sour', 'soy egg', tex='liquid')
    W('sweet_corn_soup', 'Sweet corn soup', 'സ്വീറ്റ് കോൺ സൂപ്പ്', 'drink', 'cn', 250, 'bowl', (55, 2, 10, 2, 1, 0.3, 0.8, 400, 90, 40, 85), '', 'egg', tex='liquid')
    W('dim_sum_har_gow', 'Dim sum (har gow prawn dumplings)', 'ഡിം സം', 'snack', 'cn', 100, 'p4', (170, 8, 24, 1, 4.5, 1, 0.8, 480, 100, 80, 0), '', 'shellfish gluten', tex='soft', al='dumpling shumai siu mai')
    W('spring_rolls_fried', 'Spring rolls (fried)', 'സ്പ്രിംഗ് റോൾ', 'snack', 'cn', 100, 'p2', (250, 5, 26, 2, 14, 2.5, 2, 480, 150, 60, 0), 'fried maida', 'gluten')
    W('bao', 'Bao (steamed bun, pork)', 'ബാവോ', 'snack', 'cn', 100, 'piece', (240, 9, 35, 6, 7, 2.5, 1.2, 420, 120, 80, 0), 'maida redmeat sweet', 'gluten soy', tex='soft', al='char siu bao')
    W('congee', 'Congee (rice porridge)', 'കൺജി', 'breakfast', 'cn', 300, 'bowl', (50, 1.5, 10, 0, 0.4, 0.1, 0.2, 250, 30, 20, 85), '', tex='soft', al='jook')
    W('tofu_plain', 'Tofu (firm)', 'ടോഫു', 'dairy', 'cn', 100, 'serving', (145, 15, 3, 0, 8.7, 1.3, 2, 14, 240, 190, 0), 'calcium iron', 'soy', tex='soft')
    # ---------- Japan ----------
    W('sushi_salmon', 'Sushi (salmon nigiri)', 'സുഷി (സാൽമൺ)', 'fish', 'jp', 150, 'p6', (180, 8, 28, 3, 4, 0.8, 0.3, 320, 140, 100, 0), 'raw_animal', 'fish', al='nigiri sushi')
    W('sushi_maki', 'Sushi roll (cucumber / avocado maki)', 'സുഷി റോൾ (വെജ്)', 'rice', 'jp', 150, 'p6', (140, 3, 28, 3, 1.5, 0.3, 1.2, 280, 120, 50, 0), '', '', al='california roll kappa maki')
    W('sashimi', 'Sashimi (raw fish)', 'സാഷിമി', 'fish', 'jp', 100, 'p6', (160, 22, 0, 0, 8, 1.5, 0, 50, 400, 250, 0), 'raw_animal', 'fish', al='raw tuna salmon')
    W('miso_soup', 'Miso soup', 'മിസോ സൂപ്പ്', 'drink', 'jp', 250, 'bowl', (25, 2, 3, 0, 0.8, 0.2, 0.5, 400, 80, 30, 92), '', 'soy', tex='clear')
    W('ramen', 'Ramen (tonkotsu / shoyu)', 'റാമെൻ', 'rice', 'jp', 500, 'bowl', (90, 4.5, 11, 0, 3, 1, 0.5, 400, 90, 60, 60), 'redmeat processed', 'gluten soy egg', al='ramen noodles')
    W('soba', 'Soba noodles', 'സോബ നൂഡിൽസ്', 'rice', 'jp', 250, 'plate', (110, 5, 22, 1, 0.5, 0.1, 1.5, 350, 50, 50, 0), '', 'gluten soy')
    W('udon', 'Udon noodle soup', 'ഉഡോൺ', 'rice', 'jp', 450, 'bowl', (70, 2.5, 13, 1, 0.5, 0.1, 0.5, 350, 50, 30, 60), 'maida', 'gluten soy')
    W('tempura', 'Tempura (prawn and vegetables)', 'ടെമ്പുര', 'fish', 'jp', 120, 'serving', (240, 9, 18, 0, 15, 2, 1, 400, 200, 120, 0), 'fried maida', 'gluten shellfish egg')
    W('tonkatsu', 'Tonkatsu (fried pork cutlet)', 'ടോങ്കറ്റ്സു', 'meat', 'jp', 150, 'piece', (280, 18, 13, 0, 17, 4, 0.8, 350, 300, 190, 0), 'fried redmeat', 'gluten egg')
    W('katsu_curry', 'Katsu curry', 'കറ്റ്സു കറി', 'rice', 'jp', 450, 'plate', (170, 6, 22, 2, 6.5, 2, 1, 400, 150, 80, 0), 'fried', 'gluten egg')
    W('teriyaki_chicken', 'Teriyaki chicken', 'ടെരിയാക്കി ചിക്കൻ', 'meat', 'jp', 150, 'serving', (190, 21, 8, 6, 7.5, 2, 0.2, 650, 280, 190, 0), 'sweet processed', 'soy gluten')
    W('yakitori', 'Yakitori (grilled chicken skewers)', 'യാക്കിറ്റോറി', 'meat', 'jp', 100, 'p2', (200, 22, 5, 4, 10, 3, 0, 550, 280, 190, 0), 'sweet', 'soy')
    W('onigiri', 'Onigiri (rice ball)', 'ഒനിഗിരി', 'rice', 'jp', 110, 'piece', (170, 3.5, 36, 1, 0.5, 0.1, 0.6, 350, 60, 40, 0), '', 'fish')
    W('edamame_jp', 'Edamame (salted)', 'എഡമാമെ', 'snack', 'jp', 100, 'cup', (120, 11, 9, 0, 5, 0.6, 5, 300, 440, 170, 0), '', 'soy')
    W('mochi', 'Mochi', 'മോച്ചി', 'sweet', 'jp', 45, 'piece', (230, 4, 52, 18, 0.5, 0.1, 1, 10, 50, 30, 0), 'sweet', tex='soft')
    W('matcha_latte', 'Matcha latte', 'മാച്ച ലാറ്റെ', 'drink', 'jp', 300, 'mug', (60, 3, 8, 5, 2, 1.2, 0, 45, 160, 90, 88), 'caffeine sweet', 'milk', tex='liquid', caff=70)
    W('green_tea', 'Green tea (no sugar)', 'ഗ്രീൻ ടീ', 'drink', 'jp', 200, 'cup', (1, 0.2, 0, 0, 0, 0, 0, 1, 8, 1, 99), 'caffeine vitK_low', tex='clear', caff=30)
    W('instant_ramen', 'Instant ramen (cup noodles)', 'കപ്പ് നൂഡിൽസ്', 'snack', 'jp', 300, 'pack', (110, 2.5, 15, 0, 4.5, 2, 0.6, 520, 40, 40, 60), 'processed maida', 'gluten soy', al='cup noodles')
    # ---------- Korea ----------
    W('bibimbap', 'Bibimbap', 'ബിബിംബാപ്', 'rice', 'kr', 450, 'bowl', (130, 6, 18, 2, 4, 1, 1.5, 350, 180, 80, 0), 'spicy', 'egg soy sesame')
    W('bulgogi', 'Bulgogi (beef)', 'ബുൾഗോഗി', 'meat', 'kr', 150, 'serving', (200, 18, 8, 6, 11, 4, 0.5, 600, 320, 170, 0), 'redmeat sweet', 'soy sesame')
    W('kimchi', 'Kimchi', 'കിംചി', 'curry', 'kr', 50, 'sb', (23, 1.5, 4, 1, 0.5, 0.1, 1.6, 750, 200, 25, 0), 'pickle spicy sour', 'fish shellfish')
    W('kimchi_jjigae', 'Kimchi jjigae (stew)', 'കിംചി ജിഗെ', 'meat', 'kr', 400, 'bowl', (60, 4.5, 3.5, 0.5, 3, 1, 1, 550, 180, 60, 70), 'spicy sour redmeat', 'soy')
    W('korean_fried_chicken', 'Korean fried chicken', 'കൊറിയൻ ഫ്രൈഡ് ചിക്കൻ', 'meat', 'kr', 200, 'p4', (290, 17, 18, 8, 17, 4, 0.5, 600, 230, 160, 0), 'fried sweet spicy', 'gluten soy')
    W('tteokbokki', 'Tteokbokki (spicy rice cakes)', 'ടോക്ബോക്കി', 'snack', 'kr', 250, 'plate', (170, 3, 35, 8, 1.5, 0.3, 1, 600, 120, 40, 0), 'spicy sweet', 'fish gluten', tex='soft')
    W('kimbap', 'Kimbap', 'കിംബാപ്', 'rice', 'kr', 200, 'p6', (150, 5, 26, 2, 3, 0.6, 1.2, 380, 140, 60, 0), '', 'egg sesame')
    W('ramyeon', 'Ramyeon (Korean instant noodles)', 'റാംയോൺ', 'snack', 'kr', 500, 'bowl', (90, 2, 12, 0, 3.5, 1.7, 0.6, 400, 40, 30, 60), 'spicy processed maida', 'gluten soy', al='shin ramyun')
    # ---------- Vietnam, Malaysia, Indonesia, Philippines, Singapore ----------
    W('pho', 'Pho (beef noodle soup)', 'ഫോ', 'rice', 'vn', 500, 'bowl', (65, 5, 8, 0.5, 1.5, 0.6, 0.3, 380, 100, 50, 70), 'redmeat', 'fish', al='pho bo')
    W('banh_mi', 'Banh mi', 'ബാൻ മി', 'snack', 'vn', 220, 'roll', (240, 11, 30, 3, 8, 2.5, 1.5, 600, 200, 120, 0), 'maida processed', 'gluten egg soy')
    W('fresh_rolls', 'Fresh spring rolls (goi cuon)', 'ഫ്രഷ് സ്പ്രിംഗ് റോൾ', 'snack', 'vn', 120, 'p2', (110, 6, 18, 1, 1.5, 0.3, 1.2, 300, 150, 60, 0), '', 'shellfish peanut', al='summer rolls goi cuon')
    W('nasi_lemak', 'Nasi lemak', 'നാസി ലെമാക്', 'rice', 'id', 350, 'plate', (210, 7, 25, 2, 9, 5, 1.5, 450, 200, 100, 0), 'coconut spicy fried', 'peanut fish egg')
    W('nasi_goreng', 'Nasi goreng', 'നാസി ഗോറെങ്', 'rice', 'id', 300, 'plate', (180, 6, 26, 2, 6, 1.2, 1, 500, 130, 80, 0), 'spicy processed', 'egg soy shellfish')
    W('mee_goreng', 'Mee goreng (fried noodles)', 'മീ ഗോറെങ്', 'rice', 'id', 300, 'plate', (180, 6, 24, 2, 7, 1.5, 1.2, 600, 130, 70, 0), 'spicy processed maida', 'gluten egg soy')
    W('laksa', 'Laksa (curry noodle soup)', 'ലക്സ', 'rice', 'id', 500, 'bowl', (110, 5, 10, 1, 6, 4.5, 1, 450, 150, 70, 60), 'coconut spicy', 'shellfish fish egg')
    W('rendang', 'Beef rendang', 'ബീഫ് റെൻഡാങ്', 'meat', 'id', 150, 'serving', (260, 20, 6, 3, 17, 11, 1.5, 450, 380, 180, 0), 'redmeat coconut spicy purine_med')
    W('gado_gado', 'Gado-gado (vegetables with peanut sauce)', 'ഗാഡോ ഗാഡോ', 'curry', 'id', 250, 'plate', (140, 7, 10, 3, 8.5, 1.5, 3, 350, 330, 120, 0), '', 'peanut egg soy')
    W('char_kway_teow', 'Char kway teow', 'ചാർ ക്വേ ടിയോ', 'rice', 'id', 300, 'plate', (200, 6, 25, 2, 9, 3, 1, 650, 120, 80, 0), 'processed', 'shellfish egg soy')
    W('hainanese_rice', 'Hainanese chicken rice', 'ഹൈനാനീസ് ചിക്കൻ റൈസ്', 'rice', 'id', 400, 'plate', (170, 9, 20, 0, 6, 1.7, 0.4, 400, 150, 100, 0), '', 'soy')
    W('adobo', 'Chicken adobo', 'ചിക്കൻ അഡോബോ', 'meat', 'ph', 200, 'serving', (200, 18, 3, 1, 13, 3.5, 0.2, 750, 250, 170, 10), 'sour', 'soy')
    W('sinigang', 'Sinigang (sour soup)', 'സിനിഗാങ്', 'meat', 'ph', 400, 'bowl', (45, 4.5, 3, 0, 1.5, 0.5, 0.8, 380, 200, 50, 85), 'sour', 'fish')
    W('bubble_tea', 'Bubble tea (milk tea with tapioca pearls)', 'ബബിൾ ടീ', 'drink', 'cn', 500, 'glass', (65, 0.5, 13, 9, 1.5, 1, 0, 15, 40, 20, 80), 'sweet caffeine', 'milk', tex='liquid', caff=30, al='boba milk tea')
    W('soy_sauce', 'Soy sauce', 'സോയ സോസ്', 'extra', 'cn', 15, 'tbsp', (53, 8, 5, 0.5, 0.6, 0.1, 0.8, 5500, 220, 130, 0), 'salted processed', 'soy gluten')
    W('fish_sauce', 'Fish sauce', 'ഫിഷ് സോസ്', 'extra', 'th', 15, 'tbsp', (35, 5, 3.6, 3, 0, 0, 0, 7700, 290, 7, 0), 'salted processed', 'fish')
    W('oyster_sauce', 'Oyster sauce', 'ഓയ്സ്റ്റർ സോസ്', 'extra', 'cn', 15, 'tbsp', (50, 1.4, 11, 8, 0.3, 0, 0.3, 2700, 50, 20, 0), 'salted processed sweet', 'shellfish gluten soy')
    W('sriracha', 'Sriracha / chilli sauce', 'ശ്രീരാച്ച / ചില്ലി സോസ്', 'extra', 'th', 15, 'tbsp', (93, 2, 19, 15, 1, 0.1, 2, 2100, 320, 40, 0), 'spicy salted processed sweet', al='chilli sauce hot sauce')

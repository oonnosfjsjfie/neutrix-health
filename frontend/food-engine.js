// =====================================================
// food-engine.js: the rules behind the Food Checker (no AI, works offline).
//
// readContext(text, profile, labs, meds) -> who the food is checked for:
//   conditions found in the reports / profile / lab values (each with the line it came from),
//   the doctor's diet orders (low salt, fluid limit, liquid/soft diet, "avoid oily food"),
//   lab values (potassium, eGFR, creatinine, HbA1c, uric acid, Hb, LDL), medicines and allergies.
// check(food, ctx, portion) -> { level, reasons, tips, per }   level: -1 good, 0 fine, 1 small amount, 2 avoid.
//   The strictest reason wins. Every reason says which condition, order or medicine it comes from.
// totals(plate, foods, ctx) -> today's salt / potassium / phosphorus / fluid / sugar against the limits.
//
// Food values: assets/food/foods.json (tool/build_foods.py). Same rules on the website, the main app
// and the Flutter app (which shows this page from its bundled copy).
// =====================================================
(function (root) {
    // ---------- Words ----------
    const W = {
        English: {
            allergy: 'You said you are allergic to {x}.',
            docAvoid: 'Your report says to avoid this.', docAvoidTag: 'Your report says to avoid {x}.',
            notYetClear: 'Not yet: your report says clear liquids only.', notYetLiquid: 'Not yet: your report says liquid diet only.',
            notYetSoft: 'Not yet: your report says soft food only.', heavySoft: 'Oily or spicy food is hard on the stomach while you are on a soft diet.',
            saltHigh: 'Very salty: {na} mg sodium ({salt} g salt) in one serving.', saltMid: 'Quite salty: {na} mg sodium ({salt} g salt) in one serving.',
            saltHome: 'Salty as usually cooked: {na} mg sodium ({salt} g salt). Make it at home with much less salt, or have a small amount.',
            saltyFood: 'Salty food (pickle, dried fish, pappadam). Even a little adds a lot of salt.',
            saltSubBad: 'Low-sodium salt is mostly potassium. It can make your potassium dangerously high.',
            sugarHigh: '{s} g of sugar in one serving. This raises blood sugar fast.', sugarMid: 'Has {s} g of sugar. Better without sugar.',
            juice: 'Juice has no fibre, so its sugar goes into the blood fast. Eat the whole fruit instead.',
            fruitBig: 'Sweet fruit with {c} g carbohydrate. Have half at a time, not right after a meal.',
            carbBig: 'Large carbohydrate portion ({c} g). Eat half and fill the plate with vegetables, dal or fish.',
            giHigh: 'Raises blood sugar quickly (GI {gi}). Keep the portion small.',
            friedRefined: 'Fried, refined flour. Raises sugar and adds fat.',
            goodFibre: 'High fibre ({fib} g): helps keep blood sugar steady.', goodProteinLowCarb: 'Protein with little carbohydrate: good for blood sugar.',
            satFat: 'High in saturated fat ({sf} g), which raises cholesterol.', trans: 'Bakery and vanaspati fats can have trans fat, the worst fat for the heart.',
            fried: 'Deep fried: heavy for the heart and the stomach.', organ: 'Organ meat is high in cholesterol.',
            goodFish: 'Fish (not fried) is good for the heart.', goodNuts: 'Unsalted nuts are good for the heart in a small handful.', goodOats: 'Oats and whole grains help lower cholesterol.',
            fluidCounts: 'Counts as {fl} ml of fluid towards your daily limit.',
            fluidAsk: 'Counts as {fl} ml of fluid. Ask your doctor how much fluid you may have a day.',
            kHigh: 'High in potassium ({k} mg). Your potassium blood test is high.', kAdvanced: 'High in potassium ({k} mg). With weak kidneys potassium can build up.',
            kMid: 'Has {k} mg potassium. Fine only if your potassium blood test is normal; ask your doctor.',
            kVery: 'Very high in potassium ({k} mg in one serving). Kidney patients should avoid it unless the doctor says yes.',
            kMeds: 'High in potassium ({k} mg). Your BP / heart medicine ({m}) also raises potassium.',
            phosAdd: 'Has phosphate additives, which the kidneys cannot clear.', phosHigh: 'High in phosphorus ({ph} mg).',
            proteinBig: 'Large protein portion ({p} g). With kidney disease, ask how much protein is right for you.',
            goodDialysis: 'Good protein ({p} g). People on dialysis need extra protein.',
            starfruit: 'Star fruit is toxic for weak kidneys, even a small amount.', bilimbi: 'Irumban puli is very high in oxalate. As a juice or "remedy" it has damaged kidneys in Kerala.',
            bilimbiAll: 'Do not drink irumban puli juice as a remedy for cholesterol or sugar: it can damage the kidneys.',
            alcohol: 'No alcohol: {why}.', alcoholLiver: 'it damages the liver', alcoholGout: 'it brings on gout attacks', alcoholPreg: 'it harms the baby', alcoholSurgery: 'it slows healing',
            alcoholMed: '{m} and alcohol together are dangerous',
            spicy: 'Spicy food can bring on acidity.', sour: 'Sour or citrus food can bring on acidity.', fatty: 'Oily, fatty food can bring on acidity.',
            caffeine: 'Tea and coffee can bring on acidity. Have it weak, not on an empty stomach.', fizzy: 'Fizzy drinks bring on acidity.', choc: 'Chocolate can bring on acidity.',
            heavySurgery: 'Oily, heavy food is harder to digest after surgery.', goodHealing: 'Protein ({p} g) helps wounds heal.',
            purineHigh: 'Very high in purines, which raise uric acid and bring on gout.', purineMed: 'Has purines, which raise uric acid. Keep it small.',
            sweetDrinkGout: 'Sugary drinks raise uric acid.',
            ironGood: 'Rich in iron: good for anaemia.', teaIron: 'Tea and coffee block iron. Have them 1 hour away from meals.',
            mercuryHigh: 'Shark has a lot of mercury, which can harm the baby.', mercuryMid: 'Seer fish (neymeen) has some mercury. Have it at most once a week.',
            rawPapaya: 'Raw papaya is usually avoided in pregnancy. Ask your doctor.', vitA: 'Liver has a lot of vitamin A, too much is not good in pregnancy.',
            rawPreg: 'Raw fish, meat or eggs can carry germs that harm the baby. Have it fully cooked.',
            softCheese: 'Soft cheeses can carry Listeria. Only have them if made from pasteurised milk and cooked until hot.',
            rawLiver: 'Raw shellfish can cause a serious infection with liver disease.',
            coffeePreg: 'Keep to 2 cups of coffee or 3 cups of tea a day in pregnancy.',
            vitK: 'Green leaves have vitamin K. With {m}, keep the amount the same every day; do not suddenly eat a lot more or less.',
            grapefruit: 'Do not have this with {m}: it can raise the medicine level in the blood.',
            grapefruitMild: 'This fruit can raise the level of {m}. Better to avoid it.',
            thyroid: 'Take your thyroid tablet ({m}) on an empty stomach and wait 30-60 minutes before having this.',
            antibioticDairy: 'Keep milk, curd and calcium foods 2 hours away from {m}.',
            ironTablet: 'Keep tea, coffee and milk 1 hour away from your iron tablet.',
            fine: 'Fine for you in the amount shown.',
            noInfoK: 'Your potassium blood test was not found, so this is a general warning.',
            tipLeach: 'To cut potassium: cut into small pieces, soak in warm water for 2 hours, boil in plenty of water and throw that water away.',
            tipSalt: 'Cook with less salt and do not add salt at the table. Use lemon, pepper, ginger and curry leaves for taste.',
            tipFry: 'Steam, bake or shallow-fry instead of deep frying.', tipSugar: 'Have it without sugar, jaggery or honey.',
            tipCoconut: 'Use less coconut and coconut milk.', tipHalf: 'Have half the serving.', tipSpice: 'Make it with less chilli and masala.',
            tipNoSkin: 'Remove the skin and visible fat.'
        },
        Malayalam: {
            allergy: '{x} അലർജി ഉണ്ടെന്ന് നിങ്ങൾ പറഞ്ഞിട്ടുണ്ട്.',
            docAvoid: 'ഇത് ഒഴിവാക്കണമെന്ന് റിപ്പോർട്ടിൽ പറയുന്നു.', docAvoidTag: '{x} ഒഴിവാക്കണമെന്ന് റിപ്പോർട്ടിൽ പറയുന്നു.',
            notYetClear: 'ഇപ്പോൾ വേണ്ട: തെളിഞ്ഞ ദ്രാവകങ്ങൾ മാത്രം എന്ന് റിപ്പോർട്ടിൽ പറയുന്നു.', notYetLiquid: 'ഇപ്പോൾ വേണ്ട: ദ്രാവക ഭക്ഷണം മാത്രം എന്ന് റിപ്പോർട്ടിൽ പറയുന്നു.',
            notYetSoft: 'ഇപ്പോൾ വേണ്ട: മൃദുവായ ഭക്ഷണം മാത്രം എന്ന് റിപ്പോർട്ടിൽ പറയുന്നു.', heavySoft: 'മൃദു ഭക്ഷണം കഴിക്കുന്ന സമയത്ത് എണ്ണയും എരിവുമുള്ളത് വയറിന് ബുദ്ധിമുട്ടാണ്.',
            saltHigh: 'വളരെ ഉപ്പുള്ളത്: ഒരു തവണ {na} mg സോഡിയം ({salt} g ഉപ്പ്).', saltMid: 'ഉപ്പ് കൂടുതലാണ്: ഒരു തവണ {na} mg സോഡിയം ({salt} g ഉപ്പ്).',
            saltHome: 'സാധാരണ പാചകത്തിൽ ഉപ്പ് കൂടുതൽ: {na} mg സോഡിയം ({salt} g ഉപ്പ്). വീട്ടിൽ ഉപ്പ് വളരെ കുറച്ച് ഉണ്ടാക്കുക, അല്ലെങ്കിൽ കുറച്ച് മാത്രം കഴിക്കുക.',
            saltyFood: 'ഉപ്പുള്ള ഭക്ഷണം (അച്ചാർ, ഉണക്കമീൻ, പപ്പടം). കുറച്ച് കഴിച്ചാലും ഉപ്പ് ധാരാളം.',
            saltSubBad: 'ലോ സോഡിയം ഉപ്പിൽ കൂടുതലും പൊട്ടാസ്യമാണ്. ഇത് പൊട്ടാസ്യം അപകടകരമായി കൂട്ടാം.',
            sugarHigh: 'ഒരു തവണ {s} g പഞ്ചസാര. ഷുഗർ വേഗം കൂടും.', sugarMid: '{s} g പഞ്ചസാരയുണ്ട്. പഞ്ചസാര ഇല്ലാതെ കഴിക്കുന്നതാണ് നല്ലത്.',
            juice: 'ജ്യൂസിൽ നാരില്ല, അതിനാൽ ഷുഗർ വേഗം കൂടും. പഴം മുഴുവനായി കഴിക്കുക.',
            fruitBig: '{c} g അന്നജമുള്ള മധുരമുള്ള പഴം. ഒരു സമയം പകുതി മാത്രം, ഭക്ഷണം കഴിഞ്ഞ ഉടനെ വേണ്ട.',
            carbBig: 'അന്നജം കൂടുതലുള്ള അളവ് ({c} g). പകുതി കഴിച്ച് ബാക്കി പച്ചക്കറി, പരിപ്പ്, മീൻ എന്നിവ കൊണ്ട് നിറയ്ക്കുക.',
            giHigh: 'ഷുഗർ വേഗം കൂട്ടും (GI {gi}). അളവ് കുറച്ച് കഴിക്കുക.',
            friedRefined: 'മൈദയിൽ വറുത്തത്. ഷുഗറും കൊഴുപ്പും കൂട്ടും.',
            goodFibre: 'നാര് കൂടുതൽ ({fib} g): ഷുഗർ സ്ഥിരമായി നിർത്താൻ സഹായിക്കും.', goodProteinLowCarb: 'പ്രോട്ടീൻ ഉണ്ട്, അന്നജം കുറവ്: ഷുഗറിന് നല്ലത്.',
            satFat: 'പൂരിത കൊഴുപ്പ് കൂടുതൽ ({sf} g), കൊളസ്ട്രോൾ കൂട്ടും.', trans: 'ബേക്കറി, വനസ്പതി കൊഴുപ്പിൽ ട്രാൻസ് ഫാറ്റ് ഉണ്ടാകാം, ഹൃദയത്തിന് ഏറ്റവും ദോഷം.',
            fried: 'എണ്ണയിൽ വറുത്തത്: ഹൃദയത്തിനും വയറിനും ഭാരം.', organ: 'കരൾ പോലുള്ള ആന്തരാവയവങ്ങളിൽ കൊളസ്ട്രോൾ കൂടുതലാണ്.',
            goodFish: 'വറുക്കാത്ത മീൻ ഹൃദയത്തിന് നല്ലതാണ്.', goodNuts: 'ഉപ്പില്ലാത്ത നട്സ് ഒരു ചെറിയ പിടി ഹൃദയത്തിന് നല്ലതാണ്.', goodOats: 'ഓട്സും മുഴുധാന്യങ്ങളും കൊളസ്ട്രോൾ കുറയ്ക്കാൻ സഹായിക്കും.',
            fluidCounts: 'ദിവസത്തെ വെള്ളത്തിന്റെ അളവിൽ {fl} ml ആയി കണക്കാക്കണം.',
            fluidAsk: '{fl} ml വെള്ളമായി കണക്കാക്കണം. ദിവസം എത്ര വെള്ളം കുടിക്കാമെന്ന് ഡോക്ടറോട് ചോദിക്കുക.',
            kHigh: 'പൊട്ടാസ്യം കൂടുതൽ ({k} mg). നിങ്ങളുടെ രക്തത്തിലെ പൊട്ടാസ്യം കൂടുതലാണ്.', kAdvanced: 'പൊട്ടാസ്യം കൂടുതൽ ({k} mg). വൃക്ക ദുർബലമാകുമ്പോൾ പൊട്ടാസ്യം കെട്ടിക്കിടക്കാം.',
            kMid: '{k} mg പൊട്ടാസ്യം ഉണ്ട്. രക്തത്തിലെ പൊട്ടാസ്യം സാധാരണ നിലയിലാണെങ്കിൽ മാത്രം; ഡോക്ടറോട് ചോദിക്കുക.',
            kVery: 'പൊട്ടാസ്യം വളരെ കൂടുതൽ (ഒരു തവണ {k} mg). ഡോക്ടർ സമ്മതിക്കാതെ വൃക്കരോഗികൾ ഒഴിവാക്കണം.',
            kMeds: 'പൊട്ടാസ്യം കൂടുതൽ ({k} mg). നിങ്ങളുടെ BP / ഹൃദയ മരുന്നും ({m}) പൊട്ടാസ്യം കൂട്ടും.',
            phosAdd: 'ഫോസ്ഫേറ്റ് ചേർത്തിട്ടുണ്ട്, വൃക്കകൾക്ക് ഇത് പുറന്തള്ളാനാവില്ല.', phosHigh: 'ഫോസ്ഫറസ് കൂടുതൽ ({ph} mg).',
            proteinBig: 'പ്രോട്ടീൻ കൂടുതലുള്ള അളവ് ({p} g). വൃക്കരോഗത്തിൽ എത്ര പ്രോട്ടീൻ വേണമെന്ന് ഡോക്ടറോട് ചോദിക്കുക.',
            goodDialysis: 'നല്ല പ്രോട്ടീൻ ({p} g). ഡയാലിസിസ് ചെയ്യുന്നവർക്ക് കൂടുതൽ പ്രോട്ടീൻ വേണം.',
            starfruit: 'ചതുരപ്പുളി ദുർബലമായ വൃക്കകൾക്ക് വിഷമാണ്, കുറച്ചായാലും.', bilimbi: 'ഇരുമ്പൻ പുളിയിൽ ഓക്സലേറ്റ് വളരെ കൂടുതലാണ്. ജ്യൂസായി / ഒറ്റമൂലിയായി കുടിച്ച് കേരളത്തിൽ വൃക്ക തകരാറിലായിട്ടുണ്ട്.',
            bilimbiAll: 'കൊളസ്ട്രോളിനോ ഷുഗറിനോ ഒറ്റമൂലിയായി ഇരുമ്പൻ പുളി ജ്യൂസ് കുടിക്കരുത്: വൃക്കയ്ക്ക് കേടാകാം.',
            alcohol: 'മദ്യം വേണ്ട: {why}.', alcoholLiver: 'കരളിന് കേടാണ്', alcoholGout: 'ഗൗട്ട് വേദന കൂട്ടും', alcoholPreg: 'കുഞ്ഞിന് ദോഷമാണ്', alcoholSurgery: 'മുറിവ് ഉണങ്ങാൻ വൈകും',
            alcoholMed: '{m} മരുന്നും മദ്യവും ഒരുമിച്ച് അപകടമാണ്',
            spicy: 'എരിവ് അസിഡിറ്റി കൂട്ടാം.', sour: 'പുളിയും നാരങ്ങ വർഗ്ഗവും അസിഡിറ്റി കൂട്ടാം.', fatty: 'എണ്ണയും കൊഴുപ്പുമുള്ളത് അസിഡിറ്റി കൂട്ടാം.',
            caffeine: 'ചായയും കാപ്പിയും അസിഡിറ്റി കൂട്ടാം. കടുപ്പം കുറച്ച്, വെറും വയറ്റിൽ അല്ലാതെ കുടിക്കുക.', fizzy: 'സോഡ / ഗ്യാസ് ഉള്ള പാനീയങ്ങൾ അസിഡിറ്റി കൂട്ടും.', choc: 'ചോക്ലേറ്റ് അസിഡിറ്റി കൂട്ടാം.',
            heavySurgery: 'ശസ്ത്രക്രിയയ്ക്ക് ശേഷം എണ്ണയുള്ള കനത്ത ഭക്ഷണം ദഹിക്കാൻ പ്രയാസമാണ്.', goodHealing: 'പ്രോട്ടീൻ ({p} g) മുറിവ് ഉണങ്ങാൻ സഹായിക്കും.',
            purineHigh: 'പ്യൂരിൻ വളരെ കൂടുതൽ: യൂറിക് ആസിഡ് കൂട്ടി ഗൗട്ട് ഉണ്ടാക്കും.', purineMed: 'പ്യൂരിൻ ഉണ്ട്, യൂറിക് ആസിഡ് കൂട്ടും. കുറച്ച് മാത്രം.',
            sweetDrinkGout: 'മധുരമുള്ള പാനീയങ്ങൾ യൂറിക് ആസിഡ് കൂട്ടും.',
            ironGood: 'ഇരുമ്പ് (അയൺ) ധാരാളം: വിളർച്ചയ്ക്ക് നല്ലത്.', teaIron: 'ചായയും കാപ്പിയും അയൺ ആഗിരണം തടയും. ഭക്ഷണത്തിന് 1 മണിക്കൂർ മുമ്പോ ശേഷമോ കുടിക്കുക.',
            mercuryHigh: 'സ്രാവിൽ മെർക്കുറി കൂടുതലാണ്, കുഞ്ഞിന് ദോഷമാകാം.', mercuryMid: 'നെയ്മീനിൽ കുറച്ച് മെർക്കുറി ഉണ്ട്. ആഴ്ചയിൽ ഒരിക്കൽ മാത്രം.',
            rawPapaya: 'ഗർഭകാലത്ത് പച്ച പപ്പായ സാധാരണ ഒഴിവാക്കാറുണ്ട്. ഡോക്ടറോട് ചോദിക്കുക.', vitA: 'കരളിൽ വിറ്റാമിൻ A വളരെ കൂടുതലാണ്, ഗർഭകാലത്ത് അധികം നല്ലതല്ല.',
            rawPreg: 'പച്ച മീൻ, ഇറച്ചി, മുട്ട എന്നിവയിലെ അണുക്കൾ കുഞ്ഞിന് ദോഷം ചെയ്യാം. നന്നായി വേവിച്ച് മാത്രം കഴിക്കുക.',
            softCheese: 'സോഫ്റ്റ് ചീസിൽ ലിസ്റ്റീരിയ അണുക്കൾ ഉണ്ടാകാം. പാസ്ചറൈസ് ചെയ്ത പാലിൽ ഉണ്ടാക്കിയതും ചൂടാക്കിയതും മാത്രം.',
            rawLiver: 'കരൾ രോഗമുള്ളവർക്ക് പച്ച കക്കയിറച്ചി ഗുരുതരമായ അണുബാധ ഉണ്ടാക്കാം.',
            coffeePreg: 'ഗർഭകാലത്ത് ദിവസം 2 കപ്പ് കാപ്പി അല്ലെങ്കിൽ 3 കപ്പ് ചായ വരെ മാത്രം.',
            vitK: 'ഇലക്കറികളിൽ വിറ്റാമിൻ K ഉണ്ട്. {m} കഴിക്കുമ്പോൾ എല്ലാ ദിവസവും ഒരേ അളവിൽ കഴിക്കുക; പെട്ടെന്ന് കൂട്ടുകയോ കുറയ്ക്കുകയോ ചെയ്യരുത്.',
            grapefruit: '{m} കഴിക്കുമ്പോൾ ഇത് വേണ്ട: രക്തത്തിലെ മരുന്നിന്റെ അളവ് കൂട്ടും.',
            grapefruitMild: 'ഈ പഴം {m} മരുന്നിന്റെ അളവ് കൂട്ടാം. ഒഴിവാക്കുന്നതാണ് നല്ലത്.',
            thyroid: 'തൈറോയ്ഡ് ഗുളിക ({m}) വെറും വയറ്റിൽ കഴിച്ച് 30-60 മിനിറ്റ് കഴിഞ്ഞ് മാത്രം ഇത് കഴിക്കുക.',
            antibioticDairy: '{m} ഗുളികയിൽ നിന്ന് പാൽ, തൈര്, കാൽസ്യം ഭക്ഷണങ്ങൾ 2 മണിക്കൂർ അകലം പാലിക്കുക.',
            ironTablet: 'അയൺ ഗുളികയിൽ നിന്ന് ചായ, കാപ്പി, പാൽ 1 മണിക്കൂർ അകലം പാലിക്കുക.',
            fine: 'കാണിച്ച അളവിൽ നിങ്ങൾക്ക് കഴിക്കാം.',
            noInfoK: 'രക്തത്തിലെ പൊട്ടാസ്യം പരിശോധന കണ്ടെത്തിയില്ല, അതിനാൽ ഇത് പൊതുവായ മുന്നറിയിപ്പാണ്.',
            tipLeach: 'പൊട്ടാസ്യം കുറയ്ക്കാൻ: ചെറുതായി അരിഞ്ഞ് 2 മണിക്കൂർ ചൂടുവെള്ളത്തിൽ കുതിർത്ത്, ധാരാളം വെള്ളത്തിൽ വേവിച്ച് ആ വെള്ളം കളയുക.',
            tipSalt: 'ഉപ്പ് കുറച്ച് പാചകം ചെയ്യുക, മേശയിൽ ഉപ്പ് ചേർക്കരുത്. രുചിക്ക് നാരങ്ങ, കുരുമുളക്, ഇഞ്ചി, കറിവേപ്പില ഉപയോഗിക്കുക.',
            tipFry: 'എണ്ണയിൽ വറുക്കുന്നതിന് പകരം ആവിയിൽ വേവിക്കുക, ബേക്ക് ചെയ്യുക, അല്ലെങ്കിൽ കുറച്ച് എണ്ണയിൽ മൊരിക്കുക.', tipSugar: 'പഞ്ചസാര, ശർക്കര, തേൻ ഇല്ലാതെ കഴിക്കുക.',
            tipCoconut: 'തേങ്ങയും തേങ്ങാപ്പാലും കുറച്ച് ഉപയോഗിക്കുക.', tipHalf: 'പകുതി അളവ് കഴിക്കുക.', tipSpice: 'മുളകും മസാലയും കുറച്ച് ഉണ്ടാക്കുക.',
            tipNoSkin: 'തൊലിയും കാണുന്ന കൊഴുപ്പും കളയുക.'
        }
    };
    const TAGWORD = {
        fried: ['oily / fried food', 'എണ്ണയിൽ വറുത്തത്'], spicy: ['spicy food', 'എരിവുള്ള ഭക്ഷണം'], sweet: ['sweets and sugar', 'മധുരം'],
        alcohol: ['alcohol', 'മദ്യം'], redmeat: ['red meat', 'ചുവന്ന മാംസം'], nonveg: ['non-veg food', 'മാംസാഹാരം'], pickle: ['pickles', 'അച്ചാർ'],
        processed: ['bakery / packet food', 'ബേക്കറി / പാക്കറ്റ് ഭക്ഷണം'], caffeine: ['tea and coffee', 'ചായയും കാപ്പിയും'], coconut: ['coconut', 'തേങ്ങ'],
        salted: ['salty food', 'ഉപ്പുള്ള ഭക്ഷണം'], sour: ['sour food', 'പുളിയുള്ള ഭക്ഷണം']
    };
    const ALG = {
        milk: ['milk', 'പാൽ'], egg: ['egg', 'മുട്ട'], fish: ['fish', 'മീൻ'], shellfish: ['prawn / shellfish', 'ചെമ്മീൻ / കക്കയിറച്ചി'], peanut: ['peanut', 'കപ്പലണ്ടി'],
        treenut: ['nuts', 'നട്സ്'], gluten: ['wheat / gluten', 'ഗോതമ്പ് / ഗ്ലൂട്ടൻ'], soy: ['soya', 'സോയ'], sesame: ['sesame', 'എള്ള്']
    };

    // ---------- Conditions (id, words in reports, label) ----------
    const CONDS = [
        ['diabetes', /\b(diabet\w*|t2dm|t1dm|dm\s*(type)?\s*(ii|2|i|1)?\b|type\s*(2|ii)\s*dm|hyperglyc\w*|prediabet\w*|impaired fasting|igt\b|on insulin|diabetic diet)/i, ['Diabetes', 'പ്രമേഹം']],
        ['bp', /\b(hypertens\w*|htn\b|high blood pressure|high bp|elevated (blood )?pressure|shtn)/i, ['High BP', 'ഉയർന്ന BP']],
        ['heart', /\b(coronary|cad\b|ihd\b|ischa?emic heart|myocardial|\bmi\b|nstemi|stemi|angina|ptca|angioplasty|stent\w*|cabg|acs\b|acute coronary|heart attack)/i, ['Heart disease', 'ഹൃദ്രോഗം']],
        ['hf', /\b(heart failure|ccf\b|chf\b|hfref|hfpef|cardiomyopathy|lvef\s*[:\-]?\s*[1-3]\d\s*%|ef\s*[:\-]?\s*[1-3]\d\s*%|lv dysfunction)/i, ['Heart failure', 'ഹൃദയസ്തംഭനം']],
        ['ckd', /\b(ckd|chronic kidney|chronic renal|renal failure|kidney failure|renal impairment|nephropathy|aki\b|acute kidney|kidney disease|renal disease|raised creatinine|renal diet)/i, ['Kidney disease', 'വൃക്കരോഗം']],
        ['dialysis', /\b(dialysis|ha?emodialysis|capd\b|av fistula|esrd|end stage renal)/i, ['On dialysis', 'ഡയാലിസിസ്']],
        ['liver', /\b(cirrhosis|hepatitis|fatty liver|nafld|nash\b|masld|cld\b|chronic liver|liver disease|ascites|portal hypertension|alcoholic liver)/i, ['Liver disease', 'കരൾ രോഗം']],
        ['gerd', /\b(gerd|gord|reflux|gastritis|acid peptic|apd\b|hiatus hernia|dyspepsia|peptic ulcer|duodenal ulcer|gastric ulcer|acidity|heartburn)/i, ['Acidity / GERD', 'അസിഡിറ്റി / GERD']],
        ['surgery', /\b(surgery|surgical|operated|operation|post[\s-]?op\w*|laparoscop\w*|laparotomy|\w+ectomy|\w+otomy|\w+oplasty|hernia repair|anastomosis|sutures?|stitches|wound)\b/i, ['After surgery', 'ശസ്ത്രക്രിയയ്ക്ക് ശേഷം']],
        ['gout', /\b(gout\w*|hyperuric\w*|gouty)/i, ['Gout / uric acid', 'ഗൗട്ട് / യൂറിക് ആസിഡ്']],
        ['anaemia', /\b(ana?emi\w*|iron deficiency|low ha?emoglobin)/i, ['Anaemia', 'വിളർച്ച']],
        ['chol', /\b(dyslipid\w*|hyperlipid\w*|hypercholest\w*|high cholesterol|hypertriglycerid\w*|raised ldl)/i, ['High cholesterol', 'കൊളസ്ട്രോൾ']],
        ['pregnancy', /\b(pregnan\w*|antenatal|gestation\w*|primigravida|multigravida|g\d\s*p\d|weeks of amenorrh\w*|trimester)/i, ['Pregnancy', 'ഗർഭം']],
        ['thyroid', /\b(hypothyroid\w*|thyroxine|levothyroxine|hashimoto)/i, ['Low thyroid', 'തൈറോയ്ഡ് കുറവ്']]
    ];
    const CONDMAP = Object.fromEntries(CONDS.map(c => [c[0], c]));
    const NEG = /\b(no|not|non|denies|denied|negative|without|nil|r\/o|rule[sd]?\s*out|ruled out|no h\/o|no history|absent|neither|nor)\b[^.;\n]{0,40}$/i;
    const FAMILY = /\b(family history|f\/h|fh\b|father|mother|brother|sister|son|daughter|husband|wife|grand\w*)\b[^.;\n]{0,30}$/i;

    function sentenceAt(text, idx) {
        let a = idx, b = idx;
        while (a > 0 && !/[.\n;]/.test(text[a - 1]) && idx - a < 160) a--;
        while (b < text.length && !/[.\n;]/.test(text[b]) && b - idx < 160) b++;
        return text.slice(a, b).replace(/\s+/g, ' ').trim();
    }
    function findCond(text, re) {
        const g = new RegExp(re.source, 'gi');
        let m;
        while ((m = g.exec(text))) {
            const before = text.slice(Math.max(0, m.index - 60), m.index);
            if (NEG.test(before) || FAMILY.test(before)) continue;
            return sentenceAt(text, m.index);
        }
        return null;
    }

    // ---------- Medicines ----------
    const MEDS = [
        ['warfarin', /warfarin|acitrom|acenocoumarol|nicoumalone|sintrom/i],
        ['statin', /atorva|simva|lova(statin)?\b|atorvastatin|simvastatin|lovastatin/i],
        ['ccb_strong', /felodipine|nifedipine|nicardipine/i],
        ['ccb', /amlodipine|cilnidipine|amlong|stamlo/i],
        ['transplant', /tacrolimus|cyclosporin|ciclosporin|sirolimus|everolimus/i],
        ['ksparing', /\b\w*pril\b|\b\w*sartan\b|spironolactone|aldactone|eplerenone|amiloride|triamterene|sacubitril|entresto|ramipril|enalapril|telmisartan|losartan|olmesartan|telma\b|cardace/i],
        ['diabmed', /metformin|glimepiride|gliclazide|glipizide|glibenclamide|insulin|mixtard|glargine|lantus|humalog|novorapid|sitagliptin|vildagliptin|teneligliptin|dapagliflozin|empagliflozin|glycomet|amaryl/i],
        ['metro', /metronidazole|tinidazole|flagyl|metrogyl|ornidazole/i],
        ['sedative', /tramadol|alprazolam|clonazepam|diazepam|lorazepam|zolpidem|codeine|morphine|tapentadol|gabapentin|pregabalin|etizolam/i],
        ['paracetamol', /paracetamol|dolo|crocin|calpol|acetaminophen|pcm\b/i],
        ['bleed', /aspirin|ecosprin|clopidogrel|clopitab|ticagrelor|prasugrel|ibuprofen|diclofenac|aceclofenac|naproxen|apixaban|rivaroxaban|dabigatran/i],
        ['thyroid', /thyroxine|levothyroxine|thyronorm|eltroxin|thyrox/i],
        ['quinolone', /ciprofloxacin|ofloxacin|levofloxacin|norfloxacin|moxifloxacin|doxycycline|tetracycline|minocycline/i],
        ['iron', /ferrous|iron\b|fefol|livogen|orofer|autrin|dexorange|ferium|ferric|haem up/i]
    ];
    function medGroups(names) {
        const out = {};
        (names || []).forEach(n => {
            const s = String(n || '');
            MEDS.forEach(([g, re]) => { if (re.test(s) && !out[g]) out[g] = s.replace(/^(tab|cap|inj|syp)\.?\s*/i, '').split(/\s+/).slice(0, 2).join(' '); });
        });
        return out;
    }

    // ---------- Allergies (profile text) ----------
    function allergyTags(text) {
        const t = String(text || '').toLowerCase();
        if (!t || /^(none|nil|no|nkda|not known|none reported|na|n\/a)\.?$/.test(t.trim())) return [];
        const out = [];
        const add = (k, re) => { if (re.test(t) && !out.includes(k)) out.push(k); };
        add('milk', /milk|dairy|lactose|curd|പാൽ/); add('egg', /egg|മുട്ട/); add('shellfish', /prawn|shrimp|shellfish|crab|lobster|chemmeen|ചെമ്മീൻ|ഞണ്ട്/);
        add('fish', /\bfish\b|seafood|മീൻ/); add('peanut', /peanut|groundnut|kappalandi|കപ്പലണ്ടി/); add('treenut', /cashew|almond|walnut|tree ?nut|pista|\bnuts?\b|കശുവണ്ടി/);
        add('gluten', /wheat|gluten|celiac|coeliac|ഗോതമ്പ്/); add('soy', /\bsoy|soya/); add('sesame', /sesame|ellu|എള്ള്/);
        if (out.includes('shellfish') && /seafood/.test(t) && !out.includes('fish')) out.push('fish');
        return out;
    }

    // ---------- Lab values ----------
    const LABS = [
        ['k', /^(serum\s*)?potassium|^s\.?\s*k\+?$|^k\+?$/i], ['egfr', /egfr|gfr/i], ['creat', /creatinine/i], ['hba1c', /hba1c|glycated|glycosylated/i],
        ['fbs', /fasting (blood )?(sugar|glucose)|^fbs$|^fpg$/i], ['ua', /uric acid/i], ['hb', /^(ha?emoglobin|hb|hgb)$|^ha?emoglobin\s*\(?hb/i], ['ldl', /(?<!v)ldl/i], ['na', /^(serum\s*)?sodium|^s\.?\s*na\+?$|^na\+?$/i],
        ['phos', /phosph/i]
    ];
    function labValues(tests, text) {
        const out = {};
        (tests || []).forEach(t => {
            const pts = (t.points || []).slice().sort((a, b) => (a.date && b.date) ? a.date.localeCompare(b.date) : (a.doc || 0) - (b.doc || 0));
            const last = pts[pts.length - 1];
            if (!last) return;
            const v = parseFloat(last.value);
            if (!isFinite(v)) return;
            LABS.forEach(([k, re]) => { if (out[k] == null && re.test(String(t.name || '').trim())) out[k] = { v, unit: t.unit || '', date: last.date || '' }; });
        });
        // Fallback: simple "Potassium: 5.6" lines in the report text
        const T = String(text || '');
        const grab = (k, re, lo, hi) => {
            if (out[k] != null) return;
            const g = new RegExp(re.source, 'gi'); let m, last = null;
            while ((m = g.exec(T))) { const v = parseFloat(m.groups.v); if (isFinite(v) && v >= lo && v <= hi) last = v; }
            if (last != null) out[k] = { v: last, unit: '', date: '' };
        };
        grab('k', /\b(potassium|s\.?\s*k\+?|serum k\+?)\s*[:=\-]?\s*(?<v>\d{1,2}(\.\d+)?)/, 1.5, 9);
        grab('creat', /\b(creatinine|s\.?\s*creat\w*)\s*[:=\-]?\s*(?<v>\d{1,2}(\.\d+)?)/, 0.2, 20);
        grab('egfr', /\b(e?gfr)\s*[:=\-]?\s*(?<v>\d{1,3}(\.\d+)?)/, 2, 150);
        grab('hba1c', /\b(hba1c|glycated ha?emoglobin)\s*[:=\-]?\s*(?<v>\d{1,2}(\.\d+)?)/, 3, 20);
        grab('ua', /\b(uric acid|s\.?\s*uric acid)\s*[:=\-]?\s*(?<v>\d{1,2}(\.\d+)?)/, 1, 20);
        grab('hb', /(?<!glycated |glycosylated )\b(ha?emoglobin|hb)\s*[:=\-]?\s*(?<v>\d{1,2}(\.\d+)?)/, 3, 22);
        return out;
    }

    // ---------- Doctor's diet orders ----------
    function dietOrders(text) {
        const T = String(text || '');
        const o = { from: {} };
        const first = (re) => { const m = new RegExp(re.source, 'i').exec(T); return m ? { m, from: sentenceAt(T, m.index) } : null; };
        let r;
        if ((r = first(/\b((low|less|reduced?|restrict(ed)?|no added|minimal|avoid(\s+extra)?)\s+(salt|sodium)|(salt|sodium)\s+restrict\w*|salt[\s-]free|<\s*\d+(\.\d+)?\s*g(m|rams?)?\s*(of\s*)?salt)/))) { o.lowSalt = true; o.from.lowSalt = r.from; }
        if ((r = first(/\bfluids?\s*(intake\s*)?(restrict\w*|limit\w*|not more than|upto|up to|max(imum)?)\s*(to\s*|of\s*)?(\d+(\.\d+)?)\s*(l|lit(re|er)s?|ml)\b/)) ||
            (r = first(/\b(\d+(\.\d+)?)\s*(l|lit(re|er)s?|ml)\s*(of\s*)?(fluids?|water)\s*(\/|per|a|in)\s*(day|24)/))) {
            const nums = r.m[0].match(/(\d+(\.\d+)?)\s*(l|lit(re|er)s?|ml)\b/i);
            if (nums) { let v = parseFloat(nums[1]); if (!/ml/i.test(nums[3])) v *= 1000; if (v >= 500 && v <= 3000) { o.fluidMl = Math.round(v); o.from.fluid = r.from; } }
        }
        // Diet stage: the LAST one written wins (discharge advice comes after the hospital course)
        const stages = [['clear', /\b(clear (liquids?|fluids?)|sips of (water|fluids?)|nil by mouth|npo\b)/gi], ['liquid', /\b(liquid diet|full liquids?|fluid diet|liquids only|only liquids)/gi], ['soft', /\b(soft diet|semi[\s-]?solid|soft food|bland soft)/gi], ['normal', /\b(normal diet|regular diet|full diet|usual diet|normal food)/gi]];
        let best = null;
        stages.forEach(([k, re]) => { let m; while ((m = re.exec(T))) if (!best || m.index > best.i) best = { k, i: m.index }; });
        if (best) { o.phase = best.k; o.from.phase = sentenceAt(T, best.i); }
        if ((r = first(/\b(diabetic diet|sugar[\s-]free diet|avoid sugar|no sugar|restrict sugar)/))) { o.diabetic = true; o.from.diabetic = r.from; }
        if ((r = first(/\b(renal diet|kidney diet)/))) { o.renal = true; o.from.renal = r.from; }
        if ((r = first(/\b(low[\s-]fat diet|fat[\s-]free diet|avoid fatty)/))) { o.lowFat = true; o.from.lowFat = r.from; }
        if ((r = first(/\b(high[\s-]protein diet|protein[\s-]rich diet)/))) { o.highProtein = true; o.from.highProtein = r.from; }
        // "Avoid oily / spicy food, sweets, alcohol, red meat …"
        o.avoidTags = {}; o.avoidText = [];
        const avoid = /\b(avoid\w*|do not (eat|take|have|consume|drink)|don'?t (eat|take|have|drink)|no\s+(oily|fried|spicy|sweets?|alcohol|non[\s-]?veg|red meat|pickles?)|restrict|abstain|stop)\b/gi;
        let m;
        while ((m = avoid.exec(T))) {
            const s = T.slice(m.index, Math.min(T.length, m.index + 140)).split(/[.\n;]/)[0];
            const low = s.toLowerCase();
            const tag = (k, re) => { if (re.test(low) && !o.avoidTags[k]) o.avoidTags[k] = sentenceAt(T, m.index); };
            tag('fried', /oily|fried|fatty|deep[\s-]?fr|fast food|junk/); tag('spicy', /spic|chilli|chili|masala|hot food/); tag('sweet', /sweets?|sugar|sweetened|desserts?/);
            tag('alcohol', /alcohol|liquor|toddy|beer|wine|smoking and drinking|\bdrinking\b(?! water)/); tag('redmeat', /red meat|beef|mutton|pork/); tag('nonveg', /non[\s-]?veg/);
            tag('pickle', /pickle|achar/); tag('processed', /bakery|packet|processed|junk/); tag('caffeine', /coffee|tea\b|caffeine/); tag('salted', /salty|dry fish|dried fish|pappad|papad/);
            o.avoidText.push(low);
        }
        return o;
    }

    // ---------- Context: who we are checking for ----------
    // text: all report text; profile: neutrix_hospital_profile; tests: neutrixLabTrends.data.tests; medNames: list of medicine names
    // edits: { off: [cond ids], add: [cond ids], phase: 'auto'|'clear'|'liquid'|'soft'|'normal' }
    function readContext(text, profile, tests, medNames, edits) {
        profile = profile || {}; edits = edits || {};
        const T = String(text || '');
        const ptxt = [profile.condition, profile.conditions, profile.medicalHistory].filter(Boolean).join('. ');
        const conds = {};
        CONDS.forEach(([id, re]) => {
            const fromProfile = ptxt && findCond(ptxt, re);
            const fromReport = T && findCond(T, re);
            if (fromReport) conds[id] = { from: fromReport, src: 'report' };
            else if (fromProfile) conds[id] = { from: fromProfile, src: 'profile' };
        });
        // Surgery: "operation theatre" etc. without a procedure is common in letters; only keep it if a procedure-like word is there
        if (conds.surgery && !/(ectomy|otomy|oplasty|surgery|surgical|operated|post[\s-]?op|laparo|repair|anastomosis|sutures?|stitch)/i.test(conds.surgery.from)) delete conds.surgery;
        const labs = labValues(tests, T);
        const orders = dietOrders(T);
        // Lab values and diet orders can show a condition the words missed
        const labCond = (id, cond, why) => { if (cond && !conds[id]) conds[id] = { from: why, src: 'lab' }; };
        if (labs.hba1c) labCond('diabetes', labs.hba1c.v >= 6.5, `HbA1c ${labs.hba1c.v}%`);
        if (labs.fbs) labCond('diabetes', labs.fbs.v >= 126, `Fasting sugar ${labs.fbs.v}`);
        if (labs.egfr) labCond('ckd', labs.egfr.v < 60, `eGFR ${labs.egfr.v}`);
        if (labs.creat) labCond('ckd', labs.creat.v >= 1.5, `Creatinine ${labs.creat.v}`);
        if (labs.ua) labCond('gout', labs.ua.v >= 7.5, `Uric acid ${labs.ua.v}`);
        if (labs.hb) labCond('anaemia', labs.hb.v < 11, `Haemoglobin ${labs.hb.v}`);
        if (labs.ldl) labCond('chol', labs.ldl.v >= 160, `LDL ${labs.ldl.v}`);
        if (orders.diabetic && !conds.diabetes) conds.diabetes = { from: orders.from.diabetic, src: 'order' };
        if (orders.renal && !conds.ckd) conds.ckd = { from: orders.from.renal, src: 'order' };
        if (conds.dialysis && !conds.ckd) conds.ckd = { from: conds.dialysis.from, src: conds.dialysis.src };
        // The person's own changes ("this is not right" / "also check for")
        (edits.off || []).forEach(id => delete conds[id]);
        (edits.add || []).forEach(id => { if (CONDMAP[id] && !conds[id]) conds[id] = { from: '', src: 'you' }; });
        const phase = edits.phase && edits.phase !== 'auto' ? edits.phase : (orders.phase || null);
        const meds = medGroups(medNames);
        // How strict for potassium
        const k = labs.k ? labs.k.v : null;
        const kidneyAdvanced = !!(conds.dialysis || /\bckd\s*(stage)?\s*[-:]?\s*(4|5|iv|v)\b/i.test(T) || (labs.egfr && labs.egfr.v < 30) || (labs.creat && labs.creat.v >= 3));
        return {
            conds, orders, labs, meds, phase, allergies: allergyTags(profile.allergies),
            kHigh: k != null && k > 5.0, kLow: k != null && k < 3.5, kKnown: k != null, kidneyAdvanced,
            strictSalt: !!(orders.lowSalt || conds.hf || conds.dialysis || (conds.liver && /ascites/i.test(T)))
        };
    }

    // Food names a report sentence can mention ("avoid banana", "no pappadam")
    const GENERIC = new Set('curry rice fish chicken beef mutton eggs milk water juice soup fried roast bread coffee chips white brown plain sweet salt with small fresh packet drink salad meen kozhi irachi chor choru thoran vellam paal kanji payasam biscuit biscuits masala fruit dosha'.split(' '));
    function namesOf(food) {
        if (food._names) return food._names;
        const n = [food.en.replace(/\(.*?\)/g, '').trim().toLowerCase()].filter(x => x.length >= 5);
        String(food.al || '').toLowerCase().split(/\s+/).forEach(w => { if (w.length >= 5 && !GENERIC.has(w) && !n.includes(w)) n.push(w); });
        food._names = n.map(x => x.replace(/[^a-z ]/g, '')).filter(Boolean);
        return food._names;
    }

    // ---------- One food for this person ----------
    function per(food, mult) {
        const f = (food.g / 100) * (mult || 1), n = food.n, o = {};
        for (const key in n) o[key] = Math.round(n[key] * f * 10) / 10;
        o.g = Math.round(food.g * (mult || 1));
        return o;
    }
    function check(food, ctx, mult, lang) {
        const L = W[lang === 'Malayalam' ? 'Malayalam' : 'English'];
        const mi = lang === 'Malayalam' ? 1 : 0;
        const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
        const p = per(food, mult);
        const tags = new Set(food.tags), C = ctx.conds, M = ctx.meds;
        const out = [], tips = new Set();
        const add = (lvl, by, key, v = {}) => out.push({ lvl, by, text: fill(L[key], v) });
        const condName = id => CONDMAP[id] ? CONDMAP[id][2][mi] : id;
        const isMeat = ['meat', 'fish'].includes(food.cat);
        const salt = Math.round(p.na * 2.54 / 100) / 10;

        // 1. Allergies
        food.alg.forEach(a => { if (ctx.allergies.includes(a)) add(2, 'allergy', 'allergy', { x: ALG[a] ? ALG[a][mi] : a }); });

        // 2. Doctor's orders
        const ord = ctx.orders || {};
        Object.keys(ord.avoidTags || {}).forEach(t => {
            const hit = t === 'nonveg' ? (isMeat || food.alg.includes('egg') && food.cat === 'meat') : t === 'sweet' ? (tags.has('sweet') || p.s >= 8) : t === 'salted' ? (tags.has('salted') || tags.has('pickle') || food.id === 'pappadam') : tags.has(t);
            if (hit) out.push({ lvl: 2, by: 'doctor', text: fill(L.docAvoidTag, { x: TAGWORD[t][mi] }), from: ord.avoidTags[t] });
        });
        if ((ord.avoidText || []).some(s => namesOf(food).some(w => new RegExp('\\b' + w + '\\b').test(s)))) add(2, 'doctor', 'docAvoid');
        if (ctx.phase === 'clear' && food.tex !== 'clear') out.push({ lvl: 2, by: 'doctor', text: L.notYetClear, from: ord.from && ord.from.phase });
        else if (ctx.phase === 'liquid' && !['clear', 'liquid'].includes(food.tex)) out.push({ lvl: 2, by: 'doctor', text: L.notYetLiquid, from: ord.from && ord.from.phase });
        else if (ctx.phase === 'soft' && food.tex === 'normal') out.push({ lvl: 2, by: 'doctor', text: L.notYetSoft, from: ord.from && ord.from.phase });
        else if (ctx.phase === 'soft' && (tags.has('fried') || tags.has('spicy'))) add(1, 'doctor', 'heavySoft');

        // 3. Salt (BP, heart, heart failure, kidney, liver, or the doctor said low salt)
        const saltGroup = C.bp || C.heart || C.hf || C.ckd || C.liver || ord.lowSalt;
        if (saltGroup) {
            const by = ord.lowSalt ? 'doctor' : C.hf ? 'hf' : C.bp ? 'bp' : C.ckd ? 'ckd' : C.heart ? 'heart' : 'liver';
            const [hi, mid] = ctx.strictSalt ? [500, 250] : [700, 400];
            if (tags.has('salt_sub')) { /* handled with potassium */ }
            else if (tags.has('salt') || p.na >= hi) {
                // Home cooking: the salt is up to the cook, so "less salt" is the advice, not "never"
                const home = !tags.has('salt') && !tags.has('processed') && !tags.has('salted') && !tags.has('pickle') && ['breakfast', 'rice', 'curry', 'meat', 'fish', 'dairy', 'drink'].includes(food.cat);
                add(home ? 1 : 2, by, home ? 'saltHome' : 'saltHigh', { na: Math.round(p.na), salt });
            }
            else if (tags.has('pickle') || tags.has('salted')) add(ctx.strictSalt ? 2 : 1, by, 'saltyFood');
            else if (p.na >= mid) add(1, by, 'saltMid', { na: Math.round(p.na), salt });
            else if (food.n.na >= 1000) add(1, by, 'saltyFood');
            if (p.na >= mid) tips.add('tipSalt');
        }

        // 4. Diabetes
        if (C.diabetes) {
            if (p.s >= 10) { add(2, 'diabetes', 'sugarHigh', { s: Math.round(p.s) }); tips.add('tipSugar'); }
            else if (p.s >= 4) { add(1, 'diabetes', 'sugarMid', { s: Math.round(p.s) }); tips.add('tipSugar'); }
            if (tags.has('juice')) add(1, 'diabetes', 'juice');
            if (p.c - p.s >= 60) { add(1, 'diabetes', 'carbBig', { c: Math.round(p.c) }); tips.add('tipHalf'); }
            else if (food.gi >= 70 && p.c >= 30) { add(1, 'diabetes', 'giHigh', { gi: food.gi }); tips.add('tipHalf'); }
            if (tags.has('fried') && tags.has('maida')) add(1, 'diabetes', 'friedRefined');
            if (food.cat === 'fruit' && p.c >= 25) { add(1, 'diabetes', 'fruitBig', { c: Math.round(p.c) }); tips.add('tipHalf'); }
            if (p.fib >= 4 && p.c <= 45 && p.s < 4) add(-1, 'diabetes', 'goodFibre', { fib: p.fib });
            else if (p.p >= 10 && p.c <= 10 && !tags.has('fried') && !tags.has('alcohol')) add(-1, 'diabetes', 'goodProteinLowCarb');
        }

        // 5. Heart and cholesterol
        if (C.heart || C.chol || C.hf || ord.lowFat) {
            const by = ord.lowFat ? 'doctor' : C.chol ? 'chol' : C.heart ? 'heart' : 'hf';
            if (tags.has('trans')) add(C.heart ? 2 : 1, by, 'trans');
            if (tags.has('fried')) { add(1, by, 'fried'); tips.add('tipFry'); }
            if (p.sf >= 6) { add(1, by, 'satFat', { sf: p.sf }); if (tags.has('coconut')) tips.add('tipCoconut'); }
            if (tags.has('organ')) add(1, by, 'organ');
            if (tags.has('redmeat')) tips.add('tipNoSkin');
            if (food.cat === 'fish' && !tags.has('fried') && !tags.has('salted') && p.sf < 6) add(-1, by, 'goodFish');
            if (['almonds', 'walnuts'].includes(food.id)) add(-1, by, 'goodNuts');
            if (['oats', 'rice_brown', 'puttu_ragi', 'puttu_wheat', 'chapati', 'ragi_kurukku'].includes(food.id)) add(-1, by, 'goodOats');
        }

        // 6. Fluid (doctor's limit, heart failure, dialysis)
        if (p.fl > 0 && (ord.fluidMl || C.hf || C.dialysis)) {
            const fl = Math.round(p.fl);
            if (ord.fluidMl) out.push({ lvl: fl >= ord.fluidMl * 0.25 ? 1 : 0, by: 'doctor', text: fill(L.fluidCounts, { fl }), from: ord.from.fluid });
            else add(fl >= 200 ? 1 : 0, C.hf ? 'hf' : 'dialysis', 'fluidAsk', { fl });
        }

        // 7. Kidneys: potassium, phosphorus, protein, star fruit
        const kidney = C.ckd || C.dialysis;
        if (tags.has('starfruit') && kidney) add(2, C.dialysis ? 'dialysis' : 'ckd', 'starfruit');
        if (tags.has('bilimbi')) add(kidney ? 2 : 1, kidney ? 'ckd' : 'all', kidney ? 'bilimbi' : 'bilimbiAll');
        if (tags.has('salt_sub') && (kidney || ctx.kHigh || M.ksparing)) add(2, kidney ? 'ckd' : M.ksparing ? 'medicine' : 'lab', 'saltSubBad');
        const kk = Math.round(p.k);
        if ((kidney || ctx.kHigh) && !ctx.kLow && !tags.has('salt_sub')) {
            const by = ctx.kHigh ? 'lab' : C.dialysis ? 'dialysis' : 'ckd';
            if (ctx.kHigh || ctx.kidneyAdvanced) {
                const [hi, mid] = [350, 200];
                if (kk >= hi) add(2, by, ctx.kHigh ? 'kHigh' : 'kAdvanced', { k: kk });
                else if (kk >= mid) add(1, by, ctx.kHigh ? 'kHigh' : 'kAdvanced', { k: kk });
            } else if (kk >= 600) add(2, by, 'kVery', { k: kk });
            else if (kk >= 350) out.push({ lvl: 1, by, text: fill(L.kMid, { k: kk }), note: ctx.kKnown ? '' : L.noInfoK });
            if (kk >= 200 && ['curry', 'fruit'].includes(food.cat) && !['salad', 'cucumber'].includes(food.id) && (tags.has('potato') || /potato|kappa|cheera|palak|muringa|vendakka|pavakka|erissery|koottu|avial|beetroot|thoran/.test(food.id))) tips.add('tipLeach');
        } else if (M.ksparing && kk >= 400 && !ctx.kLow) {
            add(1, 'medicine', 'kMeds', { k: kk, m: M.ksparing });
        }
        if (kidney) {
            const by = C.dialysis ? 'dialysis' : 'ckd';
            if (tags.has('phos_add')) add(2, by, 'phosAdd');
            else if (p.ph >= (ctx.kidneyAdvanced ? 250 : 300)) add(1, by, 'phosHigh', { ph: Math.round(p.ph) });
            if (C.dialysis) { if (p.p >= 7 && !tags.has('fried') && !tags.has('processed') && p.na < 500 && p.ph < 300) add(-1, 'dialysis', 'goodDialysis', { p: Math.round(p.p) }); }
            else if (p.p >= 25) add(1, 'ckd', 'proteinBig', { p: Math.round(p.p) });
        }

        // 8. Liver
        if (C.liver) {
            if (tags.has('alcohol')) add(2, 'liver', 'alcohol', { why: L.alcoholLiver });
            if (tags.has('fried')) { add(1, 'liver', 'fried'); tips.add('tipFry'); }
            if (tags.has('raw_animal') && food.alg.includes('shellfish')) add(2, 'liver', 'rawLiver');
            if (p.s >= 10 && !C.diabetes) add(1, 'liver', 'sugarHigh', { s: Math.round(p.s) });
        }

        // 9. Acidity
        if (C.gerd) {
            const trig = [];
            if (tags.has('spicy') || tags.has('pickle')) trig.push('spicy');
            if (tags.has('sour') || tags.has('citrus')) trig.push('sour');
            if (tags.has('fried') || p.f >= 15) trig.push('fatty');
            if (food.caff >= 25) trig.push('caffeine');
            if (tags.has('carbonated')) trig.push('fizzy');
            if (tags.has('chocolate')) trig.push('choc');
            trig.forEach(k => add(trig.length >= 3 || k === 'fizzy' ? 2 : 1, 'gerd', k));
            if (tags.has('alcohol')) add(2, 'gerd', 'fizzy');
            if (trig.includes('spicy')) tips.add('tipSpice');
        }

        // 10. After surgery
        if (C.surgery) {
            if (tags.has('alcohol')) add(2, 'surgery', 'alcohol', { why: L.alcoholSurgery });
            if (tags.has('fried') && !ctx.phase) { add(1, 'surgery', 'heavySurgery'); tips.add('tipFry'); }
            if (p.p >= 10 && !tags.has('fried') && !tags.has('alcohol') && !tags.has('processed')) add(-1, 'surgery', 'goodHealing', { p: Math.round(p.p) });
        }

        // 11. Gout
        if (C.gout) {
            if (tags.has('purine_high') || tags.has('organ')) add(2, 'gout', 'purineHigh');
            else if (tags.has('purine_med')) { add(1, 'gout', 'purineMed'); tips.add('tipHalf'); }
            if (tags.has('alcohol')) add(2, 'gout', 'alcohol', { why: L.alcoholGout });
            if (p.fl > 0 && p.s >= 8) add(1, 'gout', 'sweetDrinkGout');
        }

        // 12. Anaemia
        if (C.anaemia) {
            if (tags.has('iron')) add(-1, 'anaemia', 'ironGood');
            if (food.caff > 0) add(0, 'anaemia', 'teaIron');
        }

        // 13. Pregnancy
        if (C.pregnancy) {
            if (tags.has('alcohol')) add(2, 'pregnancy', 'alcohol', { why: L.alcoholPreg });
            if (tags.has('mercury_high')) add(2, 'pregnancy', 'mercuryHigh');
            if (tags.has('mercury_mod')) add(1, 'pregnancy', 'mercuryMid');
            if (tags.has('raw_papaya')) add(1, 'pregnancy', 'rawPapaya');
            if (tags.has('vitA_high')) add(1, 'pregnancy', 'vitA');
            if (food.caff >= 60) add(1, 'pregnancy', 'coffeePreg');
            if (tags.has('raw_animal')) add(2, 'pregnancy', 'rawPreg');
            if (tags.has('soft_cheese')) add(1, 'pregnancy', 'softCheese');
        }

        // 14. Medicines
        if (M.warfarin && tags.has('vitK')) add(1, 'medicine', 'vitK', { m: M.warfarin });
        if (tags.has('grapefruit')) {
            const strong = M.statin || M.ccb_strong || M.transplant;
            if (strong) add(2, 'medicine', 'grapefruit', { m: strong });
            else if (M.ccb) add(1, 'medicine', 'grapefruitMild', { m: M.ccb });
        }
        if (tags.has('alcohol')) {
            const g = M.metro || M.sedative || M.warfarin || M.diabmed || M.paracetamol || M.bleed;
            if (g) add(2, 'medicine', 'alcohol', { why: fill(L.alcoholMed, { m: g }) });
        }
        if (M.thyroid && (food.alg.includes('milk') || food.alg.includes('soy') || food.caff > 0 || tags.has('calcium') || p.fib >= 5)) add(0, 'medicine', 'thyroid', { m: M.thyroid });
        if (M.quinolone && (food.alg.includes('milk') || tags.has('calcium'))) add(0, 'medicine', 'antibioticDairy', { m: M.quinolone });
        if (M.iron && (food.caff > 0 || food.alg.includes('milk') && food.cat !== 'meat')) add(0, 'medicine', 'ironTablet');

        // Strictest wins; good only when nothing is against it
        let level = 0;
        out.forEach(r => { if (r.lvl > level) level = r.lvl; });
        if (level === 0 && out.some(r => r.lvl === -1)) level = -1;
        out.sort((a, b) => b.lvl - a.lvl);
        out.forEach(r => { r.who = r.by === 'doctor' ? (mi ? 'ഡോക്ടറുടെ നിർദ്ദേശം' : "Doctor's advice") : r.by === 'medicine' ? (mi ? 'മരുന്ന്' : 'Medicine') : r.by === 'allergy' ? (mi ? 'അലർജി' : 'Allergy') : r.by === 'lab' ? (mi ? 'രക്തപരിശോധന' : 'Blood test') : r.by === 'all' ? (mi ? 'എല്ലാവർക്കും' : 'For everyone') : condName(r.by); });
        return { level, reasons: out, tips: [...tips].map(k => L[k]), per: p, salt };
    }

    // ---------- Today's totals ----------
    function limits(ctx) {
        const C = ctx.conds, o = ctx.orders || {};
        const lim = { na: ctx.strictSalt ? 1500 : 2000 };
        if (C.ckd || C.dialysis || ctx.kHigh) lim.k = ctx.kLow ? null : 2000;
        if (C.dialysis || ctx.kidneyAdvanced) lim.ph = 1000;
        if (o.fluidMl) lim.fl = o.fluidMl;
        if (C.diabetes) lim.s = 25;
        return lim;
    }
    function totals(plate, byId, ctx) {
        const sum = { kcal: 0, p: 0, c: 0, s: 0, f: 0, sf: 0, fib: 0, na: 0, k: 0, ph: 0, fl: 0 };
        (plate || []).forEach(it => {
            const f = byId[it.id]; if (!f) return;
            const p = per(f, it.mult || 1);
            for (const k in sum) sum[k] += p[k] || 0;
        });
        for (const k in sum) sum[k] = Math.round(sum[k] * 10) / 10;
        return { sum, lim: limits(ctx) };
    }

    // Best swap for this person: a listed swap that is better than the food itself
    function swapsFor(food, byId, ctx, lang) {
        const now = check(food, ctx, 1, lang).level;
        return (food.sw || []).map(id => byId[id]).filter(Boolean)
            .map(f => ({ f, r: check(f, ctx, 1, lang) }))
            .filter(x => x.r.level < now && x.r.level < 2)
            .sort((a, b) => a.r.level - b.r.level).slice(0, 2);
    }

    // Search: English, Malayalam and the way people type it ("meen curry", "kappa")
    function search(foods, q) {
        q = String(q || '').trim().toLowerCase();
        if (!q) return foods;
        const parts = q.split(/\s+/);
        const score = f => {
            const hay = `${f.en} ${f.ml} ${f.al}`.toLowerCase();
            if (!parts.every(p => hay.includes(p))) return -1;
            let s = 0;
            if (f.en.toLowerCase().startsWith(q) || f.ml.startsWith(q)) s += 10;
            if ((' ' + f.al + ' ').toLowerCase().includes(' ' + q + ' ')) s += 6;
            if (f.en.toLowerCase().includes(q)) s += 3;
            return s;
        };
        return foods.map(f => [f, score(f)]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    }

    const api = { CONDS, readContext, check, per, totals, limits, swapsFor, search, medGroups, allergyTags, labValues, dietOrders, W, ALG, TAGWORD };
    if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NxFood = api;
})(typeof window !== 'undefined' ? window : globalThis);

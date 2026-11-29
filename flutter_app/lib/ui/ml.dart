// Malayalam for the app's own words. T('English') gives the Malayalam when the app is in Malayalam.
// (My Care, warnings and safety checks use the website's own Malayalam from care_data.json.)
import '../core/data.dart';

String T(String en) => Data.malayalam ? (_ml[en] ?? en) : en; // ignore: non_constant_identifier_names

const Map<String, String> _ml = {
  'Home': 'ഹോം', 'Medicines': 'മരുന്നുകൾ', 'Tracker': 'ട്രാക്കർ', 'More': 'കൂടുതൽ', 'Emma': 'എമ്മ',
  'Morning': 'സുപ്രഭാതം', 'Afternoon': 'ശുഭ ഉച്ച', 'Evening': 'ശുഭ സന്ധ്യ', 'Good night': 'ശുഭരാത്രി',
  'ALL DONE TODAY': 'ഇന്നത്തേത് കഴിഞ്ഞു', 'MISSED': 'വിട്ടുപോയി', 'NEXT': 'അടുത്തത്',
  'See schedule': 'ഷെഡ്യൂൾ കാണുക', 'What should I do?': 'ഞാൻ എന്ത് ചെയ്യണം?', 'Take now': 'ഇപ്പോൾ കഴിക്കുക',
  'Your day': 'നിങ്ങളുടെ ദിവസം', 'See all': 'എല്ലാം കാണുക', 'Your tools': 'നിങ്ങളുടെ ടൂളുകൾ',
  'Reports': 'റിപ്പോർട്ടുകൾ', 'Medicine plan': 'മരുന്ന് പ്ലാൻ', 'Check-ups': 'ചെക്കപ്പുകൾ', 'Progress': 'പുരോഗതി',
  'Ask Doctor': 'ഡോക്ടറോട് ചോദിക്കുക', 'Family': 'കുടുംബം', 'QR card': 'QR കാർഡ്', 'My issues': 'എന്റെ പ്രശ്നങ്ങൾ',
  '3D View': '3D കാഴ്ച', 'Exercise coach': 'വ്യായാമ പരിശീലകൻ', 'Profile': 'പ്രൊഫൈൽ',
  'Start with your report': 'റിപ്പോർട്ടിൽ നിന്ന് തുടങ്ങുക', 'No medicine schedule yet': 'മരുന്ന് ഷെഡ്യൂൾ ഇതുവരെ ഇല്ല',
  'Open Medicines to make your schedule from your report.': 'റിപ്പോർട്ടിൽ നിന്ന് ഷെഡ്യൂൾ ഉണ്ടാക്കാൻ മരുന്നുകൾ തുറക്കുക.',
  'Upload report': 'റിപ്പോർട്ട് അപ്‌ലോഡ് ചെയ്യുക', 'Open Medicines': 'മരുന്നുകൾ തുറക്കുക',
  'Done': 'കഴിഞ്ഞു', 'Missed': 'വിട്ടുപോയി', 'Next': 'അടുത്തത്', 'Later': 'പിന്നീട്',
  'Reports & summary': 'റിപ്പോർട്ടുകളും സംഗ്രഹവും', 'Progress & charts': 'പുരോഗതിയും ചാർട്ടുകളും', 'Doctor Card (PDF)': 'ഡോക്ടർ കാർഡ് (PDF)',
  'Family sharing': 'കുടുംബവുമായി പങ്കിടൽ', 'Emergency QR card': 'എമർജൻസി QR കാർഡ്', 'Emergency': 'അടിയന്തരം',
  'Theme': 'തീം', 'Phone setting': 'ഫോൺ ക്രമീകരണം', 'Dark': 'ഡാർക്ക്', 'Light': 'ലൈറ്റ്', 'Language': 'ഭാഷ',
  'Medicine reminders': 'മരുന്ന് ഓർമ്മപ്പെടുത്തൽ', 'On': 'ഓൺ', 'Off': 'ഓഫ്', 'Sync now': 'ഇപ്പോൾ സിങ്ക് ചെയ്യുക',
  'Syncing…': 'സിങ്ക് ചെയ്യുന്നു…', 'Synced': 'സിങ്ക് ചെയ്തു', 'Up to date': 'പുതുക്കിയതാണ്', 'Privacy policy': 'സ്വകാര്യതാ നയം',
  'Open the website': 'വെബ്സൈറ്റ് തുറക്കുക', 'Check for updates': 'അപ്ഡേറ്റ് പരിശോധിക്കുക', 'Checking…': 'പരിശോധിക്കുന്നു…',
  'You have the latest version ✓': 'ഏറ്റവും പുതിയ പതിപ്പാണ് ✓', 'New version found': 'പുതിയ പതിപ്പ് ലഭ്യമാണ്',
  'Could not check. Try again': 'പരിശോധിക്കാനായില്ല, വീണ്ടും ശ്രമിക്കുക', 'Same account as the website': 'വെബ്സൈറ്റിലെ അതേ അക്കൗണ്ട്',
  'Sign out': 'സൈൻ ഔട്ട്', 'Fingerprint lock': 'ഫിംഗർപ്രിന്റ് ലോക്ക്', 'Emma’s voice': 'എമ്മയുടെ ശബ്ദം',
  'Add today’s readings. Your family and doctor see the trend.': 'ഇന്നത്തെ റീഡിംഗുകൾ ചേർക്കുക. കുടുംബത്തിനും ഡോക്ടർക്കും മാറ്റം കാണാം.',
  'Sugar mg/dL': 'ഷുഗർ mg/dL', 'Weight kg': 'ഭാരം kg', 'How do you feel? Any symptoms?': 'എങ്ങനെയുണ്ട്? എന്തെങ്കിലും ലക്ഷണങ്ങൾ?',
  'Save readings': 'റീഡിംഗുകൾ സേവ് ചെയ്യുക', 'Recent': 'സമീപകാലം', 'Nothing saved yet.': 'ഇതുവരെ ഒന്നും സേവ് ചെയ്തിട്ടില്ല.',
  'Type at least one reading.': 'ഒരു റീഡിംഗെങ്കിലും ടൈപ്പ് ചെയ്യുക.', 'Saved ✓': 'സേവ് ചെയ്തു ✓',
  'Back to today': 'ഇന്നിലേക്ക് മടങ്ങുക', 'Make my schedule': 'എന്റെ ഷെഡ്യൂൾ ഉണ്ടാക്കുക', 'Mark as taken': 'കഴിച്ചതായി അടയാളപ്പെടുത്തുക',
  'Missed a dose? What to do': 'ഡോസ് വിട്ടുപോയോ? എന്ത് ചെയ്യണം', 'When needed': 'ആവശ്യമുള്ളപ്പോൾ',
  'Your schedule is not made yet.': 'നിങ്ങളുടെ ഷെഡ്യൂൾ ഇതുവരെ ഉണ്ടാക്കിയിട്ടില്ല.',
  'This day is in the future. You can tick doses on the day.': 'ഈ ദിവസം വരാനിരിക്കുന്നതാണ്. അന്ന് ഡോസുകൾ ടിക്ക് ചെയ്യാം.',
  'All good': 'എല്ലാം ശരി', 'No alerts right now': 'ഇപ്പോൾ മുന്നറിയിപ്പുകളില്ല', 'Today': 'ഇന്ന്',
  'Previous day': 'മുമ്പത്തെ ദിവസം', 'Next day': 'അടുത്ത ദിവസം',
  'Type or tap the mic…': 'ടൈപ്പ് ചെയ്യുക അല്ലെങ്കിൽ മൈക്ക് അമർത്തുക…', 'What should I take now?': 'ഇപ്പോൾ എന്ത് കഴിക്കണം?',
  'Explain my report simply': 'എന്റെ റിപ്പോർട്ട് ലളിതമായി പറയൂ', 'What can I eat?': 'എനിക്ക് എന്ത് കഴിക്കാം?',
  'When is my next check-up?': 'അടുത്ത ചെക്കപ്പ് എപ്പോഴാണ്?',
};

// Family sharing in the app is the main app's own page (Family Sharing: who can see, one-time codes, stop for one
// person; Looking after: people who shared with you), shown inside the app.
import 'package:flutter/material.dart';

import '../core/data.dart';
import 'web_feature.dart';

void openFamily(BuildContext context) => openPage(context, 'family.html', Data.L('Family sharing', 'കുടുംബ പങ്കിടൽ'));

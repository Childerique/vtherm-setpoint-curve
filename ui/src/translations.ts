/**
 * Les textes des écrans, en anglais et en français.
 *
 * Le tableau de bord choisit la langue (celle du profil de l'utilisateur dans
 * Home Assistant). L'anglais donne la liste des clés : une clé qui n'existe pas
 * en anglais ne compile pas. Le français est complet (vérifié par un test).
 *
 * Les paramètres s'écrivent {nom} : t("chart.marker", { name: "Salon" }).
 */

import { defineTranslations } from "@vtherm/dashboard-sdk";
import type { CompleteCatalog, TranslationParams } from "@vtherm/dashboard-sdk";

export const en = {
  // Entrées du menu et titres
  "contribution.title": "Setpoint curve",
  "central.title": "Setpoint curve – central settings",
  "central.intro":
    "Shifts the setpoint sent to the air conditioner according to the gap between the setpoint and the outdoor temperature. These settings apply to every thermostat that follows the central settings.",
  "central.followers": {
    one: "{count} thermostat follows them: {names}.",
    other: "{count} thermostats follow them: {names}.",
  },
  "central.no_followers": "No thermostat follows them for now.",
  "thermostat.title": "Setpoint curve",

  // Interrupteurs propres au thermostat
  "field.enabled.label": "Apply the curve to this thermostat",
  "field.enabled.helper": "When off, Versatile Thermostat sends its setpoint as usual.",
  "field.use_central.label": "Use the central settings",
  "field.use_central.helper":
    "The curve, the rounding and the indoor correction then come from the general configuration. When you turn this off, the thermostat starts from a copy of the central settings.",
  "central.inherited":
    "This thermostat uses the central settings. Change them in the general configuration, section “Setpoint curve”.",

  // Forme de la courbe
  "section.curve": "Curve",
  "field.curve_type.label": "Type of curve",
  "curve_type.line": "Straight line through 2 points",
  "curve_type.logistic": "S curve",
  "curve_type.formula": "My own formula",
  "curve_type.line.helper":
    "The line goes through the two points and goes on beyond them. The shift stays between 0 and the maximum shift.",
  "curve_type.logistic.helper":
    "An S curve through the two points, which tends towards the maximum shift for small gaps and towards 0 for large gaps. The point with the larger gap must have the smaller shift.",
  "curve_type.formula.helper":
    "Write the shift as a function of the gap. The result is kept between 0 and the maximum shift.",
  "field.point_1": "Point 1",
  "field.point_2": "Point 2",
  "field.gap.label": "Gap",
  "field.offset.label": "Shift",
  "field.max_offset.label": "Maximum shift",
  "field.max_offset.helper": "The shift never goes above this value.",
  "field.formula.label": "Formula",
  "field.formula.helper": "The variable is x (the gap, in °C). Example: 2 - 0.1 * x",
  "field.formula.stored": "Saved formula, used if you choose “My own formula”:",

  // Arrondi
  "section.rounding": "Rounding",
  "field.hysteresis.label": "Rounding hysteresis",
  "field.hysteresis.helper":
    "Avoids sending setpoint changes to the air conditioner too often, which would start it up for nothing. The setpoint is rounded to the step of the air conditioner; the previous value is kept until the computed value goes this far beyond the middle between two steps. 0 = no hysteresis (plain rounding).",

  // Correction intérieure
  "section.indoor": "Indoor correction",
  "field.indoor_enabled.label": "Correct with the room temperature",
  "field.indoor_enabled.helper":
    "Reduces the shift when the room is below the setpoint (heating), increases it above. Factor = 1 − gain × (setpoint − room), kept between the minimum and the maximum.",
  "field.indoor_gain.label": "Gain",
  "field.factor_min.label": "Minimum factor",
  "field.factor_max.label": "Maximum factor",

  // Graphique
  "chart.label": "Shift of the setpoint as a function of the gap",
  "chart.axis.gap": "Gap (°C)",
  "chart.axis.offset": "Shift (°C)",
  "chart.max": "max {value}",
  "chart.max_outside": "Maximum shift: {value} °C (above the chart)",
  "chart.handle": "Point {index}: gap {gap} °C, shift {offset} °C. Arrow keys move it.",
  "chart.marker": "{name}: gap {gap} °C → {shift}",
  "chart.shift": "shift {offset} °C",
  "chart.shift_factor": "shift {offset} × {factor} = {final} °C",
  "chart.marker_sent": " → {unrounded} °C → rounded and sent: {sent} °C",
  "chart.marker_sent_only": " → rounded and sent: {sent} °C",
  "chart.marker_held": " (kept by the rounding hysteresis)",
  "chart.marker_off": " (curve off for this thermostat)",
  "chart.legend.label": "Show or hide",
  "chart.legend.curve": "Curve",
  "chart.legend.handles": "Points",
  "chart.legend.max": "Maximum shift",
  "chart.dashed_help":
    "Dotted: the curve multiplied by the indoor factor of the thermostat, with the current room temperature — the shift it really gets.",
  "chart.marker_no_value": "{name}: gap {gap} °C → no value",
  "chart.gap_help":
    "Gap = setpoint − outdoor temperature when heating, outdoor temperature − setpoint when cooling.",
  "chart.loading": "Loading the curve…",
  "chart.stale": "The curve shown is the last valid one.",

  // Situation actuelle
  "now.title": "Now",
  "now.flow":
    "Setpoint {setpoint} °C, outdoor {outdoor} °C → gap {gap} °C → {shift} → {unrounded} °C → rounded and sent: {sent} °C",
  "now.sent": "Sent to the air conditioner: {value} °C",
  "now.held": "Kept by the rounding hysteresis.",
  "now.outdoor_forced": "Outdoor temperature imposed in the plugin options.",
  "now.per_device":
    "Received by each air conditioner: {values}. They do not have the same step or range: the plugin chooses its value for the first one.",
  "status.ok": "Curve applied",
  "status.waiting": "Waiting for a first computation",
  "status.disabled": "Curve turned off for this thermostat",
  "status.not_heating_or_cooling": "The thermostat is neither heating nor cooling",
  "status.no_outdoor_temperature": "No outdoor temperature",
  "status.invalid_curve": "The curve cannot be computed: Versatile Thermostat sends its own setpoint",
  "status.device_change": "Change made on the air conditioner, copied as it is",
  "status.unknown": "Unknown state",

  // Aide des formules
  "help.title": "Formula help",
  "help.variable":
    "Variable: x = the gap in °C (setpoint − outdoor when heating, outdoor − setpoint when cooling). Formulas are always written in °C, even if Home Assistant uses °F.",
  "help.constants": "Constants: pi, e.",
  "help.operators":
    "Operations: + − * / and ^ (power), parentheses. Comparisons < <= > >= == != give 1 (true) or 0 (false). Decimals are written with a point: 0.5",
  "help.functions": "Functions",
  "help.examples": "Examples",
  "help.use": "Use",
  "fn.abs": "abs(x): absolute value",
  "fn.min": "min(a, b, …): the smallest value",
  "fn.max": "max(a, b, …): the largest value",
  "fn.clamp": "clamp(x, low, high): x kept between low and high",
  "fn.round": "round(x) or round(x, n): rounded (to n decimals)",
  "fn.floor": "floor(x): rounded down",
  "fn.ceil": "ceil(x): rounded up",
  "fn.sign": "sign(x): −1, 0 or 1",
  "fn.sqrt": "sqrt(x): square root",
  "fn.exp": "exp(x): e to the power x",
  "fn.ln": "ln(x): natural logarithm",
  "fn.log": "log(x) or log(x, base): logarithm, base 10 by default",
  "fn.tanh": "tanh(x): S curve between −1 and 1",
  "fn.sigmoid": "sigmoid(x): S curve between 0 and 1, 1 / (1 + e^−x)",
  "fn.si": "si(condition, a, b) or if(…): a when the condition is true, otherwise b",
  "example.line": "Straight line (default curve)",
  "example.clamp": "Straight line kept between 0.5 and 2.5 °C",
  "example.sigmoid": "S curve centred on a gap of 8 °C",
  "example.steps": "Flat up to a gap of 5 °C, then decreasing",
  "example.exp": "Exponential decrease",

  // Enregistrement
  "draft.save": "Save",
  "draft.saving": "Saving…",
  "draft.discard": "Discard",
  "draft.unsaved": "Unsaved changes.",
  "draft.saved": "Saved.",
  "draft.read_only": "Only an administrator of Home Assistant can change these settings.",
  "draft.required": "A value is required.",

  // Erreurs du serveur
  "error.not_loaded": "The VTherm Setpoint Curve plugin is not loaded.",
  "error.not_found": "This thermostat is not managed by the plugin.",
  "error.unauthorized": "Only an administrator can change these settings.",
  "error.connection": "Home Assistant did not answer. Try again.",
  "error.unknown": "The change was refused.",
  "error.unknown_field": "Unknown setting.",
  "error.wrong_type": "Wrong type of value.",
  "error.value_out_of_range": "The value must be between {min} and {max}.",
  "error.text_too_long": "At most {max} characters.",
  "error.not_for_central": "This setting only exists for a thermostat.",
  "error.curve_not_finite": "The curve needs numbers.",
  "error.curve_same_gap": "The two points have the same gap: the gaps must be different.",
  "error.curve_offset_range": "Each shift must be between 0 and the maximum shift ({max_offset} °C).",
  "error.curve_logistic_offset_range":
    "For the S curve, each shift must be above 0 and below the maximum shift ({max_offset} °C), never equal to either: the curve gets closer and closer without ever reaching them. Use a value slightly inside (for example 0.95 instead of 1 with a maximum of 1), or raise the maximum shift.",
  "error.curve_not_decreasing":
    "For the S curve, the point with the larger gap must have the smaller shift.",
  "error.curve_unknown_type": "Unknown type of curve.",
  "error.formula.empty": "The formula is empty.",
  "error.formula.too_long": "The formula is longer than 255 characters.",
  "error.formula.too_deep": "Too many nested parentheses (position {position}).",
  "error.formula.unexpected_char": "Character “{text}” not allowed (position {position}).",
  "error.formula.unexpected_token": "“{text}” is not expected at position {position}.",
  "error.formula.unexpected_end": "The formula stops too early (position {position}).",
  "error.formula.missing_parenthesis": "Parenthesis opened at position {position} is never closed.",
  "error.formula.decimal_comma": "Comma at position {position}: write decimals with a point (0.5).",
  "error.formula.unknown_name": "Unknown name “{text}” (position {position}). The variable is x.",
  "error.formula.unknown_function": "Unknown function “{text}” (position {position}).",
  "error.formula.not_a_function": "“{text}” is not a function (position {position}).",
  "error.formula.missing_arguments": "The function “{text}” needs parentheses (position {position}).",
  "error.formula.argument_count": "Wrong number of values for “{text}” (position {position}).",
  "error.formula.division_by_zero": "division by zero",
  "error.formula.math_domain": "impossible calculation (square root of a negative number, logarithm of 0…)",
  "error.formula.overflow": "number too large",
  "error.formula.not_finite": "the result is not a number",
  "error.formula.unknown": "Incorrect formula.",
  "warning.formula":
    "The formula cannot be computed for a gap of {gap} °C: {reason}. For such a gap the plugin leaves the setpoint of Versatile Thermostat unchanged.",

  // Résumé en lecture seule
  "summary.item": "{label}: {value}",
  "summary.point": "gap {gap} °C → shift {offset} °C",
  "summary.indoor": "gain {gain}, factor between {min} and {max}",
  "summary.off": "off",
  "action.retry": "Try again",

  // Correction intérieure : explication
  "indoor.gap_heat": "indoor gap (setpoint − room)",
  "indoor.gap_cool": "indoor gap (room − setpoint, cooling)",
  "indoor.example":
    "{name}: setpoint {setpoint} °C, room {indoor} °C → {gap_label} = {e} °C → factor 1 − {gain} × {e} = {raw}, kept between {min} and {max}: {factor} → shift {offset} × {factor} = {final} °C",
  "indoor.no_room": "{name}: room temperature unknown, factor 1.",
  "indoor.help":
    "The factor multiplies the shift of the curve. When the room is colder than the setpoint (heating), the factor goes down: the setpoint sent stays closer to the requested one, to warm the room faster. When the room is warmer, the factor goes up.",
  "indoor.chart_x": "Indoor gap (°C)",
  "indoor.chart_y": "Factor",
  "indoor.chart_label": "Factor of the indoor correction",
  "indoor.marker": "{name}: indoor gap {e} °C → factor {factor}",

  // Tableau des thermostats
  "table.title": "Thermostats that follow the central settings, with these settings",
  "table.thermostat": "Thermostat",
  "table.settings": "Settings",
  "table.central": "central",
  "table.own": "own",
  "table.gap": "Gap",
  "table.curve": "Curve",
  "table.factor": "Factor",
  "table.final": "Shift",
  "table.unrounded": "Before rounding",
  "table.sent": "Sent",
  "table.off": "off",
  "table.none": "—",

  // Page « Courbes de consigne »
  "page.title": "Setpoint curves",
  "page.intro":
    "The curves of all the thermostats managed by the plugin, with the current position of each one. The settings are changed in the general configuration (central settings) or in the menu of each thermostat.",
  "page.central": "Central settings",
  "page.own": "{name} (own settings)",
  "page.none": "No thermostat is managed by the plugin.",

  // Widget
  "widget.title": "Setpoint curve",
  "widget.sent": "Sent {value} °C",
  "widget.detail": "Gap {gap} °C · shift {offset} °C",
  "widget.central": "Central settings",
  "widget.own": "Own settings",
} as const;

const fr = {
  "contribution.title": "Courbe de consigne",
  "central.title": "Courbe de consigne – réglages centraux",
  "central.intro":
    "Décale la consigne envoyée au climatiseur selon l'écart entre la consigne et la température extérieure. Ces réglages s'appliquent à tous les thermostats qui suivent les réglages centraux.",
  "central.followers": {
    one: "{count} thermostat les suit : {names}.",
    other: "{count} thermostats les suivent : {names}.",
  },
  "central.no_followers": "Aucun thermostat ne les suit pour l'instant.",
  "thermostat.title": "Courbe de consigne",

  "field.enabled.label": "Appliquer la courbe à ce thermostat",
  "field.enabled.helper": "Éteint, Versatile Thermostat envoie sa consigne comme d'habitude.",
  "field.use_central.label": "Utiliser les réglages centraux",
  "field.use_central.helper":
    "La courbe, l'arrondi et la correction intérieure viennent alors de la configuration générale. Si tu l'éteins, le thermostat part d'une copie des réglages centraux.",
  "central.inherited":
    "Ce thermostat utilise les réglages centraux. Ils se modifient dans la configuration générale, rubrique « Courbe de consigne ».",

  "section.curve": "Courbe",
  "field.curve_type.label": "Type de courbe",
  "curve_type.line": "Droite qui passe par 2 points",
  "curve_type.logistic": "Courbe en S",
  "curve_type.formula": "Ma propre formule",
  "curve_type.line.helper":
    "La droite passe par les deux points et continue au-delà. Le décalage reste entre 0 et le décalage maximal.",
  "curve_type.logistic.helper":
    "Une courbe en S qui passe par les deux points : elle tend vers le décalage maximal pour les petits écarts et vers 0 pour les grands. Le point qui a le plus grand écart doit avoir le plus petit décalage.",
  "curve_type.formula.helper":
    "Écris le décalage en fonction de l'écart. Le résultat est gardé entre 0 et le décalage maximal.",
  "field.point_1": "Point 1",
  "field.point_2": "Point 2",
  "field.gap.label": "Écart",
  "field.offset.label": "Décalage",
  "field.max_offset.label": "Décalage maximal",
  "field.max_offset.helper": "Le décalage ne dépasse jamais cette valeur.",
  "field.formula.label": "Formule",
  "field.formula.helper": "La variable s'appelle x (l'écart, en °C). Exemple : 2 - 0.1 * x",
  "field.formula.stored": "Formule enregistrée, utilisée si tu choisis « Ma propre formule » :",

  "section.rounding": "Arrondi",
  "field.hysteresis.label": "Hystérésis d'arrondi",
  "field.hysteresis.helper":
    "Évite d'envoyer trop souvent des changements de consigne au climatiseur, qui le mettraient en route pour rien. La consigne est arrondie au pas du climatiseur ; l'ancienne valeur est gardée tant que la valeur calculée ne dépasse pas le milieu entre deux pas d'au moins cette quantité. 0 = pas d'hystérésis (arrondi simple).",

  "section.indoor": "Correction intérieure",
  "field.indoor_enabled.label": "Corriger avec la température de la pièce",
  "field.indoor_enabled.helper":
    "Diminue le décalage quand la pièce est sous la consigne (chauffage), l'augmente au-dessus. Facteur = 1 − gain × (consigne − pièce), gardé entre le minimum et le maximum.",
  "field.indoor_gain.label": "Gain",
  "field.factor_min.label": "Facteur minimal",
  "field.factor_max.label": "Facteur maximal",

  "chart.label": "Décalage de la consigne selon l'écart",
  "chart.axis.gap": "Écart (°C)",
  "chart.axis.offset": "Décalage (°C)",
  "chart.max": "max {value}",
  "chart.max_outside": "Décalage maximal : {value} °C (au-dessus du graphique)",
  "chart.handle": "Point {index} : écart {gap} °C, décalage {offset} °C. Les flèches du clavier le déplacent.",
  "chart.marker": "{name} : écart {gap} °C → {shift}",
  "chart.shift": "décalage {offset} °C",
  "chart.shift_factor": "décalage {offset} × {factor} = {final} °C",
  "chart.marker_sent": " → {unrounded} °C → arrondi et envoyé : {sent} °C",
  "chart.marker_sent_only": " → arrondi et envoyé : {sent} °C",
  "chart.marker_held": " (gardé par l'hystérésis d'arrondi)",
  "chart.marker_off": " (courbe éteinte pour ce thermostat)",
  "chart.legend.label": "Afficher ou masquer",
  "chart.legend.curve": "Courbe",
  "chart.legend.handles": "Points",
  "chart.legend.max": "Décalage maximal",
  "chart.dashed_help":
    "En pointillé : la courbe multipliée par le facteur intérieur du thermostat, avec la température actuelle de sa pièce — le décalage qu'il reçoit vraiment.",
  "chart.marker_no_value": "{name} : écart {gap} °C → pas de valeur",
  "chart.gap_help":
    "Écart = consigne − température extérieure en chauffage, température extérieure − consigne en clim.",
  "chart.loading": "Chargement de la courbe…",
  "chart.stale": "La courbe affichée est la dernière valide.",

  "now.title": "En ce moment",
  "now.flow":
    "Consigne {setpoint} °C, extérieur {outdoor} °C → écart {gap} °C → {shift} → {unrounded} °C → arrondi et envoyé : {sent} °C",
  "now.sent": "Envoyé au climatiseur : {value} °C",
  "now.held": "Gardé par l'hystérésis d'arrondi.",
  "now.outdoor_forced": "Température extérieure imposée dans les options du plugin.",
  "now.per_device":
    "Reçu par chaque climatiseur : {values}. Ils n'ont pas le même pas ou la même plage : le plugin choisit sa valeur pour le premier.",
  "status.ok": "Courbe appliquée",
  "status.waiting": "En attente d'un premier calcul",
  "status.disabled": "Courbe éteinte pour ce thermostat",
  "status.not_heating_or_cooling": "Le thermostat ne chauffe ni ne refroidit",
  "status.no_outdoor_temperature": "Pas de température extérieure",
  "status.invalid_curve": "La courbe ne se calcule pas : Versatile Thermostat envoie sa propre consigne",
  "status.device_change": "Changement fait sur le climatiseur, recopié tel quel",
  "status.unknown": "État inconnu",

  "help.title": "Aide sur les formules",
  "help.variable":
    "Variable : x = l'écart en °C (consigne − extérieur en chauffage, extérieur − consigne en clim). Les formules s'écrivent toujours en °C, même si Home Assistant est en °F.",
  "help.constants": "Constantes : pi, e.",
  "help.operators":
    "Opérations : + − * / et ^ (puissance), parenthèses. Les comparaisons < <= > >= == != valent 1 (vrai) ou 0 (faux). Les décimales s'écrivent avec un point : 0.5",
  "help.functions": "Fonctions",
  "help.examples": "Exemples",
  "help.use": "Utiliser",
  "fn.abs": "abs(x) : valeur absolue",
  "fn.min": "min(a, b, …) : la plus petite valeur",
  "fn.max": "max(a, b, …) : la plus grande valeur",
  "fn.clamp": "clamp(x, bas, haut) : x gardé entre bas et haut",
  "fn.round": "round(x) ou round(x, n) : arrondi (à n décimales)",
  "fn.floor": "floor(x) : arrondi vers le bas",
  "fn.ceil": "ceil(x) : arrondi vers le haut",
  "fn.sign": "sign(x) : −1, 0 ou 1",
  "fn.sqrt": "sqrt(x) : racine carrée",
  "fn.exp": "exp(x) : e puissance x",
  "fn.ln": "ln(x) : logarithme népérien",
  "fn.log": "log(x) ou log(x, base) : logarithme, en base 10 par défaut",
  "fn.tanh": "tanh(x) : courbe en S entre −1 et 1",
  "fn.sigmoid": "sigmoid(x) : courbe en S entre 0 et 1, 1 / (1 + e^−x)",
  "fn.si": "si(condition, a, b) ou if(…) : a si la condition est vraie, sinon b",
  "example.line": "Droite (courbe par défaut)",
  "example.clamp": "Droite gardée entre 0,5 et 2,5 °C",
  "example.sigmoid": "Courbe en S centrée sur un écart de 8 °C",
  "example.steps": "Plat jusqu'à un écart de 5 °C, puis décroissant",
  "example.exp": "Décroissance exponentielle",

  "draft.save": "Enregistrer",
  "draft.saving": "Enregistrement…",
  "draft.discard": "Annuler les modifications",
  "draft.unsaved": "Modifications non enregistrées.",
  "draft.saved": "Enregistré.",
  "draft.read_only": "Seul un administrateur de Home Assistant peut modifier ces réglages.",
  "draft.required": "Une valeur est nécessaire.",

  "error.not_loaded": "Le plugin VTherm Setpoint Curve n'est pas chargé.",
  "error.not_found": "Ce thermostat n'est pas géré par le plugin.",
  "error.unauthorized": "Seul un administrateur peut modifier ces réglages.",
  "error.connection": "Home Assistant n'a pas répondu. Réessaie.",
  "error.unknown": "La modification a été refusée.",
  "error.unknown_field": "Réglage inconnu.",
  "error.wrong_type": "Type de valeur incorrect.",
  "error.value_out_of_range": "La valeur doit être entre {min} et {max}.",
  "error.text_too_long": "Au plus {max} caractères.",
  "error.not_for_central": "Ce réglage n'existe que pour un thermostat.",
  "error.curve_not_finite": "La courbe a besoin de nombres.",
  "error.curve_same_gap": "Les deux points ont le même écart : les écarts doivent être différents.",
  "error.curve_offset_range": "Chaque décalage doit être compris entre 0 et le décalage maximal ({max_offset} °C).",
  "error.curve_logistic_offset_range":
    "Pour la courbe en S, chaque décalage doit être plus grand que 0 et plus petit que le décalage maximal ({max_offset} °C), sans être égal à l'un ou à l'autre : la courbe s'en approche sans jamais les atteindre. Prends une valeur un peu à l'intérieur (par exemple 0,95 au lieu de 1 avec un maximum de 1), ou augmente le décalage maximal.",
  "error.curve_not_decreasing":
    "Pour la courbe en S, le point qui a le plus grand écart doit avoir le plus petit décalage.",
  "error.curve_unknown_type": "Type de courbe inconnu.",
  "error.formula.empty": "La formule est vide.",
  "error.formula.too_long": "La formule dépasse 255 caractères.",
  "error.formula.too_deep": "Trop de parenthèses imbriquées (position {position}).",
  "error.formula.unexpected_char": "Caractère « {text} » non autorisé (position {position}).",
  "error.formula.unexpected_token": "« {text} » inattendu à la position {position}.",
  "error.formula.unexpected_end": "La formule s'arrête trop tôt (position {position}).",
  "error.formula.missing_parenthesis": "La parenthèse ouverte à la position {position} n'est jamais fermée.",
  "error.formula.decimal_comma": "Virgule à la position {position} : écris les décimales avec un point (0.5).",
  "error.formula.unknown_name": "Nom inconnu « {text} » (position {position}). La variable s'appelle x.",
  "error.formula.unknown_function": "Fonction inconnue « {text} » (position {position}).",
  "error.formula.not_a_function": "« {text} » n'est pas une fonction (position {position}).",
  "error.formula.missing_arguments": "La fonction « {text} » a besoin de parenthèses (position {position}).",
  "error.formula.argument_count": "Mauvais nombre de valeurs pour « {text} » (position {position}).",
  "error.formula.division_by_zero": "division par zéro",
  "error.formula.math_domain": "calcul impossible (racine d'un nombre négatif, logarithme de 0…)",
  "error.formula.overflow": "nombre trop grand",
  "error.formula.not_finite": "le résultat n'est pas un nombre",
  "error.formula.unknown": "Formule incorrecte.",
  "warning.formula":
    "La formule ne se calcule pas pour un écart de {gap} °C : {reason}. Pour un tel écart, le plugin laisse la consigne de Versatile Thermostat telle quelle.",

  "summary.item": "{label} : {value}",
  "summary.point": "écart {gap} °C → décalage {offset} °C",
  "summary.indoor": "gain {gain}, facteur entre {min} et {max}",
  "summary.off": "éteinte",
  "action.retry": "Réessayer",

  "indoor.gap_heat": "écart intérieur (consigne − pièce)",
  "indoor.gap_cool": "écart intérieur (pièce − consigne, clim)",
  "indoor.example":
    "{name} : consigne {setpoint} °C, pièce {indoor} °C → {gap_label} = {e} °C → facteur 1 − {gain} × {e} = {raw}, gardé entre {min} et {max} : {factor} → décalage {offset} × {factor} = {final} °C",
  "indoor.no_room": "{name} : température de la pièce inconnue, facteur 1.",
  "indoor.help":
    "Le facteur multiplie le décalage de la courbe. Quand la pièce est plus froide que la consigne (chauffage), le facteur baisse : la consigne envoyée reste plus proche de celle demandée, pour chauffer la pièce plus vite. Quand la pièce est plus chaude, le facteur monte.",
  "indoor.chart_x": "Écart intérieur (°C)",
  "indoor.chart_y": "Facteur",
  "indoor.chart_label": "Facteur de la correction intérieure",
  "indoor.marker": "{name} : écart intérieur {e} °C → facteur {factor}",

  "table.title": "Thermostats qui suivent les réglages centraux, avec ces réglages",
  "table.thermostat": "Thermostat",
  "table.settings": "Réglages",
  "table.central": "centraux",
  "table.own": "propres",
  "table.gap": "Écart",
  "table.curve": "Courbe",
  "table.factor": "Facteur",
  "table.final": "Décalage",
  "table.unrounded": "Avant arrondi",
  "table.sent": "Envoyé",
  "table.off": "éteinte",
  "table.none": "—",

  "page.title": "Courbes de consigne",
  "page.intro":
    "Les courbes de tous les thermostats gérés par le plugin, avec la position actuelle de chacun. Les réglages se modifient dans la configuration générale (réglages centraux) ou dans le menu de chaque thermostat.",
  "page.central": "Réglages centraux",
  "page.own": "{name} (réglages propres)",
  "page.none": "Aucun thermostat n'est géré par le plugin.",

  "widget.title": "Courbe de consigne",
  "widget.sent": "Envoyé {value} °C",
  "widget.detail": "Écart {gap} °C · décalage {offset} °C",
  "widget.central": "Réglages centraux",
  "widget.own": "Réglages propres",
} as const satisfies CompleteCatalog<typeof en>;

export const translations = defineTranslations(en, { fr });

/**
 * L'unité des températures de Home Assistant (°C ou °F). Les textes sont
 * écrits avec « °C » ; avec Home Assistant en °F, ils sont affichés en °F,
 * comme les valeurs que donne le plugin (voir units.py côté Python).
 * Exception : les formules sont toujours écrites en °C.
 */
let temperatureUnit = "°C";

/** Les textes qui parlent des formules (aide et exemples) : toujours en °C. */
const ALWAYS_CELSIUS: ReadonlySet<string> = new Set([
  "help.variable",
  "field.formula.helper",
  "curve_type.formula.helper",
  "example.clamp",
  "example.sigmoid",
  "example.steps",
]);

/** Retient l'unité de Home Assistant (appelé par chaque écran avant de se dessiner). */
export function useTemperatureUnit(hass: { readonly config?: { readonly unit_system?: { readonly temperature?: string } } } | undefined): void {
  const unit = hass?.config?.unit_system?.temperature;
  temperatureUnit = unit === "°F" ? "°F" : "°C";
}

/** L'unité des températures de Home Assistant, pour les textes construits hors de t(). */
export function temperatureSymbol(): string {
  return temperatureUnit;
}

/** Traduit une clé dans la langue choisie par le tableau de bord (et l'unité de Home Assistant). */
export function t(key: MessageKey, params?: TranslationParams): string {
  const text = translations.t(key, params);
  return temperatureUnit === "°C" || ALWAYS_CELSIUS.has(key) ? text : text.replaceAll("°C", temperatureUnit);
}

/** Les clés des textes. */
export type MessageKey = keyof typeof en;

/** La clé si elle existe dans les textes, sinon undefined. */
export function messageKey(candidate: string): MessageKey | undefined {
  return candidate in en ? (candidate as MessageKey) : undefined;
}

/** Une clé construite à partir d'un code (erreur, statut...) : elle existe, ou on prend la clé de secours. */
export function keyOr(candidate: string, fallback: MessageKey): MessageKey {
  return candidate in en ? (candidate as MessageKey) : fallback;
}

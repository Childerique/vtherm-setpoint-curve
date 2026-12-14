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
  "panel.outdoor": "Outdoor curve",
  "layout.expand": "Enlarge",
  "layout.shrink": "Shrink",
  "layout.show_settings": "Show settings",
  "layout.hide_settings": "Hide settings",
  "layout.settings": "Settings",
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
    "Avoids sending setpoint changes to the air conditioner too often, which would start it up for nothing. The setpoint is rounded to the step of the air conditioner; the previous value is kept until the computed value goes this far beyond the middle between two steps. 0 = no hysteresis (plain rounding). Only used to shift the setpoint: in temperature mode (advanced settings of each thermostat), the setpoint is not changed and no hysteresis is needed.",

  // Correction intérieure
  "section.indoor": "Indoor correction",
  "field.indoor_enabled.label": "Correct with the room temperature",
  "field.indoor_enabled.helper":
    "Multiplies the shift by a factor that depends on the gap between the setpoint and the room. Room below the setpoint (heating): smaller shift, to warm the room faster.",
  "field.indoor_curve_type.label": "Factor curve",
  "indoor_type.line": "Straight line",
  "indoor_type.logistic": "S curve",
  "indoor_type.formula": "My own formula",
  "indoor_type.line.helper": "Factor = 1 − gain × indoor gap, kept between the minimum and the maximum factor.",
  "indoor_type.logistic.helper":
    "The same line, smoothed into an S curve: same slope in the middle, no corner at the limits. With an indoor gap of 0, the factor is a little below 1.",
  "indoor_type.formula.helper":
    "Write the factor as a function of the indoor gap x (°C). The result is kept between the minimum and the maximum factor.",
  "field.indoor_gain.label": "Gain",
  "field.indoor_gain.helper": "How much the factor drops per °C of indoor gap.",
  "field.factor_min.label": "Minimum factor",
  "field.factor_max.label": "Maximum factor",
  "field.indoor_formula.label": "Factor formula",
  "field.indoor_formula.helper": "The variable is x (the indoor gap, in °C). Example: 1 - 0.5 * x",
  "field.indoor_formula.stored": "Saved factor formula, used if you choose “My own formula”:",

  // Graphique
  "chart.label": "Shift of the setpoint as a function of the gap",
  "chart.axis.gap": "Gap (°C)",
  "chart.axis.offset": "Shift (°C)",
  "chart.max": "max {value}",
  "chart.max_outside": "Maximum shift: {value} °C (outside the chart)",
  "chart.handle": "Point {index}: gap {gap} °C, shift {offset} °C. Arrow keys move it.",
  "chart.marker": "{name}: gap {gap} °C → {shift}",
  "chart.marker_short": "{name}: gap {gap} °C → shift {offset} °C",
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
    "Dotted: the curve of each thermostat, multiplied by its current indoor factor — the shift it really gets with the current room temperature. They are drawn under the curve: hide it to see them.",
  "chart.same_curves": "Same line, one hidden under the other: {groups}.",
  "chart.same_curves_and": " and ",
  "chart.same_curves_sep": "; ",
  "chart.help": "How to read the chart",
  "chart.inverted_help":
    "The shift is subtracted from the setpoint when heating, hence the negative values; when cooling, it is added.",
  "chart.marker_no_value": "{name}: gap {gap} °C → no value",
  "chart.gap_help":
    "Gap = setpoint − outdoor temperature when heating, outdoor temperature − setpoint when cooling.",
  "chart.loading": "Loading the curve…",
  "chart.stale": "The curve shown is the last valid one.",

  // Situation actuelle
  "now.title": "Now",
  "now.sent": "Sent to the air conditioner: {value} °C",
  "now.held": "Kept by the rounding hysteresis.",
  "now.outdoor_forced": "Outdoor temperature imposed in the plugin options.",
  "now.per_device":
    "Received by each air conditioner: {values}. They do not have the same step or range: the plugin chooses its value for the first one.",
  "now.corrected": "Room temperature sent: {value} °C (real: {room} °C).",
  "now.real": "Room temperature sent: {value} °C (the real one).",
  "status.ok": "Curve applied",
  "status.waiting": "Waiting for a first computation",
  "status.disabled": "Curve turned off for this thermostat",
  "status.not_heating_or_cooling": "The thermostat is neither heating nor cooling",
  "status.no_outdoor_temperature": "No outdoor temperature",
  "status.invalid_curve": "The curve cannot be computed: Versatile Thermostat sends its own setpoint",
  "status.device_change": "Change made on the air conditioner, copied as it is",
  "status.temperature_mode": "Setpoint unchanged: the shift is applied to the room temperature sent",
  "status.unknown": "Unknown state",

  // Aide des formules
  "help.title": "Formula help",
  "help.variable": "Variable: x = the gap in °C (setpoint − outdoor when heating, outdoor − setpoint when cooling).",
  "help.indoor_variable":
    "Variable: x = the indoor gap in °C (setpoint − room when heating, room − setpoint when cooling). The result is the factor, kept between the minimum and the maximum factor.",
  "help.fahrenheit": "Formulas are always written in °C, even if Home Assistant uses °F: the plugin converts.",
  "formula.fahrenheit_warning":
    "Home Assistant uses °F, but the formula is written in °C: x is the gap in °C, and the result is a shift in °C.",
  "formula.fahrenheit_warning_indoor":
    "Home Assistant uses °F, but the formula is written in °C: x is the indoor gap in °C.",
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
  "example.indoor_line": "Straight line (default)",
  "example.indoor_sigmoid": "S curve centred on an indoor gap of 1 °C",
  "example.indoor_steps": "Factor 1 up to an indoor gap of 0.5 °C, then 0.5",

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
  "error.invalid_entity": "“{entity}” is not a {domains} entity.",
  "error.too_many_entities": "At most {max} entities.",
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
  "warning.indoor_formula":
    "The factor formula cannot be computed for an indoor gap of {gap} °C: {reason}. For such a gap the plugin leaves the setpoint of Versatile Thermostat unchanged.",
  "warning.formula_invalid": "Incorrect formula: {reason}",

  // Résumé en lecture seule
  "summary.item": "{label}: {value}",
  "summary.point": "gap {gap} °C → shift {offset} °C",
  "summary.indoor": "{type}, gain {gain}, factor between {min} and {max}",
  "summary.indoor_formula": "formula {formula}, factor between {min} and {max}",
  "summary.off": "off",
  "action.retry": "Try again",

  // Correction intérieure : explication
  "indoor.help":
    "The factor multiplies the shift of the curve. When the room is colder than the setpoint (heating), the factor goes down: the setpoint sent stays closer to the requested one, to warm the room faster. With a maximum factor above 1, it goes up when the room is warmer.",
  "indoor.chart_x": "Indoor gap (°C)",
  "indoor.chart_y": "Factor",
  "indoor.chart_label": "Factor of the indoor correction",
  "indoor.marker": "{name}: indoor gap {e} °C → factor {factor}",
  "indoor.gap_help": "Indoor gap = setpoint − room when heating, room − setpoint when cooling.",

  // Tableau des thermostats
  "table.title": "Summary: each thermostat with the settings shown",
  "table.title_thermostat": "Summary with the settings shown",
  "table.thermostat": "Thermostat",
  "table.group.temperatures": "Temperatures (°C)",
  "table.group.calculation": "Calculation",
  "table.group.result": "Sent to the air conditioner (°C)",
  "table.setpoint": "Requested",
  "table.room": "Room",
  "table.outdoor": "Outdoor",
  "table.gap": "Gap",
  "table.curve": "Curve",
  "table.factor": "Factor",
  "table.indoor_gap": "Indoor gap",
  "table.final": "Shift",
  "table.unrounded": "Before rounding",
  "table.sent": "Setpoint",
  "table.sent_room": "Room",
  "table.off": "off",
  "table.none": "—",
  "table.sign_note": "Shifts: − subtracted from the setpoint (heating), + added (cooling). Gaps and shifts in °C.",
  "table.held_note": "* kept by the rounding hysteresis",
  "table.temperature_note":
    "Temperature mode: the setpoint is not changed; the shift is added to the room temperature sent (heating) or subtracted from it (cooling).",

  // Page « Courbes de consigne »

  // Widget
  "widget.title": "Setpoint curve",
  "widget.sent": "Sent {value} °C",
  "widget.detail": "Gap {gap} °C · shift {offset} °C",
  "widget.central": "Central settings",
  "widget.own": "Own settings",
  "widget.corrected": "Room sent {value} °C",

  // Paramètres avancés (0.9) : décaler la consigne ou injecter une température
  "advanced.title": "Advanced settings",
  "advanced.show": "Show the advanced settings",
  "advanced.hide": "Hide the advanced settings",
  "advanced.help.principle":
    "By default, the plugin shifts the setpoint sent to the air conditioner. With “Inject a corrected room temperature”, the setpoint is left alone: the air conditioner receives instead a corrected room temperature (room + shift when heating, room − shift when cooling), which it uses in place of its own measurement. The effect is the same as with the shifted setpoint.",
  "advanced.help.how":
    "Two ways to pass it to the air conditioner, which can be combined: the device subscribes to the sensor {entity} (ESPHome: a sensor with platform: homeassistant); or the plugin writes the value into the number or input_number entities chosen below, each time it changes.",
  "advanced.help.real":
    "In setpoint mode, or when the correction does not apply (curve turned off, thermostat off…), the real room temperature is sent: you can switch modes without rewiring anything.",
  "advanced.help.keepalive":
    "The resend is for air conditioners that go back to their own sensor when they receive nothing for a while. It does not reach a device subscribed to the sensor: Home Assistant only passes on changes; set the resend up in the device itself (ESPHome: an interval block).",
  "advanced.help.vt_sync":
    "If “Synchronize device temperature” is turned on in Versatile Thermostat for this thermostat, turn it off: it would write into the same kind of entity.",
  "advanced.sensor_name": "“Curve corrected temperature”",
  "field.send_mode.label": "Action on the air conditioner",
  "send_mode.setpoint": "Shift the setpoint",
  "send_mode.temperature": "Inject a corrected room temperature",
  "send_mode.setpoint.helper": "The setpoint sent to the air conditioner is shifted (default).",
  "send_mode.temperature.helper":
    "The setpoint is not changed, so no hysteresis is needed: the temperature is simply rounded to 0.1, and the rounding hysteresis setting is not used.",
  "field.temperature_targets.label": "Entities to update",
  "field.temperature_targets.helper": "number or input_number entities that pass the room temperature to the air conditioner.",
  "field.temperature_keepalive.label": "Resend every",
  "field.temperature_keepalive.helper": "Writes the value again into these entities every N minutes, even unchanged. 0: off.",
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

  "panel.outdoor": "Courbe extérieure",
  "layout.expand": "Agrandir",
  "layout.shrink": "Réduire",
  "layout.show_settings": "Afficher les réglages",
  "layout.hide_settings": "Masquer les réglages",
  "layout.settings": "Réglages",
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
    "Évite d'envoyer trop souvent des changements de consigne au climatiseur, qui le mettraient en route pour rien. La consigne est arrondie au pas du climatiseur ; l'ancienne valeur est gardée tant que la valeur calculée ne dépasse pas le milieu entre deux pas d'au moins cette quantité. 0 = pas d'hystérésis (arrondi simple). Ne sert qu'à décaler la consigne : en mode température (paramètres avancés de chaque thermostat), la consigne n'est pas modifiée et l'hystérésis n'a pas lieu d'être.",

  "section.indoor": "Correction intérieure",
  "field.indoor_enabled.label": "Corriger avec la température de la pièce",
  "field.indoor_enabled.helper":
    "Multiplie le décalage par un facteur qui dépend de l'écart entre la consigne et la pièce. Pièce sous la consigne (chauffage) : décalage plus petit, pour la chauffer plus vite.",
  "field.indoor_curve_type.label": "Courbe du facteur",
  "indoor_type.line": "Droite",
  "indoor_type.logistic": "Courbe en S",
  "indoor_type.formula": "Ma propre formule",
  "indoor_type.line.helper": "Facteur = 1 − gain × écart intérieur, gardé entre le facteur minimal et le maximal.",
  "indoor_type.logistic.helper":
    "La même droite, adoucie en courbe en S : même pente au milieu, sans angle aux bornes. Pour un écart intérieur de 0, le facteur est un peu sous 1.",
  "indoor_type.formula.helper":
    "Écris le facteur selon l'écart intérieur x (en °C). Le résultat est gardé entre le facteur minimal et le maximal.",
  "field.indoor_gain.label": "Gain",
  "field.indoor_gain.helper": "De combien le facteur baisse par °C d'écart intérieur.",
  "field.factor_min.label": "Facteur minimal",
  "field.factor_max.label": "Facteur maximal",
  "field.indoor_formula.label": "Formule du facteur",
  "field.indoor_formula.helper": "La variable est x (l'écart intérieur, en °C). Exemple : 1 - 0.5 * x",
  "field.indoor_formula.stored": "Formule du facteur enregistrée, utilisée si tu choisis « Ma propre formule » :",

  "chart.label": "Décalage de la consigne selon l'écart",
  "chart.axis.gap": "Écart (°C)",
  "chart.axis.offset": "Décalage (°C)",
  "chart.max": "max {value}",
  "chart.max_outside": "Décalage maximal : {value} °C (en dehors du graphique)",
  "chart.handle": "Point {index} : écart {gap} °C, décalage {offset} °C. Les flèches du clavier le déplacent.",
  "chart.marker": "{name} : écart {gap} °C → {shift}",
  "chart.marker_short": "{name} : écart {gap} °C → décalage {offset} °C",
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
    "En pointillé : la courbe de chaque thermostat, multipliée par son facteur intérieur du moment — le décalage qu'il reçoit vraiment avec la température actuelle de sa pièce. Elles sont dessinées sous la courbe : masque-la pour les voir.",
  "chart.same_curves": "Même tracé, l'une cachée sous l'autre : {groups}.",
  "chart.same_curves_and": " et ",
  "chart.same_curves_sep": " ; ",
  "chart.help": "Lire le graphique",
  "chart.inverted_help":
    "Le décalage est retiré de la consigne en chauffage, d'où les valeurs négatives ; en climatisation, il est ajouté.",
  "chart.marker_no_value": "{name} : écart {gap} °C → pas de valeur",
  "chart.gap_help":
    "Écart = consigne − température extérieure en chauffage, température extérieure − consigne en clim.",
  "chart.loading": "Chargement de la courbe…",
  "chart.stale": "La courbe affichée est la dernière valide.",

  "now.title": "En ce moment",
  "now.sent": "Envoyé au climatiseur : {value} °C",
  "now.held": "Gardé par l'hystérésis d'arrondi.",
  "now.outdoor_forced": "Température extérieure imposée dans les options du plugin.",
  "now.per_device":
    "Reçu par chaque climatiseur : {values}. Ils n'ont pas le même pas ou la même plage : le plugin choisit sa valeur pour le premier.",
  "now.corrected": "Température de pièce envoyée : {value} °C (réelle : {room} °C).",
  "now.real": "Température de pièce envoyée : {value} °C (la réelle).",
  "status.ok": "Courbe appliquée",
  "status.waiting": "En attente d'un premier calcul",
  "status.disabled": "Courbe éteinte pour ce thermostat",
  "status.not_heating_or_cooling": "Le thermostat ne chauffe ni ne refroidit",
  "status.no_outdoor_temperature": "Pas de température extérieure",
  "status.invalid_curve": "La courbe ne se calcule pas : Versatile Thermostat envoie sa propre consigne",
  "status.device_change": "Changement fait sur le climatiseur, recopié tel quel",
  "status.temperature_mode": "Consigne non modifiée : le décalage est appliqué à la température de pièce envoyée",
  "status.unknown": "État inconnu",

  "help.title": "Aide sur les formules",
  "help.variable": "Variable : x = l'écart en °C (consigne − extérieur en chauffage, extérieur − consigne en clim).",
  "help.indoor_variable":
    "Variable : x = l'écart intérieur en °C (consigne − pièce en chauffage, pièce − consigne en clim). Le résultat est le facteur, gardé entre le facteur minimal et le maximal.",
  "help.fahrenheit": "Les formules s'écrivent toujours en °C, même si Home Assistant est en °F : le plugin convertit.",
  "formula.fahrenheit_warning":
    "Home Assistant est en °F, mais la formule s'écrit en °C : x est l'écart en °C, et le résultat est un décalage en °C.",
  "formula.fahrenheit_warning_indoor":
    "Home Assistant est en °F, mais la formule s'écrit en °C : x est l'écart intérieur en °C.",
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
  "example.indoor_line": "Droite (par défaut)",
  "example.indoor_sigmoid": "Courbe en S centrée sur un écart intérieur de 1 °C",
  "example.indoor_steps": "Facteur 1 jusqu'à un écart intérieur de 0,5 °C, puis 0,5",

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
  "error.invalid_entity": "« {entity} » n'est pas une entité {domains}.",
  "error.too_many_entities": "Au plus {max} entités.",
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
  "warning.indoor_formula":
    "La formule du facteur ne se calcule pas pour un écart intérieur de {gap} °C : {reason}. Pour un tel écart, le plugin laisse la consigne de Versatile Thermostat telle quelle.",
  "warning.formula_invalid": "Formule incorrecte : {reason}",

  "summary.item": "{label} : {value}",
  "summary.point": "écart {gap} °C → décalage {offset} °C",
  "summary.indoor": "{type}, gain {gain}, facteur entre {min} et {max}",
  "summary.indoor_formula": "formule {formula}, facteur entre {min} et {max}",
  "summary.off": "éteinte",
  "action.retry": "Réessayer",

  "indoor.help":
    "Le facteur multiplie le décalage de la courbe. Quand la pièce est plus froide que la consigne (chauffage), le facteur baisse : la consigne envoyée reste plus proche de celle demandée, pour chauffer la pièce plus vite. Avec un facteur maximal au-dessus de 1, il monte quand la pièce est plus chaude.",
  "indoor.chart_x": "Écart intérieur (°C)",
  "indoor.chart_y": "Facteur",
  "indoor.chart_label": "Facteur de la correction intérieure",
  "indoor.marker": "{name} : écart intérieur {e} °C → facteur {factor}",
  "indoor.gap_help": "Écart intérieur = consigne − pièce en chauffage, pièce − consigne en clim.",

  "table.title": "Résumé : chaque thermostat avec les réglages affichés",
  "table.title_thermostat": "Résumé avec les réglages affichés",
  "table.thermostat": "Thermostat",
  "table.group.temperatures": "Températures (°C)",
  "table.group.calculation": "Calcul",
  "table.group.result": "Envoyé au climatiseur (°C)",
  "table.setpoint": "Demandée",
  "table.room": "Pièce",
  "table.outdoor": "Extérieur",
  "table.gap": "Écart",
  "table.curve": "Courbe",
  "table.factor": "Facteur",
  "table.indoor_gap": "Écart int.",
  "table.final": "Décalage",
  "table.unrounded": "Avant arrondi",
  "table.sent": "Consigne",
  "table.sent_room": "Pièce",
  "table.off": "éteinte",
  "table.none": "—",
  "table.sign_note": "Décalages : − retiré de la consigne (chauffage), + ajouté (clim). Écarts et décalages en °C.",
  "table.held_note": "* gardée par l'hystérésis d'arrondi",
  "table.temperature_note":
    "Mode température : la consigne n'est pas modifiée ; le décalage s'ajoute à la température de pièce envoyée (chauffage) ou s'en retire (clim).",


  "widget.title": "Courbe de consigne",
  "widget.sent": "Envoyé {value} °C",
  "widget.detail": "Écart {gap} °C · décalage {offset} °C",
  "widget.central": "Réglages centraux",
  "widget.own": "Réglages propres",
  "widget.corrected": "Pièce envoyée {value} °C",

  "advanced.title": "Paramètres avancés",
  "advanced.show": "Afficher les paramètres avancés",
  "advanced.hide": "Masquer les paramètres avancés",
  "advanced.help.principle":
    "Par défaut, le plugin décale la consigne envoyée au climatiseur. Avec « Injecter une température de pièce corrigée », la consigne n'est plus modifiée : le climatiseur reçoit à la place une température de pièce corrigée (pièce + décalage en chauffage, pièce − décalage en clim), qu'il utilise au lieu de sa propre mesure. L'effet est le même qu'avec la consigne décalée.",
  "advanced.help.how":
    "Deux façons de la transmettre au climatiseur, à combiner si besoin : l'appareil s'abonne au capteur {entity} (ESPHome : un sensor avec platform: homeassistant) ; ou le plugin écrit la valeur dans les entités number ou input_number choisies ci-dessous, à chaque changement.",
  "advanced.help.real":
    "En mode consigne, ou quand la correction ne s'applique pas (courbe éteinte, thermostat arrêté…), c'est la température réelle de la pièce qui est envoyée : on peut changer de mode sans rien rebrancher.",
  "advanced.help.keepalive":
    "Le renvoi régulier sert aux climatiseurs qui reviennent à leur propre capteur s'ils ne reçoivent plus rien pendant un moment. Il n'atteint pas un appareil abonné au capteur : Home Assistant ne lui transmet que les changements ; prévois alors le renvoi dans l'appareil lui-même (ESPHome : un bloc interval).",
  "advanced.help.vt_sync":
    "Si la « Synchronisation de la température de l'appareil » de Versatile Thermostat est activée pour ce thermostat, désactive-la : elle écrirait elle aussi dans ce genre d'entité.",
  "advanced.sensor_name": "« Courbe température corrigée »",
  "field.send_mode.label": "Action sur le climatiseur",
  "send_mode.setpoint": "Décaler la consigne",
  "send_mode.temperature": "Injecter une température de pièce corrigée",
  "send_mode.setpoint.helper": "La consigne envoyée au climatiseur est décalée (par défaut).",
  "send_mode.temperature.helper":
    "La consigne n'est pas modifiée, donc plus besoin d'hystérésis : la température est simplement arrondie à 0,1, et le réglage de l'hystérésis d'arrondi ne sert pas.",
  "field.temperature_targets.label": "Entités à mettre à jour",
  "field.temperature_targets.helper": "Entités number ou input_number qui transmettent la température de la pièce au climatiseur.",
  "field.temperature_keepalive.label": "Renvoi régulier",
  "field.temperature_keepalive.helper": "Réécrit la valeur dans ces entités toutes les N minutes, même inchangée. 0 : désactivé.",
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
  "help.indoor_variable",
  "help.fahrenheit",
  "formula.fahrenheit_warning",
  "formula.fahrenheit_warning_indoor",
  "field.indoor_formula.helper",
  "indoor_type.formula.helper",
  "example.indoor_sigmoid",
  "example.indoor_steps",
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

"""Le calcul complet de la consigne envoyée au climatiseur.

Ce fichier ne dépend pas de Home Assistant : il reçoit des nombres et rend des
nombres. On peut donc le lire (et le tester) sans rien connaître de HA ou de VT.

Les étapes, dans l'ordre :

1. Écart : consigne − extérieur (chauffage) ou extérieur − consigne (clim).
2. Décalage de la courbe : la courbe choisie (droite, logistique ou formule)
   appliquée à l'écart (curve.py).
3. Correction intérieure (si activée) : le décalage est multiplié par un
   facteur qui dépend de l'écart entre la pièce et la consigne (droite, courbe
   en S ou formule, voir curve.py).
4. Valeur brute : la valeur demandée par VT, moins le décalage en chauffage,
   plus le décalage en clim.
5. Bornes : on ne descend jamais sous la consigne minimale du VTherm (chauffage)
   et on ne monte jamais au-dessus de sa consigne maximale (clim).
6. Arrondi, avec hystérésis. Après le plugin, VT transforme encore la valeur
   avant de l'envoyer (voir vt_send_transform) : arrondi à son pas de
   régulation, puis au pas du climatiseur, puis plage du climatiseur. Le plugin
   refait exactement les mêmes opérations pour connaître toutes les valeurs que
   le climatiseur peut réellement recevoir, et choisit la plus proche de la
   valeur brute. L'hystérésis garde la valeur précédente tant que la valeur
   brute ne s'en est pas assez éloignée (voir pick_with_hysteresis) : on
   n'envoie pas au climatiseur un changement de consigne à chaque petite
   variation de la température extérieure, ce qui le mettrait en route pour
   rien. Une hystérésis de 0 la désactive (arrondi simple). Ainsi la
   valeur affichée par le plugin est toujours celle que reçoit le climatiseur.

Depuis la 0.9, un thermostat peut aussi être en mode « température » : la
consigne n'est plus modifiée, et les étapes 1 à 3 donnent à la place une
température de pièce corrigée (voir corrected_temperature et injection.py).
"""

from __future__ import annotations

import math
from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Any

from .const import (
    CORRECTED_TEMPERATURE_DECIMALS,
    DEFAULT_CURVE_TYPE,
    DEFAULT_ENABLED,
    DEFAULT_FACTOR_MAX,
    DEFAULT_FACTOR_MIN,
    DEFAULT_FORMULA,
    DEFAULT_GAP_1,
    DEFAULT_GAP_2,
    DEFAULT_HYSTERESIS,
    DEFAULT_INDOOR_CURVE_TYPE,
    DEFAULT_INDOOR_ENABLED,
    DEFAULT_INDOOR_FORMULA,
    DEFAULT_INDOOR_GAIN,
    DEFAULT_MAX_OFFSET,
    DEFAULT_OFFSET_1,
    DEFAULT_OFFSET_2,
    DEFAULT_SEND_MODE,
    DEFAULT_TEMPERATURE_KEEPALIVE,
    DEFAULT_USE_CENTRAL,
    THERMOSTAT_ONLY_FIELDS,
)
from .curve import (
    CURVE_FORMULA,
    CURVE_LINE,
    CURVE_LOGISTIC,
    CURVE_UNKNOWN_TYPE,
    CurveError,
    FormulaCurve,
    IndoorFormulaCurve,
    IndoorLineCurve,
    IndoorLogisticCurve,
    LineCurve,
    LogisticCurve,
)

#: Les deux modes dans lesquels le plugin agit.
HEAT = "heat"
COOL = "cool"

#: Tolérance pour les comparaisons de nombres à virgule : en informatique,
#: 0,1 + 0,2 ne vaut pas exactement 0,3. Sans cette marge, une valeur qui tombe
#: pile sur une limite pourrait être arrondie du mauvais côté.
_EPSILON = 1e-9


#: Une courbe construite : une fonction écart → décalage (voir curve.py).
Curve = Callable[[float], float]


@dataclass(frozen=True)
class Settings:
    """Les réglages de la courbe (une entité Home Assistant par réglage).

    Le même objet sert pour les réglages centraux et pour ceux d'un thermostat.
    « enabled », « use_central » et les trois réglages du mode d'action
    (« send_mode », « temperature_targets », « temperature_keepalive ») n'ont
    de sens que pour un thermostat : ils restent toujours propres au
    thermostat, même quand il suit les réglages centraux (voir with_central et
    const.THERMOSTAT_ONLY_FIELDS).

    « frozen » : l'objet ne se modifie pas, on en crée un nouveau à chaque
    changement (avec dataclasses.replace). Cela évite qu'un calcul en cours voie
    des réglages à moitié modifiés.
    """

    enabled: bool = DEFAULT_ENABLED  # interrupteur « Courbe de consigne » (thermostat)
    use_central: bool = DEFAULT_USE_CENTRAL  # interrupteur « Réglages centraux » (thermostat)
    curve_type: str = DEFAULT_CURVE_TYPE  # "line", "logistic" ou "formula" (voir curve.py)
    gap_1: float = DEFAULT_GAP_1  # point 1 : écart (°C)
    offset_1: float = DEFAULT_OFFSET_1  # point 1 : décalage (°C)
    gap_2: float = DEFAULT_GAP_2  # point 2 : écart (°C)
    offset_2: float = DEFAULT_OFFSET_2  # point 2 : décalage (°C)
    max_offset: float = DEFAULT_MAX_OFFSET  # décalage maximal (°C) : borne haute de toute courbe
    formula: str = DEFAULT_FORMULA  # la formule (type "formula"), voir formula.py
    hysteresis: float = DEFAULT_HYSTERESIS  # hystérésis d'arrondi (°C)
    indoor_enabled: bool = DEFAULT_INDOOR_ENABLED  # interrupteur « Correction intérieure »
    indoor_curve_type: str = DEFAULT_INDOOR_CURVE_TYPE  # courbe du facteur : "line", "logistic" ou "formula"
    indoor_gain: float = DEFAULT_INDOOR_GAIN  # gain de la correction (par °C)
    factor_min: float = DEFAULT_FACTOR_MIN  # facteur minimal de la correction
    factor_max: float = DEFAULT_FACTOR_MAX  # facteur maximal de la correction
    indoor_formula: str = DEFAULT_INDOOR_FORMULA  # formule du facteur (type "formula")
    # Depuis la 0.9 (propres au thermostat, voir const.py) :
    send_mode: str = DEFAULT_SEND_MODE  # "setpoint" (décaler la consigne) ou "temperature" (injecter)
    # Les entités (number, input_number) qui reçoivent la température corrigée.
    # Un tuple plutôt qu'une liste : l'objet ne se modifie pas (« frozen »).
    temperature_targets: tuple[str, ...] = ()
    temperature_keepalive: float = DEFAULT_TEMPERATURE_KEEPALIVE  # renvoi régulier (minutes, 0 = désactivé)

    def own_values(self) -> dict[str, Any]:
        """Les réglages propres au thermostat (jamais repris des réglages centraux)."""
        return {name: getattr(self, name) for name in THERMOSTAT_ONLY_FIELDS}

    def with_central(self, central: Settings) -> Settings:
        """Les réglages centraux, avec les réglages propres à ce thermostat."""
        return replace(central, **{**self.own_values(), "use_central": True})

    def curve(self) -> Curve:
        """Construit la courbe choisie. Lève CurveError si les réglages sont incohérents."""
        if self.curve_type == CURVE_LINE:
            return LineCurve.from_points((self.gap_1, self.offset_1), (self.gap_2, self.offset_2), self.max_offset)
        if self.curve_type == CURVE_LOGISTIC:
            return LogisticCurve.from_points((self.gap_1, self.offset_1), (self.gap_2, self.offset_2), self.max_offset)
        if self.curve_type == CURVE_FORMULA:
            return FormulaCurve.from_text(self.formula, self.max_offset)
        raise CurveError(CURVE_UNKNOWN_TYPE)

    def indoor_curve(self) -> Curve:
        """Construit la courbe du facteur intérieur (écart intérieur en °C → facteur).

        Lève CurveError (indoor=True) si la formule est mal écrite.
        """
        if self.indoor_curve_type == CURVE_LOGISTIC:
            return IndoorLogisticCurve(self.indoor_gain, self.factor_min, self.factor_max)
        if self.indoor_curve_type == CURVE_FORMULA:
            return IndoorFormulaCurve.from_text(self.indoor_formula, self.factor_min, self.factor_max)
        if self.indoor_curve_type == CURVE_LINE:
            return IndoorLineCurve(self.indoor_gain, self.factor_min, self.factor_max)
        raise CurveError(CURVE_UNKNOWN_TYPE, indoor=True)

    def curve_error(self) -> CurveError | None:
        """L'erreur de la courbe (voir curve.py), ou None si elle est valide.

        La courbe du facteur intérieur n'est vérifiée que si la correction
        intérieure est activée (sinon elle ne sert pas).

        Pour une formule, seule l'écriture est vérifiée ici : une formule bien
        écrite peut encore échouer pour certains écarts (1 / x pour un écart
        nul...). Ces erreurs-là apparaissent au calcul.
        """
        try:
            self.curve()
            if self.indoor_enabled:
                self.indoor_curve()
        except CurveError as err:
            return err
        return None


@dataclass(frozen=True)
class SendPath:
    """Ce que VT fait subir à la valeur du plugin avant de l'envoyer.

    Toutes ces valeurs sont lues au moment du calcul. None = inconnue (VT saute
    alors l'opération correspondante).
    """

    regulation_step: float | None  # pas de régulation de VT (son premier arrondi)
    device_step: float | None  # pas de consigne du climatiseur (attribut target_temp_step)
    device_min: float | None  # consigne minimale du climatiseur (attribut min_temp)
    device_max: float | None  # consigne maximale du climatiseur (attribut max_temp)
    # Option de VT « utiliser la température interne de l'appareil » : VT ajoute
    # (température mesurée par le climatiseur − température de la pièce) à la
    # valeur du plugin avant ses arrondis. 0 quand l'option est désactivée.
    device_offset: float = 0.0


@dataclass(frozen=True)
class Inputs:
    """Les données d'entrée d'un calcul, lues dans VT au moment du calcul."""

    mode: str  # HEAT ou COOL
    requested: float  # la valeur que VT voulait envoyer au climatiseur
    setpoint: float  # la consigne du VTherm (celle que l'on règle dans HA)
    outdoor: float  # la température extérieure
    indoor: float | None  # la température de la pièce (None si inconnue)
    path: SendPath  # les arrondis et bornes que VT applique ensuite
    min_temp: float | None = None  # consigne minimale autorisée par le VTherm
    max_temp: float | None = None  # consigne maximale autorisée par le VTherm
    # Unités. Les températures ci-dessus sont dans l'unité de Home Assistant
    # (celle de VT) ; les réglages du plugin sont toujours en °C (voir
    # units.py). scale = degrés de l'unité de HA pour 1 °C d'écart : 1 en °C,
    # 1,8 en °F.
    scale: float = 1.0


@dataclass(frozen=True)
class Result:
    """Le résultat d'un calcul, avec toutes les étapes intermédiaires.

    Les étapes intermédiaires ne servent qu'à l'affichage : elles sont publiées
    dans les attributs du capteur de diagnostic.
    """

    gap: float  # écart (unité de Home Assistant)
    curve_offset: float  # décalage donné par la courbe (unité de Home Assistant)
    indoor_factor: float  # facteur de la correction intérieure (1 si désactivée)
    offset: float  # décalage après correction (unité de Home Assistant)
    unrounded: float  # valeur avant arrondi
    value: float  # valeur choisie par le plugin (sur la grille des valeurs possibles)
    returned: float  # valeur rendue à VT (VT la transforme ensuite en « value »)
    held_by_hysteresis: bool  # True si l'hystérésis a gardé la valeur précédente
    # Valeur que le climatiseur reçoit vraiment. Identique à « value », sauf si
    # l'option de VT « utiliser la température interne de l'appareil » est
    # activée : VT ajoute alors encore sa correction après le plugin.
    received: float = 0.0


# ---------------------------------------------------------------------------
# Ce que VT fait après le plugin (copie exacte de son code)
# ---------------------------------------------------------------------------
# Dans VT (thermostat_climate.py, _send_regulated_temperature), la valeur
# rendue par le plugin passe par :
#   0. + (température de l'appareil − température de la pièce), seulement si
#      l'option « utiliser la température interne de l'appareil » est activée ;
#   1. round_to_nearest(valeur, pas de régulation)       (commons.py de VT)
#   2. clamp_sent_value du climatiseur                    (underlyings.py de VT) :
#      a. adapt_to_device_step : arrondi au pas du climatiseur, en partant de
#         sa consigne minimale ;
#      b. pas en dessous de la consigne minimale du climatiseur ;
#      c. pas au-dessus de sa consigne maximale (ramenée sur la grille du pas).
# Les fonctions ci-dessous refont exactement les mêmes calculs, avec les mêmes
# opérations sur les nombres à virgule, pour obtenir exactement le même résultat.


def vt_round_to_nearest(number: float, step: float) -> float:
    """Copie de round_to_nearest de VT.

    Attention : round() de Python arrondit les milieux vers le nombre pair
    (round(2.5) = 2, round(3.5) = 4). C'est ce que fait VT, donc on fait pareil.
    """
    return round(number * (1 / step)) / (1 / step)


def _valid_step(step: float | None) -> bool:
    return step is not None and math.isfinite(step) and step > 0


def vt_adapt_to_device_step(value: float, path: SendPath) -> float:
    """Copie de adapt_to_device_step de VT : arrondi au pas du climatiseur."""
    if not _valid_step(path.device_step):
        return value
    base = path.device_min or 0.0
    return round(base + vt_round_to_nearest(value - base, path.device_step), 6)  # type: ignore[arg-type]


def vt_send_transform(value: float, path: SendPath) -> float:
    """La valeur que le climatiseur reçoit quand le plugin rend « value » à VT."""
    value = value + path.device_offset
    if _valid_step(path.regulation_step):
        value = vt_round_to_nearest(value, path.regulation_step)  # type: ignore[arg-type]
    result = vt_adapt_to_device_step(value, path)
    if path.device_min is not None:
        result = max(path.device_min, result)
    if path.device_max is not None:
        max_step_value = vt_adapt_to_device_step(path.device_max, path)
        if max_step_value > path.device_max and path.device_step is not None:
            max_step_value = round(max_step_value - path.device_step, 6)
        result = min(result, max_step_value)
    return result


#: Plus petit pas utilisé pour chercher les valeurs possibles (en °C). Un pas
#: plus fin n'existe pas sur un climatiseur ; cette limite évite seulement une
#: recherche interminable si une configuration donnait un pas minuscule.
_MIN_SEARCH_STEP = 0.01
#: Pas de recherche quand ni VT ni le climatiseur n'en indiquent.
_DEFAULT_SEARCH_STEP = 0.1


def reachable_values(center: float, span: float, path: SendPath) -> dict[float, float]:
    """Les consignes que le climatiseur peut recevoir autour de « center ».

    Renvoie {valeur reçue par le climatiseur: valeur à rendre à VT pour l'obtenir},
    pour toutes les valeurs reçues entre center − span et center + span (au
    moins).

    Principe : VT commence toujours par arrondir au pas de régulation, donc tout
    ce que VT peut envoyer s'obtient à partir d'un multiple de ce pas. On essaie
    chacun de ces multiples dans la zone, et on note ce que VT en fait.
    """
    if _valid_step(path.regulation_step) and path.regulation_step >= _MIN_SEARCH_STEP:  # type: ignore[operator]
        search_step = path.regulation_step
    elif _valid_step(path.device_step):
        search_step = path.device_step
    else:
        search_step = _DEFAULT_SEARCH_STEP
    search_step = max(search_step, _MIN_SEARCH_STEP)  # type: ignore[type-var]

    values: dict[float, float] = {}
    first = math.floor((center - span) / search_step)
    last = math.ceil((center + span) / search_step)
    for count in range(first, last + 1):
        # Même écriture que vt_round_to_nearest : VT retrouve exactement ce nombre.
        candidate = count / (1 / search_step)
        received = vt_send_transform(candidate, path)
        key = round(received, 6)
        # Plusieurs nombres peuvent donner la même valeur : on garde le plus
        # proche d'elle (la valeur elle-même quand VT la laisse telle quelle).
        # C'est ce nombre que VT affiche comme « consigne régulée ».
        if key not in values or abs(candidate - received) < abs(values[key] - received):
            values[key] = candidate
    return values


def pick_with_hysteresis(
    raw: float,
    values: list[float],
    hysteresis: float,
    previous: float | None,
) -> tuple[float, bool]:
    """Choisit la valeur à envoyer parmi « values » (triées), avec hystérésis.

    But : ne pas envoyer trop souvent des changements de consigne au
    climatiseur (chacun peut le mettre en route pour rien) quand la valeur
    brute oscille autour de la limite entre deux pas.

    Sans hystérésis (h = 0, ou pas de valeur précédente) : la valeur la plus
    proche de la valeur brute (à égalité, la plus haute, toujours de la même
    façon).

    Avec l'hystérésis h et une valeur précédente P : la frontière entre P et sa
    voisine (du côté de la valeur brute) est à mi-chemin des deux. On garde P
    tant que la valeur brute n'a pas dépassé cette frontière de plus de h.

    Exemple, pas 0,5 et h = 0,1, valeur précédente 17,0 : la frontière avec
    16,5 est à 16,75. On garde 17,0 tant que la valeur brute reste au-dessus de
    16,65 ; à 16,64 on passe à 16,5. Pour revenir à 17,0, elle devra dépasser
    16,85 (au lieu de 16,75). Une valeur brute qui oscille autour de 16,75 ne
    fait donc plus alterner la consigne.

    Renvoie (valeur choisie, True si l'hystérésis a gardé P alors que l'arrondi
    simple aurait donné autre chose).
    """
    nearest = min(values, key=lambda value: (round(abs(value - raw), 9), -value))
    if previous is None or hysteresis <= 0:
        return nearest, False
    index = next((i for i, value in enumerate(values) if math.isclose(value, previous, abs_tol=1e-6)), None)
    if index is None:
        return nearest, False  # P n'est plus possible (bornes, pas...) : arrondi simple
    previous = values[index]
    if math.isclose(previous, nearest, abs_tol=1e-6):
        return previous, False
    # nearest est forcément du côté de la valeur brute, donc la voisine existe.
    neighbour = values[index + 1] if raw > previous else values[index - 1]
    half_gap = abs(neighbour - previous) / 2
    if abs(raw - previous) < half_gap + hysteresis:
        return previous, True
    return nearest, False


# ---------------------------------------------------------------------------
# Étapes du calcul
# ---------------------------------------------------------------------------


def gap_for(mode: str, setpoint: float, outdoor: float) -> float:
    """Écart entre la consigne et la température extérieure, selon le mode.

    En chauffage, l'écart est positif quand il fait plus froid dehors que la
    consigne. En clim, quand il fait plus chaud dehors.
    """
    return setpoint - outdoor if mode == HEAT else outdoor - setpoint


def indoor_gap_for(mode: str, setpoint: float, indoor: float) -> float:
    """Écart intérieur e : consigne − pièce en chauffage, pièce − consigne en clim.

    e > 0 : la pièce n'a pas encore atteint la consigne.
    """
    return setpoint - indoor if mode == HEAT else indoor - setpoint


def indoor_factor(settings: Settings, mode: str, setpoint: float, indoor: float | None, scale: float = 1.0) -> float:
    """Facteur de la correction intérieure (1 = pas de correction).

    e = l'écart intérieur (voir indoor_gap_for).
    - e > 0 : la pièce n'a pas encore atteint la consigne → facteur < 1, on
      décale moins pour laisser le climatiseur travailler ;
    - e < 0 : la pièce a dépassé la consigne → facteur > 1 (si le facteur
      maximal le permet), on décale plus.
    Le facteur vient de la courbe choisie (droite 1 − gain × e, courbe en S ou
    formule, voir curve.py), limité entre le facteur minimal et le maximal.

    Exemple (droite, gain 0,5, bornes 0 et 1, consigne 20, chauffage) : pièce à
    21 → 1 ; à 20 → 1 ; à 19 → 0,5 ; à 18 → 0.

    Le gain (et la formule) sont réglés en °C : avec Home Assistant en °F
    (scale = 1,8), l'écart e est d'abord ramené en °C.

    Lève CurveError (indoor=True) si la formule ne peut pas être calculée.
    """
    if not settings.indoor_enabled or indoor is None:
        return 1.0
    return settings.indoor_curve()(indoor_gap_for(mode, setpoint, indoor) / scale)


def compute(settings: Settings, inputs: Inputs, previous: float | None = None) -> Result:
    """Calcule la valeur à envoyer au climatiseur.

    previous : la valeur reçue par le climatiseur la fois précédente, dans les
    mêmes conditions (même valeur demandée par VT, même consigne, même mode,
    mêmes pas et mêmes bornes). Elle sert à l'hystérésis ; None pour un arrondi
    simple.

    Lève CurveError si les points de la courbe sont incohérents.
    """
    heating = inputs.mode == HEAT
    # Le choix se fait sans la correction « température de l'appareil » de VT :
    # elle varie avec la mesure du climatiseur et ne fait que se rajouter après.
    # Elle est appliquée à la fin, pour connaître la valeur vraiment reçue.
    path = replace(inputs.path, device_offset=0.0)

    # 1 et 2 : écart, puis décalage donné par la courbe (droite, logistique ou
    # formule, toujours entre 0 et le décalage maximal).
    # La courbe est réglée en °C : l'écart est ramené en °C pour la courbe, et
    # le décalage obtenu repasse dans l'unité de Home Assistant (scale = 1 en °C).
    scale = inputs.scale
    gap = gap_for(inputs.mode, inputs.setpoint, inputs.outdoor)
    curve_offset = settings.curve()(gap / scale) * scale

    # 3 : correction intérieure.
    factor = indoor_factor(settings, inputs.mode, inputs.setpoint, inputs.indoor, scale)
    offset = curve_offset * factor

    # 4 : on retire le décalage en chauffage, on l'ajoute en clim.
    unrounded = inputs.requested - offset if heating else inputs.requested + offset

    # 5 : bornes du VTherm. Si VT demande déjà une valeur au-delà de la borne,
    # on ne la repousse pas plus loin.
    limit: float | None = None
    if heating and inputs.min_temp is not None:
        limit = min(inputs.min_temp, inputs.requested)
        unrounded = max(unrounded, limit)
    elif not heating and inputs.max_temp is not None:
        limit = max(inputs.max_temp, inputs.requested)
        unrounded = min(unrounded, limit)

    # 6 : les valeurs que le climatiseur peut recevoir autour de la valeur brute
    # (et de la valeur précédente, pour l'hystérésis).
    without_plugin = vt_send_transform(inputs.requested, path)  # ce que VT enverrait seul
    widest_step = max(
        (s for s in (path.regulation_step, path.device_step) if _valid_step(s)),
        default=_DEFAULT_SEARCH_STEP,
    )
    span = 3 * widest_step + (abs(previous - unrounded) if previous is not None else 0.0)
    reachable = reachable_values(unrounded, span, path)

    # On ne garde que les valeurs « du bon côté » : en chauffage, jamais plus que
    # ce que VT enverrait sans le plugin, et jamais sous la borne du VTherm ; en
    # clim, l'inverse.
    allowed: list[float] = []
    for received in sorted(reachable):
        if heating:
            ok = received <= without_plugin + _EPSILON and (limit is None or received >= limit - _EPSILON)
        else:
            ok = received >= without_plugin - _EPSILON and (limit is None or received <= limit + _EPSILON)
        if ok:
            allowed.append(received)

    if not allowed:
        # Aucune valeur possible (bornes incompatibles avec le pas du
        # climatiseur...) : on laisse VT envoyer sa propre valeur.
        received = vt_send_transform(inputs.requested, inputs.path)
        return Result(gap, curve_offset, factor, offset, unrounded, without_plugin, inputs.requested, False, received)

    value, held = pick_with_hysteresis(unrounded, allowed, settings.hysteresis * scale, previous)

    # La valeur à rendre à VT : la valeur elle-même si VT la laisse telle quelle
    # (le cas habituel), sinon le nombre qui, transformé par VT, la donne.
    if math.isclose(vt_send_transform(value, path), value, abs_tol=1e-6):
        returned = value
    else:
        returned = reachable[round(value, 6)]

    return Result(
        gap=gap,
        curve_offset=curve_offset,
        indoor_factor=factor,
        offset=offset,
        unrounded=unrounded,
        value=value,
        returned=returned,
        held_by_hysteresis=held,
        received=vt_send_transform(returned, inputs.path),
    )


# ---------------------------------------------------------------------------
# Mode « température » (depuis la 0.9)
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Correction:
    """La température de pièce corrigée, avec les étapes du calcul (unité de HA)."""

    gap: float  # écart (consigne − extérieur en chauffage)
    curve_offset: float  # décalage donné par la courbe
    indoor_factor: float  # facteur de la correction intérieure (1 si désactivée)
    offset: float  # décalage après correction (toujours ≥ 0)
    value: float  # température corrigée, arrondie à CORRECTED_TEMPERATURE_DECIMALS


def corrected_temperature(
    settings: Settings,
    mode: str,
    setpoint: float,
    outdoor: float,
    indoor: float,
    scale: float = 1.0,
) -> Correction:
    """La température de la pièce à envoyer au climatiseur à la place de sa mesure.

    Mêmes étapes 1 à 3 que compute (écart, courbe, correction intérieure) ;
    le décalage est ensuite appliqué à la température de la pièce, dans le sens
    inverse de la consigne :
    - chauffage : consigne décalée = consigne − décalage ; à la place, on fait
      croire au climatiseur que la pièce est plus chaude : pièce + décalage ;
    - clim : consigne + décalage ; à la place, pièce − décalage.
    Dans les deux cas, l'écart que voit le climatiseur entre sa consigne et
    « sa » température est le même qu'avec la consigne décalée.

    Exemple (chauffage, consigne 20, décalage 1) : pièce à 19 → 20 envoyé. Le
    climatiseur, réglé à 20, croit la consigne atteinte, comme s'il avait reçu
    une consigne de 19 avec une pièce à 19.

    Pas d'arrondi au pas du climatiseur ni d'hystérésis : c'est une mesure,
    pas une consigne. La valeur est seulement arrondie à 0,1.

    Lève CurveError si la courbe (ou celle du facteur) ne peut pas être calculée.
    """
    gap = gap_for(mode, setpoint, outdoor)
    curve_offset = settings.curve()(gap / scale) * scale
    factor = indoor_factor(settings, mode, setpoint, indoor, scale)
    offset = curve_offset * factor
    value = indoor + offset if mode == HEAT else indoor - offset
    return Correction(gap, curve_offset, factor, offset, round(value, CORRECTED_TEMPERATURE_DECIMALS))

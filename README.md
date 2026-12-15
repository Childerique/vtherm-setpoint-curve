# VTherm Setpoint Curve (version 0.9.0)

Plugin pour **Versatile Thermostat** (VT 12 ou plus récent), pour les VTherm de type `over_climate`
(climatiseurs, pompes à chaleur air-air). Il décale la consigne envoyée au climatiseur selon l'écart
entre la consigne et la température extérieure : plus il fait doux dehors par rapport à la consigne,
plus le décalage est grand.

Depuis la 0.9, il peut aussi, thermostat par thermostat, laisser la consigne telle quelle et
appliquer le décalage à la **température de la pièce envoyée au climatiseur** (pour les climatiseurs
qui acceptent une température extérieure à leur propre capteur : ESPHome, Tasmota…). Voir « Mode
température » plus bas.

## Installation et mise à jour

**Avec HACS (conseillé)** :
1. HACS → menu ⋮ → **Dépôts personnalisés** → adresse
   `https://github.com/Childerique/vtherm-setpoint-curve`, type **Intégration**.
2. Chercher « VTherm Setpoint Curve » dans HACS, l'installer, puis redémarrer Home Assistant.
3. Première installation seulement : Paramètres → Appareils et services → Ajouter une intégration →
   « VTherm Setpoint Curve ».

Les nouvelles versions apparaissent ensuite dans HACS comme mises à jour.

**À la main** : copier le dossier `custom_components/vtherm_setpoint_curve` dans celui de Home
Assistant (supprimer l'ancien dossier d'abord), puis redémarrer Home Assistant.

Dans les deux cas, tes réglages sont gardés : ils sont enregistrés à part, dans
`.storage/vtherm_setpoint_curve.settings`. Ne supprime pas l'intégration dans Home Assistant pour la
mettre à jour : cela effacerait ces réglages.

Les écrans du tableau de bord VTherm sont déjà construits (`www/vtherm-setpoint-curve.js`) : rien à
compiler. Ils apparaissent si le tableau de bord VTherm (`vtherm_dashboard`, version 0.4.0 ou plus
récente) est installé. Sans lui, tout se règle avec les entités.

**Mise à jour depuis la 0.8** : rien à faire, chaque thermostat reste en mode « décaler la
consigne ». Trois entités apparaissent sur chaque VTherm : **Courbe mode d'action**, **Courbe
température corrigée : renvoi régulier** et le capteur **Courbe température corrigée** (voir « Mode
température »).

**Mise à jour depuis la 0.6.2** : rien à faire, tes réglages enregistrés ne changent pas. Les
nouveaux réglages par défaut (courbe en S, décalage maximal 2 °C) ne valent que pour une nouvelle
installation ou un nouveau thermostat.

**Mise à jour depuis la 0.6.1** : rien à faire. Si tu as une configuration centrale dans Versatile
Thermostat, les réglages centraux du plugin passent sur son appareil (mêmes entités, même historique)
et l'appareil « Courbe de consigne – réglages centraux » disparaît.

**Mise à jour depuis la 0.6.0** : rien à faire. La variable des formules s'appelle maintenant
seulement `x` : une formule enregistrée avec `ecart` ou `écart` est réécrite automatiquement
(`2 - 0.1 * ecart` devient `2 - 0.1 * x`).

**Mise à jour depuis la 0.5** :
- Les réglages sont repris. Si tous tes thermostats avaient les mêmes réglages de courbe, ils
  deviennent les **réglages centraux** et chaque thermostat les suit. Sinon, chaque thermostat garde
  ses propres réglages, et les réglages centraux partent des valeurs par défaut.
- Les points de ta courbe sont repris ; le type de courbe devient la droite (le type par défaut de
  la 0.6.2). Pour retrouver exactement le calcul de la 0.5, choisis le type « Courbe en S ».

**Mise à jour depuis la 0.4** : rien à faire. La courbe de la 0.4 devient les réglages centraux si tu
l'avais modifiée ; l'interrupteur « Courbe de consigne » de chaque VTherm est allumé s'il était dans
l'ancienne liste de thermostats (ou si cette liste était vide) ; la correction intérieure démarre
éteinte.

## Réglages centraux et réglages par thermostat

Il y a un jeu de **réglages centraux**, et chaque thermostat peut soit les suivre, soit avoir ses
propres réglages :

- **Réglages centraux** : rubrique **Configuration** de l'appareil de la **configuration centrale**
  de Versatile Thermostat (Paramètres → Appareils et services → Versatile Thermostat → ta
  configuration centrale), avec le reste de la configuration centrale. Sans configuration centrale
  dans VT, ils sont sur un appareil « Courbe de consigne – réglages centraux » (Paramètres →
  Appareils et services → VTherm Setpoint Curve). Si tu crées ou supprimes la configuration
  centrale de VT, ils changent d'appareil tout seuls, sans perdre de réglage ni d'historique. Ils
  sont aussi dans la rubrique « Courbe de consigne » de la configuration générale du tableau de bord
  VTherm.
- **Chaque VTherm over_climate** : rubrique **Configuration** de sa page d'appareil (Paramètres →
  Appareils et services → Versatile Thermostat → le thermostat), ou la rubrique « Courbe de consigne »
  de son menu dans le tableau de bord VTherm.
  - **Courbe de consigne** (allumé par défaut) : active le plugin pour ce thermostat. Éteint, VT
    envoie sa consigne sans modification.
  - **Courbe : utiliser les réglages centraux** (allumé par défaut). Allumé, les réglages de courbe
    du thermostat sont indisponibles (grisés) : ce sont les réglages centraux qui servent. Éteint, le
    thermostat part d'une **copie des réglages centraux du moment** (rien ne change à cet instant),
    que tu ajustes ensuite pour lui seul.
  - Depuis la 0.9, **Courbe mode d'action** (décaler la consigne, par défaut, ou injecter une
    température corrigée) et **Courbe température corrigée : renvoi régulier** (minutes, 0 =
    désactivé), plus la liste des entités qui reçoivent cette température (dans le tableau de bord
    seulement). Ils restent propres au thermostat, même quand il suit les réglages centraux : voir
    « Mode température ».

Les réglages de courbe (centraux ou propres à un thermostat) :

| Entité | Défaut | Rôle |
|---|---|---|
| Courbe type | Courbe en S | Courbe en S, droite ou formule (voir plus bas). |
| Courbe point 1 : écart / décalage | 10 °C → 1 °C | Premier point (droite et courbe en S). |
| Courbe point 2 : écart / décalage | 15 °C → 0,5 °C | Second point (droite et courbe en S). |
| Courbe formule | `2 - 0.1 * x` | Ta formule (type « formule »). |
| Courbe décalage maximal | 2 °C | Le décalage reste entre 0 et cette valeur. |
| Courbe hystérésis d'arrondi | 0,1 °C | Évite d'envoyer trop souvent des changements de consigne au climatiseur (voir plus bas). **0 = pas d'hystérésis** (arrondi simple). Mode consigne uniquement. |
| Courbe correction intérieure | éteint | Module le décalage selon la température de la pièce. |
| … correction intérieure : type | Droite | Courbe du facteur : droite, courbe en S ou formule (voir plus bas). |
| … correction intérieure : gain | 0,5 /°C | Sensibilité de la correction (droite et courbe en S). |
| … facteur min / facteur max | 0 / 1 | Limites du facteur de correction (1,5 avant la 0.8 : un réglage déjà enregistré est gardé). |
| … correction intérieure : formule | `1 - 0.5 * x` | Ta formule du facteur (type « formule »), x = écart intérieur en °C. |

Rubrique **Diagnostic** de chaque VTherm : **Courbe consigne calculée** (voir plus bas). Rubrique
**Capteurs** : **Courbe température corrigée** (voir « Mode température »).

Les réglages sont enregistrés dans le fichier `.storage/vtherm_setpoint_curve.settings` de Home
Assistant. Ils sont gardés même si tu désactives une entité, et ils sont inclus dans les sauvegardes
de Home Assistant.

Une valeur qui rendrait la courbe impossible est refusée avec un message (deux écarts identiques,
décalage hors de 0..maximum, formule mal écrite…). Avec les entités, une valeur se modifie à la fois :
pour déplacer les deux points, fais-le dans un ordre qui garde la courbe valide à chaque étape. Le
tableau de bord, lui, enregistre toutes les modifications d'un coup.

## Les trois types de courbe

L'axe horizontal est toujours l'**écart** : consigne − extérieur en chauffage, extérieur − consigne en
clim. Le résultat est le **décalage**, toujours gardé entre 0 et le décalage maximal.

1. **Courbe en S** (par défaut) : `M / (1 + exp(k × (écart − x0)))`, où M est le décalage maximal
   et k, x0 sont calculés pour passer par les deux points. Elle tend vers M pour les petits écarts
   et vers 0 pour les grands, sans jamais les atteindre. Le point qui a le plus grand écart doit
   avoir le plus petit décalage, et chaque décalage doit être strictement entre 0 et M.
2. **Droite qui passe par 2 points**. Au-delà des deux points, la droite continue, puis reste plate
   quand elle atteint 0 ou le décalage maximal. Avec les points par défaut :
   `décalage = 2 − 0,1 × x` (x = l'écart), soit 0 à partir d'un écart de 20 °C. Elle peut aussi monter.
3. **Ma propre formule**, par exemple `clamp(3 - 0.12 * x, 0.5, 2.5)`.

### Écrire une formule

- **Variable** : `x`, l'écart en °C. **Constantes** : `pi`, `e`. Une formule s'écrit toujours en °C
  (x en °C, résultat : un décalage en °C), même si Home Assistant est en °F : le plugin convertit. En
  °F, le tableau de bord le rappelle sous chaque formule.
- **Opérations** : `+ - * /`, `^` (puissance ; `**` marche aussi), parenthèses. Priorités habituelles :
  `-2^2` vaut −4, `2^3^2` vaut 2^9.
- **Comparaisons** : `< <= > >= == !=` valent 1 (vrai) ou 0 (faux).
- **Décimales avec un point** : `0.5` (une virgule hors d'une fonction est signalée).
- **Fonctions** :

| Fonction | Rôle |
|---|---|
| `abs(x)` | valeur absolue |
| `min(a, b, …)`, `max(a, b, …)` | plus petite / plus grande valeur |
| `clamp(x, bas, haut)` | x gardé entre bas et haut |
| `round(x)`, `round(x, n)` | arrondi (à n décimales), 2,5 → 3 |
| `floor(x)`, `ceil(x)` | arrondi vers le bas / vers le haut |
| `sign(x)` | −1, 0 ou 1 |
| `sqrt(x)` | racine carrée |
| `exp(x)`, `ln(x)` | exponentielle, logarithme népérien |
| `log(x)`, `log(x, base)` | logarithme, en base 10 par défaut |
| `tanh(x)` | courbe en S entre −1 et 1 |
| `sigmoid(x)` | courbe en S entre 0 et 1 : 1 / (1 + e^−x) |
| `si(condition, a, b)` ou `if(…)` | a si la condition est vraie (≠ 0), sinon b ; seule la branche choisie est calculée |

Exemples :

| Formule | Forme |
|---|---|
| `2 - 0.1 * x` | la droite par défaut |
| `clamp(3 - 0.12 * x, 0.5, 2.5)` | droite gardée entre 0,5 et 2,5 °C |
| `3 * sigmoid((8 - x) / 3)` | courbe en S centrée sur un écart de 8 °C |
| `si(x < 5, 2, 2 - 0.15 * (x - 5))` | plat jusqu'à 5 °C d'écart, puis décroissant |
| `2 * exp(-x / 12)` | décroissance exponentielle |

Une formule mal écrite est refusée quand elle sert (type « Ma propre formule »), avec la position de
l'erreur. Tu peux changer de type de courbe sans perdre ta formule : elle reste enregistrée et
s'affiche en grisé sous les points. Si tu reviens à la droite ou à la courbe en S en laissant une
formule vide ou incorrecte dans le tableau de bord, c'est la dernière formule valide qui est gardée.
L'entité « Courbe formule », elle, refuse une formule incorrecte avec un message. Une formule bien
écrite mais impossible à calculer pour certains écarts (par exemple `sqrt(x)` pour un écart
négatif) est acceptée : le tableau de bord le signale, et pour un tel écart le plugin laisse la
consigne de VT telle quelle (statut « courbe invalide » dans le capteur). La formule est lue par le
plugin lui-même : elle ne peut rien faire d'autre qu'un calcul.

## Le tableau de bord VTherm

Si le tableau de bord VTherm est installé, le plugin y ajoute :
- **Configuration générale → Courbe de consigne** : les réglages centraux. En tête, un **tableau
  résumé** de chaque thermostat qui les suit ; puis deux panneaux côte à côte (l'un sous l'autre sur
  un écran étroit) : la **courbe extérieure** et la **correction intérieure**, chacun avec son
  graphique au-dessus de ses réglages. Le **bouton ↔ dans le coin en haut à droite du graphique**
  agrandit le panneau sur toute la largeur (→← pour revenir à la demi-largeur). L'interrupteur de la
  correction intérieure est à droite de son titre. La **flèche de
  « Réglages »** les affiche ou les masque (vers le bas : affichés ; vers la droite : masqués) ; le
  navigateur retient ces choix. Les explications des
  graphiques sont repliées sous « Lire le graphique ».
- **Menu de chaque VTherm over_climate → Courbe de consigne** : l'état du dernier calcul et le
  tableau résumé du thermostat, ses deux interrupteurs, puis les graphiques et le résumé des réglages
  centraux, ou ses propres réglages. Tout en bas, les **Paramètres avancés**, fermés par défaut :
  le mode d'action, les entités qui reçoivent la température corrigée, le renvoi régulier et une
  aide courte (voir « Mode température »). Le menu indique « Central », « Désactivé » ou une coche.
- **Vue d'ensemble de chaque VTherm over_climate** : un widget avec la valeur envoyée (et en mode
  température, la température de pièce envoyée) et la courbe en petit.

Le **tableau résumé** donne, pour chaque thermostat : les températures (demandée, pièce,
extérieur), le calcul (écart, décalage de la courbe, et avec la correction intérieure l'écart
intérieur et le facteur, puis le décalage final) et ce qui est envoyé au climatiseur : la consigne
(avant arrondi, envoyée ; une étoile si elle est gardée par l'hystérésis) et la température de pièce
(la réelle en mode consigne, la corrigée en mode température). Les décalages sont signés : − retiré
de la consigne en chauffage, + ajouté en climatisation ; en mode température, ils s'appliquent à la
pièce dans l'autre sens (+ en chauffage, − en clim), et la consigne n'est pas modifiée. Tout est
calculé avec les réglages affichés, avant même de les enregistrer.

Le **premier graphique** montre le décalage selon l'écart extérieur, **vers le bas, en négatif** : il
est retiré de la consigne en chauffage (en climatisation, il est ajouté). On y voit les deux points
(que l'on peut **déplacer à la souris, au doigt ou avec les flèches du clavier**), la position
actuelle de chaque thermostat concerné (une couleur chacun) et le décalage maximal. Sous le
graphique, une ligne courte par thermostat : « Salon : écart 8,3 °C → décalage 0,78 °C ». Quand la
correction intérieure est allumée, la courbe réelle de chaque thermostat est dessinée **en pointillé**
(la courbe multipliée par son facteur, avec la température actuelle de sa pièce), sous la courbe
principale ; une note signale les tracés identiques, cachés l'un sous l'autre. Les noms des
thermostats ne se chevauchent pas, même quand leurs points sont au même endroit.

Le **second graphique**, dans le panneau de la correction intérieure (quand elle est allumée), montre le facteur selon
l'écart intérieur, calculé par le plugin pour le type de courbe choisi, avec le point de chaque
thermostat.

La **légende est cliquable** : elle affiche ou masque chaque élément, et le navigateur retient ce
choix.

Chaque modification est vérifiée et dessinée tout de suite, sans rien enregistrer ;
le bouton **Enregistrer** enregistre tout d'un coup, **Annuler les modifications** revient en arrière.
Seuls les administrateurs de Home Assistant peuvent modifier.

## Le calcul

1. **Écart** : consigne − extérieur en chauffage, extérieur − consigne en clim.
2. **Décalage de la courbe** : selon le type choisi (voir plus haut).
3. **Correction intérieure** (si activée) : le décalage est multiplié par un facteur qui dépend de
   l'écart intérieur e = consigne − pièce (pièce − consigne en clim), limité entre le facteur min et
   le facteur max. Trois courbes au choix :
   - **droite** (par défaut) : `1 − gain × e` ;
   - **courbe en S** : la même droite adoucie. Elle a la même pente au milieu et passe au milieu des
     bornes au même écart, sans angle aux bornes. Avec gain 0,5 et bornes 0 et 1 : environ 0,88 pour
     e = 0, 0,5 pour e = 1, 0,12 pour e = 2 ;
   - **formule** : ta formule, avec x = e en °C (même syntaxe que la formule de la courbe, voir plus
     haut ; elle s'écrit aussi en °C quand Home Assistant est en °F).
4. **Valeur brute** : la valeur demandée par VT, moins le décalage en chauffage, plus en clim.
5. **Bornes** : jamais sous la consigne minimale du VTherm en chauffage, ni au-dessus de sa maximale
   en clim.
6. **Arrondi, avec hystérésis.** Après le plugin, VT arrondit encore la valeur à son pas de
   régulation (son « delta de régulation », 0,5 par défaut), puis au pas du climatiseur (attribut
   `target_temp_step` de son entité climate, en partant de sa consigne minimale), et la garde dans
   la plage du climatiseur. Le plugin refait exactement ces calculs pour connaître toutes les
   valeurs que le climatiseur peut vraiment recevoir, et choisit la plus proche de la valeur brute.
   La valeur affichée par le plugin est donc toujours celle qui part vers le climatiseur.
   **L'hystérésis** sert à ne pas envoyer trop souvent des changements de consigne au climatiseur,
   ce qui le mettrait en route pour rien : quand la valeur brute oscille autour de la limite entre
   deux pas (l'extérieur varie de quelques dixièmes), la consigne ne fait plus d'allers-retours.
   Elle garde la valeur précédente tant que la valeur brute ne s'en est pas assez éloignée. Avec un
   pas de 0,5 et une hystérésis de 0,1 : pour passer de 16,5 à 17, la valeur brute doit dépasser
   16,85 (au lieu de 16,75), et passer sous 16,65 pour redescendre. **Pour la désactiver, mets-la
   à 0** (arrondi simple, à la valeur la plus proche).

Une nouvelle consigne, un changement de mode ou un réglage qui modifie la valeur brute repartent
d'un arrondi simple : l'hystérésis ne retient jamais un changement que tu as demandé. La mémoire de
l'hystérésis est enregistrée, donc une valeur gardée le reste après un redémarrage de Home Assistant.

Exemples avec les réglages par défaut (courbe en S, maximum 2 °C, pas de 0,5, chauffage) :

| Consigne | Extérieur | Écart | Décalage | Valeur brute | Envoyé |
|---|---|---|---|---|---|
| 17,5 | 8 | 9,5 | 1,05 | 16,45 | 16,5 |
| 20 | 15 | 5 | 1,5 | 18,5 | 18,5 |
| 20 | 5 | 15 | 0,5 | 19,5 | 19,5 |
| 20 | −5 | 25 | 0,07 | 19,93 | 20,0 |

## Mode température : injecter une température corrigée

Certains climatiseurs acceptent qu'on leur donne la température de la pièce, à la place de celle de
leur propre capteur (ESPHome, Tasmota, intégrations qui exposent une entité `number`…). Pour un
thermostat en mode **« Injecter une température de pièce corrigée »** (entité **Courbe mode
d'action**, ou paramètres avancés du tableau de bord) :

- la **consigne n'est plus modifiée** : VT envoie la sienne ;
- le décalage (le même calcul : courbe, correction intérieure) est appliqué à la **température de la
  pièce** : **pièce + décalage en chauffage, pièce − décalage en clim**. Le climatiseur voit le même
  écart entre sa consigne et « sa » température qu'avec la consigne décalée. Exemple : consigne 20,
  pièce 19, décalage 1 → le climatiseur reçoit 20 comme température de pièce, comme s'il avait reçu
  une consigne de 19 ;
- pas d'hystérésis (mode consigne uniquement) : la température est arrondie à 0,1.

Cette température part par deux chemins, à combiner si besoin :

1. le capteur **Courbe température corrigée** du thermostat, toujours présent : l'appareil peut s'y
   abonner (son identifiant est rappelé dans les paramètres avancés) ;
2. les **entités à mettre à jour** (`number` ou `input_number`), choisies dans les paramètres
   avancés : le plugin y écrit la valeur (service `set_value`) chaque fois qu'elle change, convertie
   dans l'unité de l'entité et ramenée dans ses bornes (`min` / `max`).

En **mode consigne**, ou quand la correction ne s'applique pas (courbe éteinte pour ce thermostat,
VTherm arrêté, pas de température extérieure, courbe invalide…), c'est la **température réelle** de la
pièce qui part par ces deux chemins : on peut changer de mode sans rien rebrancher.

Si le capteur de la pièce devient indisponible, VT garde la dernière température reçue (il ne met
jamais un VTherm over_climate en mode sécurité). Le plugin compare donc l'âge de cette mesure au
**délai de sécurité réglé dans VT** (60 min par défaut) : au-delà, il n'envoie plus rien (statut
« Pas de mesure de la pièce… », capteur à « inconnu », plus de renvoi régulier), pour qu'un
climatiseur qui sait le faire revienne à son propre capteur. Les entités de la liste gardent la
dernière valeur écrite. L'envoi reprend dès qu'une mesure arrive. Un capteur qui n'envoie sa mesure
que lorsqu'elle change peut rester silencieux plus longtemps quand la température est stable :
allonge alors le délai de sécurité dans VT.

Une valeur n'est renvoyée que si la valeur **écrite** change (après conversion et bornes) : une
température toujours ramenée à la même borne ne part qu'une fois. Pour chaque entité, un seul envoi
à la fois : si plusieurs valeurs arrivent pendant un envoi, seule la dernière part ensuite.

**Renvoi régulier** (entité **Courbe température corrigée : renvoi régulier**, en minutes, 0 =
désactivé) : pour les climatiseurs qui reviennent à leur propre capteur s'ils ne reçoivent plus rien
pendant un moment. Le plugin réécrit alors la valeur dans les entités de la liste, même inchangée
(`set_value` transmet toujours la commande à l'appareil). Il n'atteint pas un appareil abonné au
capteur : Home Assistant ne transmet à ESPHome que les changements d'état. Le renvoi se fait alors
dans l'appareil lui-même. Exemple ESPHome avec un climatiseur Midea (l'action dépend de ton
composant) :

```yaml
sensor:
  - platform: homeassistant
    id: temperature_corrigee
    entity_id: sensor.salon_courbe_temperature_corrigee  # l'identifiant affiché dans les paramètres avancés
    on_value:
      then:
        - midea_ac.follow_me:
            temperature: !lambda "return x;"
            beeper: false

interval:
  - interval: 5min  # renvoi régulier, même si la valeur n'a pas changé
    then:
      - midea_ac.follow_me:
          temperature: !lambda "return id(temperature_corrigee).state;"
          beeper: false
```

**Attention** : si la « Synchronisation de la température de l'appareil » de Versatile Thermostat
est activée pour ce thermostat, désactive-la : elle écrirait elle aussi la température dans ce genre
d'entité.

La température corrigée est recalculée à chaque cycle de VT (en particulier quand la température de
la pièce, la température extérieure, la consigne ou le mode changent), quand un réglage change, et
quand l'entité de température extérieure choisie dans la configuration du plugin change.

Le capteur **Courbe température corrigée** a pour état la température envoyée, et pour attributs :
le statut (corrigée, mode consigne, courbe désactivée, VTherm à l'arrêt…), le mode d'action, la
température réelle de la pièce, l'écart, le décalage de la courbe, le facteur intérieur, le décalage
appliqué à la pièce, les entités mises à jour et le renvoi régulier. Une entité de la liste
introuvable ou qui refuse la valeur est signalée une fois dans le journal ; la valeur lui est
renvoyée au calcul suivant.

## Température extérieure

Par ordre de priorité :
1. **Température extérieure imposée (test)**, dans la configuration du plugin (bouton
   « Configurer »), saisie dans l'unité de Home Assistant (enregistrée en °C). Elle remplace toute autre source, pour tous les thermostats. Elle est faite pour
   essayer la courbe ; laisse ce champ vide en usage normal.
2. **Température extérieure (entité)**, dans la configuration du plugin : un capteur, une entrée
   numérique ou une entité météo.
3. Le capteur extérieur du VTherm (ou de sa configuration centrale).

Sans aucune température extérieure, le plugin ne modifie rien et écrit un avertissement dans le journal.

## Quand la consigne est envoyée

- VT demande la consigne au plugin à chacun de ses calculs (à chaque cycle, au changement de
  consigne ou de mode…).
- Quand tu modifies un réglage (entité ou tableau de bord), le capteur de diagnostic montre tout de
  suite le nouveau calcul, et la consigne est renvoyée **10 secondes après ta dernière
  modification**. Elle n'est renvoyée que si elle change : pas d'ordre inutile au climatiseur.
  Une modification des réglages centraux concerne tous les thermostats qui les suivent.
- Premier ajout du plugin : la courbe s'applique tout de suite. Rechargement du plugin : rien n'est
  envoyé (sauf si VT a calculé une consigne pendant la fraction de seconde du rechargement : la
  bonne valeur est alors renvoyée aussitôt).
- Éteindre l'interrupteur « Courbe de consigne » d'un thermostat renvoie sa consigne normale
  10 secondes plus tard, comme pour les autres réglages. Passer en mode température aussi (la
  consigne n'est plus décalée) ; la température corrigée, elle, part tout de suite. Supprimer ou désactiver l'intégration la
  renvoie au prochain calcul de VT, au plus quelques minutes plus tard.

## Capteur de diagnostic « Courbe consigne calculée »

État : la consigne que le plugin demande à VT d'envoyer. Ses attributs (cliquer sur le capteur, puis
« Attributs ») montrent tout le calcul :
- le statut du plugin : appliquée, désactivée, VTherm à l'arrêt, pas de température extérieure,
  courbe invalide, mode température (consigne non modifiée)… ;
- le mode d'action et, en mode température, la température corrigée ;
- le type de courbe et si le thermostat suit les réglages centraux ;
- la consigne du VTherm et la valeur demandée par VT ;
- la température extérieure et sa provenance, la température intérieure ;
- l'écart, le décalage de la courbe, l'écart intérieur, le type de courbe du facteur, le facteur
  intérieur et le décalage final ;
- la valeur avant arrondi, le pas du climatiseur (et d'où il vient) et le pas de régulation de VT ;
- si la valeur est gardée par l'hystérésis ;
- pour une courbe invalide : la raison, la courbe en cause (extérieure ou facteur intérieur) et,
  pour une formule, la position de l'erreur.

## Journal

Une ligne au niveau INFO à chaque changement de la valeur envoyée, avec tout le détail du calcul.
Pour voir aussi les calculs sans changement :

```yaml
logger:
  logs:
    custom_components.vtherm_setpoint_curve: debug
```

## Limites

- Thermostats `over_climate` uniquement, hors régulation par vanne, en chauffage ou en clim. Si un
  VTherm passe en régulation par vanne, ses entités disparaissent mais ses réglages sont gardés : ils
  reviennent s'il quitte ce mode.
- Le décalage s'ajoute à l'auto-régulation de VT si elle est activée.
- Si l'option de VT « utiliser la température interne de l'appareil » est activée, VT ajoute encore
  sa propre correction après le plugin. Le capteur en tient compte (attribut « Correction de VT ») et
  montre la valeur vraiment envoyée ; l'hystérésis, elle, porte sur la valeur avant cette correction.
- Si le « delta de régulation » de VT est plus grand que le pas du climatiseur, VT n'envoie pas, lors
  de ses calculs ordinaires, les changements plus petits que ce delta. Le capteur peut alors montrer
  une valeur que VT n'a pas encore envoyée.
- Avec plusieurs climatiseurs sur un même VTherm, le **premier de la liste des climatiseurs du
  VTherm** sert de référence : le plugin choisit sa valeur (arrondi, hystérésis) pour son pas et sa
  plage, et VT l'adapte ensuite au pas et à la plage de chacun des autres. S'ils n'ont pas les mêmes, ils
  peuvent recevoir des valeurs différentes : le capteur donne alors la valeur reçue par chacun
  (attribut « Valeur reçue par chaque climatiseur »), et le journal le signale.
- Le plugin ne s'ajoute pas à la liste d'auto-régulation de VT ni à ses écrans de configuration
  (VT ne le permet pas) : ses réglages sont dans ses entités et dans le tableau de bord VTherm.
- Températures : les réglages du plugin (écarts, décalages, hystérésis, gain, température imposée)
  sont **toujours enregistrés en °C**. Avec Home Assistant en °F, ils sont affichés et saisis en °F
  (entités, tableau de bord, configuration) et convertis ; changer l'unité de Home Assistant ne
  change donc pas la courbe. Les consignes, le capteur de diagnostic et la température corrigée sont
  dans l'unité de Home Assistant, comme dans VT. Les formules s'écrivent toujours en °C. Une température
  extérieure dans une autre unité (capteur ou météo en °F alors que HA est en °C, par exemple) est
  convertie. Une entité sans unité est supposée dans l'unité de HA ; une entité dont l'unité n'est
  pas une température (%...) n'est pas utilisée.
- Le plugin a besoin de vtherm-api 0.14.1 ou plus récente (installée avec Versatile Thermostat 12).
  Avec une version trop ancienne, il ne se charge pas et l'indique dans Paramètres → Appareils et
  services.

## Les fichiers (chaque fichier est commenté)

| Fichier | Contenu |
|---|---|
| `__init__.py` | Chargement, déchargement et mise à jour du plugin ; déclaration au tableau de bord. |
| `runtime.py` | La mémoire du plugin : lien entre les entités, VT et le calcul. |
| `entity_sync.py` | La création et la suppression des entités et des appareils du plugin (partie de `runtime.py`). |
| `dashboard_data.py` | Les données des écrans du tableau de bord : état complet et aperçu (partie de `runtime.py`). |
| `injection.py` | Le mode température : la température corrigée, son envoi aux entités et le renvoi régulier (partie de `runtime.py`). |
| `targets.py` | Les réglages centraux et chaque thermostat (réglages, diagnostic, mémoire de l'hystérésis). |
| `vtherm_access.py` | La lecture de Versatile Thermostat et de Home Assistant (températures, pas, bornes, liste des VTherm). |
| `manager.py` | Ce que VT appelle avant d'envoyer une consigne. |
| `algorithm.py`, `curve.py` | Le calcul lui-même, sans Home Assistant. |
| `units.py` | Les conversions °C ↔ °F (réglages enregistrés en °C, affichés dans l'unité de HA). |
| `formula.py` | La lecture et le calcul des formules (sans `eval`). |
| `changes.py` | La vérification des réglages modifiés (entités et tableau de bord). |
| `storage.py` | Le fichier des réglages, et sa mise à jour depuis la 0.5. |
| `websocket_api.py` | Les commandes utilisées par les écrans du tableau de bord. |
| `number.py`, `switch.py`, `select.py`, `text.py`, `sensor.py`, `entity.py` | Les entités (réglages centraux et chaque thermostat). |
| `config_flow.py` | L'écran de configuration (température extérieure). |
| `migration.py` | La mise à jour depuis les versions 0.2 à 0.4. |
| `translations/` | Les textes affichés, en français et en anglais. |
| `www/vtherm-setpoint-curve.js` | Les écrans du tableau de bord, construits (ne pas modifier à la main). |

Les tests Python sont dans `tests/` (voir `tests/README.md`). Le code source des écrans est dans `ui/src` (TypeScript, commenté). Pour le modifier :
`cd ui && npm ci && npm test && npm run build` (Node 22 ou plus récent) ; la construction réécrit
`custom_components/vtherm_setpoint_curve/www/vtherm-setpoint-curve.js`.

## Licence

GNU General Public License v3 (voir `LICENSE`). Le module des écrans inclut Lit (BSD-3-Clause) et
le SDK du tableau de bord VTherm (Apache 2.0) : voir `THIRD_PARTY_NOTICES.md`.

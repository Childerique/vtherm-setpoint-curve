# Tests Python

Trois fichiers :

| Fichier | Ce qu'il vérifie |
|---|---|
| `test_algorithm.py` | Le calcul seul : courbes, correction intérieure, arrondis et hystérésis. Il compare aussi les arrondis du plugin avec ceux du vrai code de Versatile Thermostat (`round_to_nearest`, `clamp_sent_value`), sur une grille de pas et de bornes : si VT change sa façon d'arrondir, ces tests échouent. |
| `test_formula.py` | Les formules : syntaxe, erreurs et leur position, calculs impossibles, texte aléatoire. |
| `test_integration.py` | Le plugin dans un vrai Home Assistant avec Versatile Thermostat : entités, réglages centraux, enregistrement, migrations, commandes du tableau de bord, unités, plusieurs climatiseurs... |

Ils utilisent les outils de test de Versatile Thermostat (climatiseur simulé, création de VTherm) :
ils se lancent depuis une copie du dépôt de Versatile Thermostat.

```bash
git clone https://github.com/jmcollin78/versatile_thermostat
cd versatile_thermostat
pip install -r requirements_test.txt
cp -r /chemin/vers/vtherm-setpoint-curve/custom_components/vtherm_setpoint_curve custom_components/
cp /chemin/vers/vtherm-setpoint-curve/tests/test_algorithm.py tests/test_zz_sc_algorithm.py
cp /chemin/vers/vtherm-setpoint-curve/tests/test_formula.py tests/test_zz_sc_formula.py
cp /chemin/vers/vtherm-setpoint-curve/tests/test_integration.py tests/test_zz_sc_integration.py
python -m pytest tests/test_zz_sc_algorithm.py tests/test_zz_sc_formula.py tests/test_zz_sc_integration.py
```

Ces tests tournent aussi tout seuls sur GitHub à chaque envoi (onglet « Actions », fichier
`.github/workflows/tests.yml`), avec les tests des écrans du tableau de bord. Une fois par semaine,
ils tournent aussi avec la dernière version de Versatile Thermostat.

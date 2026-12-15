# Allurama — dashboard course à pied

**→ [allurama.valcloud.fr](https://allurama.valcloud.fr)** · [voir la démo](https://allurama.valcloud.fr/#demo)

Un tableau de bord pour suivre ses sorties de course à pied, branché sur **[Intervals.icu](https://intervals.icu)**.

- Forme, fatigue et fraîcheur (calculées par Intervals.icu) sur 4 mois
- La semaine en cours : km, temps, dénivelé et sorties, comparés aux 4 semaines précédentes
- Volume des 12 dernières semaines et calendrier des 12 derniers mois
- Records (1 km → marathon) et prédictions de temps
- Progression de l'efficacité (mètres parcourus par battement de cœur)
- Détail de chaque sortie : carte, allure et fréquence cardiaque, temps au kilomètre, zones cardio
- Installable sur téléphone comme une appli

## Utilisation

Le site demande un **ID athlète** (`i123456`) et une **clé API** Intervals.icu. Les deux se trouvent sur
[intervals.icu/settings](https://intervals.icu/settings), section **Developer Settings**, en bas de page.
L'API est gratuite, aucun abonnement n'est nécessaire.

Seules les activités **Run**, **TrailRun** et **VirtualRun** des 400 derniers jours sont affichées.
Les activités importées dans Intervals.icu depuis Strava ne sont pas accessibles via l'API.

## Confidentialité

- Le site n'a pas de serveur : vos données vont directement d'Intervals.icu à votre navigateur.
- La clé API reste dans votre navigateur et n'est envoyée qu'à Intervals.icu. « Déconnexion » l'efface.
- Ni cookie, ni mesure d'audience.

Détails dans les [mentions légales](https://allurama.valcloud.fr), accessibles en bas de chaque page.

## Crédits

- Données : [Intervals.icu](https://intervals.icu) — activités enregistrées avec des appareils Garmin
- Fond de carte : © OpenStreetMap contributors — licence [ODbL](https://www.openstreetmap.org/copyright)
- Carte : [Leaflet](https://leafletjs.com) © Volodymyr Agafonkin — licence BSD 2-Clause (`vendor/leaflet/LICENSE.txt`)
- Polices : Archivo et JetBrains Mono — SIL Open Font License (`fonts/OFL-*.txt`)

## Licence

© Valentin Stoll — tous droits réservés. Le code est visible publiquement, mais sa reproduction ou sa
réutilisation nécessite une autorisation préalable. Les composants tiers ci-dessus restent sous leur propre licence.

## Technique

Site statique (HTML, CSS, JavaScript, sans étape de build), hébergé sur GitHub Pages et déployé
automatiquement à chaque `git push` sur `main`. Pour le lancer en local : `python3 -m http.server 8000`,
puis ouvrir `http://localhost:8000`.

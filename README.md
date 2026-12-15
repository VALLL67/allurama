# Allurama — dashboard course à pied

Un tableau de bord pour tes sorties, branché directement sur **Intervals.icu** (qui reçoit tout depuis ta Garmin).
Site 100 % statique : il s'héberge gratuitement sur **GitHub Pages**, sans serveur.

- Forme, fatigue et fraîcheur (calculées par Intervals) sur 4 mois
- Ta semaine : km, temps, D+, sorties, comparés à ta moyenne des 4 semaines précédentes, et volume des 12 dernières semaines
- Calendrier heatmap des 12 derniers mois
- Records (1 km → marathon) et prédictions de temps
- Progression de ton efficacité (mètres par battement de cœur)
- Liste des sorties, avec pour chacune : carte, allure et FC, temps au kilomètre et zones cardio
- Installable sur ton téléphone comme une appli
- Un mode **démo** avec des données fictives (`…/#demo`)

## Mise en ligne (5 minutes)

1. Crée un dépôt sur GitHub (par exemple `allurama`). Avec un compte gratuit, il doit être **public** : ce n'est pas un problème, ta clé n'est jamais dans le code.
2. Envoie-y le contenu de ce dossier :
   ```bash
   git init
   git add .
   git commit -m "Allurama"
   git branch -M main
   git remote add origin https://github.com/TON-PSEUDO/allurama.git
   git push -u origin main
   ```
3. Sur GitHub, va dans **Settings → Pages** et, sous *Build and deployment*, choisis **Source : GitHub Actions**.
4. Le workflow *Déployer sur GitHub Pages* se lance tout seul (onglet **Actions**). Une fois qu'il est vert, ton site est en ligne à
   `https://TON-PSEUDO.github.io/allurama/`.

Chaque `git push` sur `main` redéploie le site automatiquement.

### Domaine personnel

Le site est publié sur **https://allurama.valcloud.fr** :

- GitHub : **Settings → Pages → Custom domain** = `allurama.valcloud.fr`, avec **Enforce HTTPS** coché
  (pas besoin de fichier `CNAME` : le site est publié par GitHub Actions) ;
- Cloudflare : enregistrement `CNAME` `allurama` → `valll67.github.io`, en **DNS uniquement** (nuage gris),
  sinon GitHub ne peut pas créer ni renouveler le certificat HTTPS.

## Connexion à Intervals.icu

Au premier lancement, le site te demande :

- ton **ID athlète** (il commence par `i`, par exemple `i123456`) ;
- ta **clé API**.

Tu trouves les deux sur [intervals.icu/settings](https://intervals.icu/settings), tout en bas, section **Developer Settings**
(clique sur *Generate* si tu n'as pas encore de clé). L'API est gratuite, pas besoin d'être Supporter.

### Sécurité

- Ta clé est enregistrée **uniquement dans ton navigateur** et n'est envoyée qu'à `intervals.icu`.
- Décoche « Mémoriser sur cet appareil » pour qu'elle soit oubliée à la fermeture de l'onglet.
- Elle donne accès à tout ton compte Intervals : ne te connecte pas sur un appareil partagé. En cas de doute, régénère-la dans Intervals (l'ancienne cesse de fonctionner).
- « Déconnexion » efface la clé de l'appareil.

## Tester en local

Les modules JavaScript ne s'ouvrent pas en double-cliquant sur `index.html` : lance un petit serveur.

```bash
python3 -m http.server 8000
```

Puis ouvre <http://localhost:8000> (ou <http://localhost:8000/#demo> pour la démo).

## Structure

```
index.html            page unique
css/style.css         styles (thème sombre, vert acide)
css/fonts.css         déclaration des polices hébergées
fonts/                polices Archivo et JetBrains Mono (licence SIL OFL)
vendor/leaflet/       librairie de carte Leaflet 1.9.4 (licence BSD 2-Clause)
js/api.js             appels à l'API Intervals.icu
js/app.js             calculs et affichage
js/charts.js          graphiques SVG
js/demo.js            données fictives du mode démo
js/util.js            formats de date, d'allure, etc.
sw.js, manifest…      appli installable (PWA)
.github/workflows/    déploiement automatique sur GitHub Pages
```

## Bon à savoir

- Sont prises en compte les activités de type **Run**, **TrailRun** et **VirtualRun** (tapis) des 400 derniers jours.
- Les activités importées dans Intervals **depuis Strava** ne sont pas lisibles via l'API (règle imposée par Strava). Ce n'est pas un souci si ta Garmin est reliée directement à Intervals.
- Les records viennent des courbes d'allure d'Intervals (meilleur effort mesuré sur la distance, même au milieu d'une sortie plus longue).
- Les prédictions utilisent la formule de Riegel à partir de ton meilleur 10 km (ou 5 km) des 12 derniers mois.

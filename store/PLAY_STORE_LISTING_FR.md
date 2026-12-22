# Dossier de publication Google Play Store — CastFlowJT

Tous les textes et réglages ci-dessous sont prêts à copier-coller dans **Google Play Console** (`https://play.google.com/console`).

## 1. Identité de l’application
- **Nom (30 car. max) :** `CastFlowJT — Studio de Direct`
- **Identifiant du paquet (`applicationId`) :** `com.castflow.studio`
- **Version initiale :** `1.0.0` (targetSdk **35**)
- **Catégorie :** Lecteurs et éditeurs vidéo *(ou Outils)*
- **E-mail de contact obligatoire :** `josuetsheleka@gmail.com`
- **URL de la politique de confidentialité :** `https://VOTRE-DOMAINE/privacy.html` *(fichier déjà prêt dans `public/privacy.html`)*

## 2. Descriptions prêtes à coller
### Description courte (80 car. max)
`Studio de réalisation et direct multiplateforme : caméras, audio, Bible, chat.`

### Description complète
> **CastFlowJT** transforme votre téléphone, tablette ou ordinateur en véritable studio de réalisation et de diffusion en direct, simple, rapide et complet.
>
> **Fonctionnalités principales :**
> - **Mode Studio (Aperçu → Transition → Direct)** : préparez vos scènes et vos titres sans jamais perturber le direct en cours.
> - **Caméras mobiles sans e-mail** : transformez n’importe quel téléphone en caméra sans fil pour une durée illimitée en scannant un simple QR code.
> - **Multi-diffusion par plateforme** : lancez toutes vos plateformes en un clic ou individuellement (YouTube, Facebook, TikTok, Twitch, Kick, X ou RTMP personnalisé) avec compteur qui démarre uniquement en direct.
> - **Mixeur audio complet** : microphone, son système, fichiers MP3/vidéos en aperçu ou en direct, vumètres et filtres audio (EQ, compresseur, noise gate).
> - **Textes, présentations PowerPoint, Bible & Cantiques** : modifiez taille, police et animations, projetez plusieurs versions de la Bible et vos cantiques.
> - **Chat en direct & Duplex** : lisez les messages des internautes en temps réel et affichez-les en bandeau inférieur après validation en aperçu.
> - **Projets portables `.cfjt`** : enregistrez et ouvrez vos projets complets d’une machine à l’autre.
> - **Disposition adaptable** : réorganisez et redimensionnez les panneaux selon la résolution de votre écran.
>
> Contact & support : josuetsheleka@gmail.com

## 3. Réponses Sécurité des données (Data Safety)
- **Collecte de données pour des tiers / publicité :** Non
- **Chiffrement en transit :** Oui (HTTPS / WSS)
- **Création de compte requise :** Non (aucune adresse e-mail demandée pour les caméras mobiles)
- **Stockage des scènes, clés RTMP et projets :** Local sur l’appareil
- **Suppression des données :** Possible à tout moment dans *Paramètres → Réinitialiser* ou en désinstallant l’application

## 4. Secrets GitHub pour signer `.apk` / `.aab` et publier sur Google Play
Créez une seule fois votre clé de signature Android :
```bash
keytool -genkey -v -keystore castflowjt-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias castflowjt
base64 -w 0 castflowjt-release.jks > keystore_base64.txt
```
*(Conservez précieusement `castflowjt-release.jks` et vos mots de passe !)*

Ajoutez ensuite ces secrets dans **GitHub → Settings → Secrets and variables → Actions** :
1. `ANDROID_KEYSTORE_BASE64` : contenu du fichier `keystore_base64.txt`
2. `ANDROID_KEYSTORE_PASSWORD` : mot de passe du keystore
3. `ANDROID_KEY_ALIAS` : `castflowjt`
4. `ANDROID_KEY_PASSWORD` : mot de passe de la clé
5. *(Optionnel — publication automatique sur Google Play)* `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` : fichier JSON du compte de service Google Play Console

## 5. Checklist avant mise en ligne Play Store
- [ ] Créer le compte développeur Google Play Console (frais uniques 25 $ USD)
- [ ] Créer une fiche avec l’identifiant **`com.castflow.studio`**
- [ ] Importer le premier bundle **`CastFlowJT-PlayStore-1.0.0.aab`** dans **Tests internes**
- [ ] Renseigner l’URL publique de **`/privacy.html`**
- [ ] Ajouter 2 à 4 captures d’écran téléphone + l’icône `public/pwa-512x512.png`
- [ ] Pour un nouveau compte personnel Google Play, effectuer le test fermé requis (12 testeurs pendant 14 jours) avant de demander l’accès Production

# Guide de génération et publication — CastFlowJT v1.0.0

Ce dépôt est configuré pour produire automatiquement vos fichiers téléchargeables **Windows (`.exe`)**, **Android (`.apk` direct & `.aab` Google Play)** et **iOS (`.ipa`)**, avec la licence française **`LICENSE.md`** et la politique de confidentialité **`public/privacy.html`**.

## Option 1 — Génération automatique & liens de téléchargement (recommandé)
1. Poussez ce projet sur un dépôt **GitHub**.
2. *(Pour Google Play signé)* Ajoutez les 4 secrets de signature Android indiqués dans **`store/PLAY_STORE_LISTING_FR.md`**.
3. Créez un tag **`v1.0.0`** (ou lancez manuellement **Actions → Build & Publish CastFlowJT → Run workflow**).
4. Téléchargez vos paquets prêts à distribuer depuis **Releases** (si tag `v*`) ou **Actions → Artifacts** :
   - **Windows :** `CastFlowJT-Setup-1.0.0-x64.exe` (installateur avec licence + association `.cfjt`) et `CastFlowJT-Portable-1.0.0-x64.exe` (sans installation)
   - **Android direct :** `CastFlowJT-1.0.0.apk` (signé) ou `CastFlowJT-Test-1.0.0.apk` (test direct)
   - **Google Play Store :** `CastFlowJT-PlayStore-1.0.0.aab` (Android App Bundle targetSdk 35, envoyé automatiquement vers *Tests internes* si `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` est renseigné)
   - **iOS :** `CastFlowJT-unsigned.ipa` (archive à signer sur macOS/Xcode pour App Store / TestFlight)

## Option 2 — Compiler en local sur votre ordinateur

### Windows (`.exe`)
```bash
npm install --legacy-peer-deps
npm run build:exe
```
*(Nécessite `npm install --no-save electron electron-builder` la première fois.)*
Sortie : `release/windows/CastFlowJT-Setup-1.0.0-x64.exe` et `CastFlowJT-Portable-1.0.0-x64.exe`.

### Android (`.apk` & `.aab` Google Play)
Prérequis : **Android Studio** + **Java 21**.
```bash
npm install --legacy-peer-deps
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```
Dans Android Studio : **Build → Generate Signed Bundle / APK** → choisissez **Android App Bundle (.aab)** pour Google Play ou **APK** pour un téléchargement direct.

### iOS (`.ipa`)
Prérequis : **macOS**, **Xcode 15+**, compte **Apple Developer** actif.
```bash
npm install --legacy-peer-deps
npm run build
npm install --no-save @capacitor/core @capacitor/cli @capacitor/ios
npx cap add ios
npx cap sync ios
npx cap open ios
```

## Publication Google Play Store
Consultez **`store/PLAY_STORE_LISTING_FR.md`** : vous y trouverez les descriptions prêtes à copier, les réponses *Sécurité des données*, la commande de création du keystore `.jks` et l’URL de politique de confidentialité **`/privacy.html`**.

Contact support : **josuetsheleka@gmail.com**

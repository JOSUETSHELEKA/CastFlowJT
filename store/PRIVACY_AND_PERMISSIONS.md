# Déclarations de confidentialité et permissions (Stores)

Textes prêts à copier pour les fiches **Google Play Console** (Data Safety), **Apple App Store Connect** et **Microsoft Store**.

## Permissions demandées
- **Caméra (`CAMERA` / `NSCameraUsageDescription`)** : Utilisée uniquement lorsque l’utilisateur active sa caméra locale ou connecte son téléphone comme caméra distante sans e-mail.
- **Microphone (`RECORD_AUDIO` / `NSMicrophoneUsageDescription`)** : Utilisé uniquement pour le mixage audio en direct et l’enregistrement local.
- **Réseau local (`NSLocalNetworkUsageDescription`)** : Permet de connecter les caméras mobiles sur le même Wi-Fi / LAN pour réduire la latence.
- **Capture d’écran (Desktop Windows)** : Utilisée à la demande de l’utilisateur pour intégrer une fenêtre ou un écran à la scène.
- **Empêcher la mise en veille (`WAKE_LOCK`)** : Maintient l’écran et la caméra mobile actifs pendant toute la durée du direct.

## Données collectées & stockage
- **Aucun compte obligatoire** : les caméras mobiles fonctionnent sans adresse e-mail.
- **Stockage local** : les scènes, préférences, paramètres audio et clés RTMP sont conservés localement sur l’appareil (`localStorage`).
- **Médias locaux** : les fichiers MP3, vidéos locales et présentations `.pptx` sont lus et traités sur l’appareil.
- **Aucune vente de données** ni traceur publicitaire.

## Contact support & confidentialité
- **E-mail :** `josuetsheleka@gmail.com`

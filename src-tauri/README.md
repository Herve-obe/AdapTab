# Enveloppes Tauri d'AdapTab

Ce dossier prépare les installeurs natifs décrits en section 13.1 de `docs/SPEC.md`. Il a été écrit
sans pouvoir être compilé : l'environnement de construction n'avait ni les bibliothèques de vue web
de bureau, ni Xcode, ni le SDK Android. **Rien ici n'a été exécuté ni essayé.** L'application web
installable reste le canal de lancement, et le canal mobile si le micro ne fonctionne pas dans une
enveloppe.

## Contenu

| Fichier | Rôle |
| --- | --- |
| `tauri.conf.json` | Configuration Tauri 2 : sert `../dist`, fenêtre unique, politique de sécurité de contenu limitée à l'origine |
| `Cargo.toml`, `build.rs`, `src/` | Coquille Rust minimale, sans commande native |
| `capabilities/default.json` | Aucune permission au-delà du noyau |
| `Info.plist`, `Info.ios.plist` | `NSMicrophoneUsageDescription` pour macOS et iOS |
| `android/apply-permissions.mjs` | Ajoute `RECORD_AUDIO` et `MODIFY_AUDIO_SETTINGS` au manifeste Android généré |
| `../.github/workflows/tauri.yml` | Construit les installeurs Windows et macOS et le paquet Android à chaque étiquette `v*` |

## Construire sur un poste

Prérequis : Rust stable, Node 22, et les dépendances système de Tauri 2 pour le système visé.

```bash
npm ci
```

```bash
npx --yes @tauri-apps/cli@2 icon public/icons/icon-1024.png
```

```bash
npx --yes @tauri-apps/cli@2 build
```

Les icônes sont générées dans `src-tauri/icons/` à partir de l'icône validée ; elles ne sont pas
versionnées. Les installeurs ne sont pas signés : Windows et macOS affichent un avertissement au
premier lancement.

## Android

```bash
npx --yes @tauri-apps/cli@2 android init
```

```bash
node src-tauri/android/apply-permissions.mjs
```

```bash
npx --yes @tauri-apps/cli@2 android build --apk
```

Le script ajoute les deux permissions au manifeste. La vue web doit aussi accepter la demande de
micro de la page : dans `RustWebChromeClient.kt` du projet généré, la méthode `onPermissionRequest`
doit accorder `PermissionRequest.RESOURCE_AUDIO_CAPTURE` après avoir obtenu la permission
`RECORD_AUDIO` du système, comme le décrit la
[discussion Tauri 12732](https://github.com/orgs/tauri-apps/discussions/12732). Le script signale si
cette méthode est absente ; il ne modifie pas le fichier Kotlin, faute d'avoir pu vérifier sa forme
dans la version de Tauri utilisée.

## À vérifier au premier essai réel

- Le nom exact du fichier de propriétés iOS pris en compte par Tauri 2 (`Info.ios.plist`).
- L'accès au micro dans la vue web de chaque système (onglet Accordeur).
- Le chargement de la banque de sons et des polices d'alphaTab depuis le protocole de l'enveloppe.
- La version du NDK Android demandée par la version de Tauri installée.

---

**English summary.** This folder prepares the Tauri 2 shells (Windows, macOS, Android, iOS). It was
written without being compiled or run: the build environment had no desktop web view libraries, no
Xcode and no Android SDK. The commands above are the intended procedure; the points listed under
"À vérifier" must be checked at the first real build. The installable web application remains the
launch channel.

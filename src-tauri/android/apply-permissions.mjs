// Adds the microphone permissions to the Android project created by
// "tauri android init" (docs/SPEC.md 13.1): RECORD_AUDIO and
// MODIFY_AUDIO_SETTINGS in the manifest, and the acceptance of the permission
// requests of the web view, as described in the Tauri discussion 12732.
// Prepared without an Android SDK: to be checked at the first real build.

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../gen/android/', import.meta.url).pathname;
if (!existsSync(root)) {
  console.error('src-tauri/gen/android not found: run "npx @tauri-apps/cli@2 android init" first.');
  process.exit(1);
}

const manifestPath = join(root, 'app/src/main/AndroidManifest.xml');
let manifest = readFileSync(manifestPath, 'utf8');
for (const permission of ['RECORD_AUDIO', 'MODIFY_AUDIO_SETTINGS']) {
  const line = `<uses-permission android:name="android.permission.${permission}" />`;
  if (!manifest.includes(line)) manifest = manifest.replace(/(<manifest[^>]*>)/, `$1\n    ${line}`);
}
writeFileSync(manifestPath, manifest);

function find(dir, name) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      const hit = find(path, name);
      if (hit) return hit;
    } else if (entry === name) {
      return path;
    }
  }
  return null;
}

// The generated chrome client must grant the audio capture request of the page.
const client = find(join(root, 'app/src/main'), 'RustWebChromeClient.kt');
if (!client) {
  console.warn('RustWebChromeClient.kt not found: grant the web view permission request by hand (see src-tauri/README.md).');
} else {
  const source = readFileSync(client, 'utf8');
  console.log(
    source.includes('onPermissionRequest')
      ? 'RustWebChromeClient.kt already handles onPermissionRequest: check that it grants RESOURCE_AUDIO_CAPTURE.'
      : 'RustWebChromeClient.kt has no onPermissionRequest: add the override described in src-tauri/README.md.',
  );
}
console.log('Android manifest updated.');

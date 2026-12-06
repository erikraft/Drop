import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import compatibility from '../desktop/runtime-compatibility.cjs';
import windowsMetadata from '../scripts/validate-windows-installer-metadata.cjs';

const packageJson = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const builderConfig = fs.readFileSync(new URL('../electron-builder.yml', import.meta.url), 'utf8');
const desktopMain = fs.readFileSync(new URL('../desktop/main.cjs', import.meta.url), 'utf8');
const packagingWorkflow = fs.readFileSync(new URL('../.github/workflows/packaging-pr-check.yml', import.meta.url), 'utf8');
const releaseWorkflow = fs.readFileSync(new URL('../.github/workflows/desktop-release.yml', import.meta.url), 'utf8');

test('Windows packaging keeps NSIS and adds a separately named portable x64 target', () => {
  assert.match(builderConfig, /win:\s*\n\s*target:\s*\n\s*- nsis\s*\n\s*- portable/);
  assert.match(builderConfig, /^portable:\s*\n\s*artifactName: .*\$\{arch\}-portable\.\$\{ext\}/m);
  assert.match(packageJson.scripts['package:windows'], /electron-builder@26\.18\.0 --win --x64 --publish never/);
  assert.match(packageJson.scripts['package:linux'], /electron-builder@26\.18\.0 --linux deb --x64 --publish never/);
  assert.match(packageJson.scripts['package:windows'], /^npm run validate:windows-installer-metadata &&/);
  assert.doesNotMatch(packageJson.scripts['package:windows'], /--win nsis\b/);
});

test('NSIS metadata is checked before packaging and rejects Unicode corruption sources', () => {
  assert.deepEqual(
    windowsMetadata.validateWindowsInstallerMetadata({
      description: packageJson.description,
      builderConfig
    }),
    {
      description: 'File Sharing by ErikrafT Drop',
      productName: 'ErikrafT Drop',
      shortcutName: 'ErikrafT Drop'
    }
  );

  assert.throws(
    () => windowsMetadata.assertPrintableAscii('PRODUCT_NAME', 'ErikrafT Drop™'),
    /U\+2122/
  );
  assert.throws(
    () => windowsMetadata.assertPrintableAscii('SHORTCUT_NAME', 'ErikrafT Drop�'),
    /U\+FFFD/
  );
});

test('NSIS YAML parsing handles quoted scalars with comments and decodes Unicode escapes', () => {
  const commentedConfig = [
    'productName: "ErikrafT Drop" # trailing product comment',
    'nsis:',
    "  shortcutName: 'ErikrafT Drop' # trailing shortcut comment"
  ].join('\n');

  assert.deepEqual(
    windowsMetadata.validateWindowsInstallerMetadata({
      description: 'File Sharing by ErikrafT Drop',
      builderConfig: commentedConfig
    }),
    {
      description: 'File Sharing by ErikrafT Drop',
      productName: 'ErikrafT Drop',
      shortcutName: 'ErikrafT Drop'
    }
  );

  const escapedProductNameConfig = [
    'productName: "ErikrafT Drop\\u2122" # encoded trademark',
    'nsis:',
    '  shortcutName: "ErikrafT Drop" # trailing comment'
  ].join('\n');

  assert.throws(
    () => windowsMetadata.validateWindowsInstallerMetadata({
      description: 'File Sharing by ErikrafT Drop',
      builderConfig: escapedProductNameConfig
    }),
    /PRODUCT_NAME.*U\+2122/
  );

  const escapedShortcutNameConfig = [
    'productName: "ErikrafT Drop" # trailing comment',
    'nsis:',
    '  shortcutName: "ErikrafT Drop\\u2122" # encoded trademark'
  ].join('\n');

  assert.throws(
    () => windowsMetadata.validateWindowsInstallerMetadata({
      description: 'File Sharing by ErikrafT Drop',
      builderConfig: escapedShortcutNameConfig
    }),
    /SHORTCUT_NAME.*U\+2122/
  );
});

test('NSIS metadata stays ASCII while the Debian desktop entry keeps its branded name', () => {
  assert.equal(packageJson.description, 'File Sharing by ErikrafT Drop');
  assert.match(builderConfig, /^productName: ErikrafT Drop$/m);
  assert.match(builderConfig, /^\s*shortcutName: ErikrafT Drop$/m);
  assert.match(builderConfig, /^\s*Name: ErikrafT Drop™$/m);
  assert.match(builderConfig, /^\s*packageName: erikraft-drop$/m);
  assert.match(builderConfig, /^\s*artifactName: erikraft-drop-linux-amd64\.deb$/m);
  assert.equal(packageJson.repository.url, 'https://github.com/erikraft/Drop.git');
});

test('electron-builder cache uses runner.temp only in supported step-level contexts', () => {
  const workflowEnv = packagingWorkflow.split(/^jobs:/m, 1)[0];
  assert.doesNotMatch(workflowEnv, /\$\{\{\s*runner\.temp/);
  assert.match(packagingWorkflow, /ELECTRON_BUILDER_CACHE:\s*\$\{\{\s*runner\.temp\s*\}\}\/electron-builder-cache/);
  assert.match(packagingWorkflow, /path:[\s\S]*?\$\{\{\s*runner\.temp\s*\}\}\/electron-builder-cache/);
});

test('portable Windows startup skips the optional native WinSparkle updater', () => {
  const initializer = desktopMain.match(/function initializeWinSparkle\(\) \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(initializer, 'WinSparkle initializer must remain available for the installer build');
  assert.match(initializer, /process\.env\.PORTABLE_EXECUTABLE_FILE/);
  assert.match(initializer, /process\.platform !== 'win32' \|\| process\.env\.PORTABLE_EXECUTABLE_FILE/);
});

test('Wine and Winlator environments skip the optional native updater', () => {
  const initializer = desktopMain.match(/function initializeWinSparkle\(\) \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(initializer, 'WinSparkle initializer must remain available for native Windows builds');
  assert.match(initializer, /isCompatibilityRuntime\(\)/);
  assert.equal(compatibility.isCompatibilityRuntime({ WINEPREFIX: '/compat/prefix' }), true);
  assert.equal(compatibility.isCompatibilityRuntime({ WINELOADERNOEXEC: '1' }), true);
  assert.equal(compatibility.isCompatibilityRuntime({ WINEDLLPATH: '/compat/dlls' }), true);
  assert.equal(compatibility.isCompatibilityRuntime({ ERIKRAFT_DROP_COMPATIBILITY_RUNTIME: '1' }), true);
  assert.equal(compatibility.isCompatibilityRuntime({ ERIKRAFT_DROP_DISABLE_NATIVE_UPDATER: '1' }), true);
  assert.equal(compatibility.isCompatibilityRuntime({}), false);
});

test('PR packaging validation checks both executable variants', () => {
  assert.match(packagingWorkflow, /node --test test\/desktop-portable\.test\.js/);
  assert.match(packagingWorkflow, /\*-win-x64\.exe/);
  assert.match(packagingWorkflow, /\*-win-x64-portable\.exe/);
  assert.match(packagingWorkflow, /Windows NSIS installer was not generated/);
  assert.match(packagingWorkflow, /Windows portable executable was not generated/);
});

test('release signing continues to select the NSIS installer, not the portable executable', () => {
  assert.match(releaseWorkflow, /\*-win-x64\.exe/);
  assert.match(releaseWorkflow, /\*-win-x64-portable\.exe/);
  assert.match(releaseWorkflow, /Generate signed WinSparkle appcast/);
});

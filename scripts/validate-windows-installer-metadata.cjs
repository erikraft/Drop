'use strict';

const fs = require('node:fs');
const path = require('node:path');

function assertPrintableAscii(label, value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(`${label} must be a non-empty string.`);
  }

  const invalidCharacters = [...new Set(
    Array.from(value).filter((character) => {
      const codePoint = character.codePointAt(0);
      return codePoint < 0x20 || codePoint > 0x7e;
    })
  )];

  if (invalidCharacters.length > 0) {
    const details = invalidCharacters
      .map((character) => {
        const codePoint = character.codePointAt(0)
          .toString(16)
          .toUpperCase()
          .padStart(4, '0');
        return `${JSON.stringify(character)} (U+${codePoint})`;
      })
      .join(', ');

    throw new Error(
      `${label} must contain printable ASCII only; found ${details}. ` +
      'Keep trademark symbols in Linux/web metadata, not Windows installer fields.'
    );
  }

  return value;
}

function readYamlScalar(config, key, indentation) {
  const prefix = `${' '.repeat(indentation)}${key}:`;
  const line = config.split(/\r?\n/).find((entry) => entry.startsWith(prefix));

  if (!line) {
    throw new Error(`Missing "${key}" in electron-builder.yml.`);
  }

  let value = line.slice(prefix.length).trim();

  if (value.startsWith('"') && value.endsWith('"')) {
    value = JSON.parse(value);
  } else if (value.startsWith("'") && value.endsWith("'")) {
    value = value.slice(1, -1).replace(/''/g, "'");
  } else {
    const commentIndex = value.indexOf(' #');
    if (commentIndex !== -1) {
      value = value.slice(0, commentIndex).trim();
    }
  }

  return value;
}

function validateWindowsInstallerMetadata({ description, builderConfig }) {
  if (typeof builderConfig !== 'string' || builderConfig.length === 0) {
    throw new TypeError('electron-builder.yml content must be provided.');
  }

  const productName = readYamlScalar(builderConfig, 'productName', 0);
  const shortcutName = readYamlScalar(builderConfig, 'shortcutName', 2);

  assertPrintableAscii('package.json description (APP_DESCRIPTION)', description);
  assertPrintableAscii('electron-builder.yml productName (PRODUCT_NAME)', productName);
  assertPrintableAscii('electron-builder.yml nsis.shortcutName (SHORTCUT_NAME)', shortcutName);

  return { description, productName, shortcutName };
}

function main() {
  const root = path.resolve(__dirname, '..');
  const packageJson = JSON.parse(
    fs.readFileSync(path.join(root, 'package.json'), 'utf8')
  );
  const builderConfig = fs.readFileSync(
    path.join(root, 'electron-builder.yml'),
    'utf8'
  );

  validateWindowsInstallerMetadata({
    description: packageJson.description,
    builderConfig
  });

  console.log(
    'Windows installer metadata validated: APP_DESCRIPTION, PRODUCT_NAME and SHORTCUT_NAME use printable ASCII.'
  );
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(`Windows installer metadata validation failed: ${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = {
  assertPrintableAscii,
  validateWindowsInstallerMetadata
};

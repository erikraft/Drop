'use strict';

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

function assertPrintableAscii(label, value) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new TypeError(label + ' must be a non-empty string.');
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
        return JSON.stringify(character) + ' (U+' + codePoint + ')';
      })
      .join(', ');

    throw new Error(
      label + ' must contain printable ASCII only; found ' + details + '. ' +
      'Keep trademark symbols in Linux/web metadata, not Windows installer fields.'
    );
  }

  return value;
}

function readYamlProperty(document, propertyPath) {
  let value = document;

  for (const property of propertyPath) {
    if (
      value === null ||
      typeof value !== 'object' ||
      !Object.hasOwn(value, property)
    ) {
      throw new Error(
        'Missing "' + propertyPath.join('.') + '" in electron-builder.yml.'
      );
    }

    value = value[property];
  }

  return value;
}

function validateWindowsInstallerMetadata({ description, builderConfig }) {
  if (typeof builderConfig !== 'string' || builderConfig.length === 0) {
    throw new TypeError('electron-builder.yml content must be provided.');
  }

  const document = yaml.load(builderConfig, { filename: 'electron-builder.yml' });
  if (document === null || typeof document !== 'object' || Array.isArray(document)) {
    throw new TypeError('electron-builder.yml must contain a YAML mapping.');
  }

  const productName = readYamlProperty(document, ['productName']);
  const shortcutName = readYamlProperty(document, ['nsis', 'shortcutName']);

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
    console.error('Windows installer metadata validation failed: ' + error.message);
    process.exitCode = 1;
  }
}

module.exports = {
  assertPrintableAscii,
  validateWindowsInstallerMetadata
};

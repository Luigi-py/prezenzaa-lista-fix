const fs = require('fs');
const path = require('path');

const packageJsonPath = path.join(__dirname, '..', 'package.json');
const packageJson = require(packageJsonPath);

const currentVersion = packageJson.version;
// Handle semantic versioning more robustly (e.g. 1.1.1-2026.3)
// We'll strip prerelease tags for the increment logic if needed, or just bump patch
let [major, minor, patch] = currentVersion.split('-')[0].split('.').map(Number);

// Increment patch
patch = (patch || 0) + 1;
const newVersion = `${major}.${minor}.${patch}`;

console.log(`Bumping version from ${currentVersion} to ${newVersion}`);

packageJson.version = newVersion;

fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));

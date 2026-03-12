const fs = require('fs');
const path = require('path');

// Ler package.json
const packagePath = path.join(__dirname, '../package.json');
const pkg = require(packagePath);

// Incrementar versão (patch)
const versionParts = pkg.version.split('.').map(Number);
versionParts[2]++;
const newVersion = versionParts.join('.');

console.log(`Current version: ${pkg.version}`);
console.log(`New version: ${newVersion}`);

// Atualizar package.json
pkg.version = newVersion;
fs.writeFileSync(packagePath, JSON.stringify(pkg, null, 2) + '\n');

// Atualizar CHANGELOG.md (Template)
const changelogPath = path.join(__dirname, '../CHANGELOG.md');
let changelog = fs.readFileSync(changelogPath, 'utf8');

const today = new Date().toISOString().split('T')[0];
const newEntry = `
## [${newVersion}] - ${today}

### Added
- 

### Fixed
- 

### Changed
- 
`;

// Inserir após o título principal
changelog = changelog.replace('# Changelog', '# Changelog' + newEntry);
fs.writeFileSync(changelogPath, changelog);

console.log(`✅ Version bumped to ${newVersion} and CHANGELOG.md updated.`);

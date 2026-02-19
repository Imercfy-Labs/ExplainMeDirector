const fs = require('fs');
const path = require('path');

const repoRoot = path.join(__dirname, '..');
const src = path.join(repoRoot, 'packages', 'shared');
const dest = path.join(repoRoot, 'apps', 'functions', 'shared');

fs.cpSync(src, dest, { recursive: true });

// Remove prepare script so Cloud Build does not run tsc (shared is already built)
const pkgPath = path.join(dest, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
if (pkg.scripts && pkg.scripts.prepare) {
  delete pkg.scripts.prepare;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
}

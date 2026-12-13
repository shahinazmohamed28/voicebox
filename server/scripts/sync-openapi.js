// Keeps server/docs/openapi.yaml identical to docs/openapi.yaml.
//
// The API serves Swagger UI from the OpenAPI file, but a host that deploys only
// the server/ directory (Vercel) never ships the repository's docs/ folder. So
// the spec is copied inside server/ and the API reads whichever copy it finds.
// Run this after editing docs/openapi.yaml; CI fails when the two differ.
const fs = require('fs');
const path = require('path');

const from = path.join(__dirname, '..', '..', 'docs', 'openapi.yaml');
const to = path.join(__dirname, '..', 'docs', 'openapi.yaml');

fs.mkdirSync(path.dirname(to), { recursive: true });
fs.copyFileSync(from, to);
console.log(`copied ${path.relative(process.cwd(), from)} -> ${path.relative(process.cwd(), to)}`);

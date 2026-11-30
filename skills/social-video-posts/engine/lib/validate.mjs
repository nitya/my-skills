// JSON Schema validation with readable errors (Ajv, installed with the engine).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { SCHEMAS, SKILL } from './paths.mjs';

const require = createRequire(import.meta.url);
const FILES = { post: join(SCHEMAS, 'post.schema.json'), config: join(SCHEMAS, 'config.schema.json'), theme: join(SKILL, 'themes', 'theme.schema.json') };
let ajv; const compiled = {};

function validator(kind) {
  if (!ajv) {
    let Ajv;
    try { Ajv = require('ajv'); Ajv = Ajv.default || Ajv; } catch { return null; }
    ajv = new Ajv({ allErrors: true, strict: false, allowUnionTypes: true });
  }
  compiled[kind] ??= ajv.compile(JSON.parse(readFileSync(FILES[kind], 'utf8')));
  return compiled[kind];
}

export class ValidationError extends Error {}

export function validate(kind, data, label) {
  const check = validator(kind);
  if (!check) return true; // Ajv missing: `doctor` reports it; rendering still works.
  if (check(data)) return true;
  const lines = check.errors.slice(0, 12).map((e) => {
    const where = e.instancePath || '(top level)';
    if (e.keyword === 'additionalProperties') return `  ${where}: unknown property "${e.params.additionalProperty}"`;
    if (e.keyword === 'enum') return `  ${where}: must be one of ${e.params.allowedValues.join(', ')}`;
    return `  ${where}: ${e.message}`;
  });
  throw new ValidationError(`${label} is not valid:\n${[...new Set(lines)].join('\n')}`);
}

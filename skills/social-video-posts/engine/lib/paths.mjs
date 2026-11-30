import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ENGINE = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SKILL = join(ENGINE, '..');
export const TEMPLATE = join(ENGINE, 'template');
export const SCHEMAS = join(SKILL, 'schemas');

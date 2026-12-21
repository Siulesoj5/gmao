#!/usr/bin/env node
// Comprueba que el título de un PR sigue Conventional Commits. Lo usa el CI con el título en PR_TITLE.
import { fileURLToPath } from 'node:url';

export const TYPES = ['feat', 'fix', 'refactor', 'perf', 'docs', 'test', 'build', 'ci', 'chore', 'style', 'revert'];
const PATTERN = new RegExp(`^(${TYPES.join('|')})(\\([a-z0-9-]+\\))?!?: \\S.*$`);

/** `true` si el título tiene la forma `tipo(ámbito opcional): descripción`. */
export function isConventional(title) {
  return PATTERN.test(title.trim());
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const title = process.env.PR_TITLE ?? '';
  if (!isConventional(title)) {
    console.error(`El título «${title}» no sigue Conventional Commits.`);
    console.error(`Usa «tipo: descripción» o «tipo(ámbito): descripción». Tipos: ${TYPES.join(', ')}.`);
    process.exit(1);
  }
  console.log('Título correcto.');
}

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';
// En production, l'application passe par PostgREST, où pg_safeupdate refuse DELETE et UPDATE sans WHERE
// (incident du 1er janvier 2027 : publication des fiches de l'espace membre Green World).
it('les migrations Green World n’ont pas de DELETE sans WHERE', () => {
  const dossier = join(process.cwd(), 'supabase', 'migrations');
  const fautifs: string[] = [];
  for (const f of readdirSync(dossier).filter(x => /^2027\d+_gw_.*\.sql$/.test(x))) {
    const sql = readFileSync(join(dossier, f), 'utf8').replace(/--[^\n]*/g, '');
    for (const m of sql.matchAll(/\bdelete\s+from\s+[^;]*;/gi)) if (!/\bwhere\b/i.test(m[0])) fautifs.push(`${f} : ${m[0]}`);
  }
  expect(fautifs).toEqual([]);
});

import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {writeFileSync} from 'node:fs';import {releaseEnvironment} from '../shared/site.mjs';
const env=releaseEnvironment(process.env);
const result=spawnSync(process.execPath,[fileURLToPath(new URL('../node_modules/astro/astro.js',import.meta.url)),'build'],{env,stdio:'inherit'});if(result.error)throw result.error;if(result.status!==0)process.exit(result.status??1);
// Static non-secret version evidence. No additional function, D1 write or external service.
const candidate=env.CF_PAGES_COMMIT_SHA||env.GITHUB_SHA||'';
const commit=/^[0-9a-f]{40}$/i.test(candidate)?candidate.toLowerCase():null;
writeFileSync(new URL('../dist/release.json',import.meta.url),JSON.stringify({commit,indexable:env.PUBLIC_RELEASE_INDEX==='true'})+'\n');

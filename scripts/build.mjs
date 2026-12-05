import {spawnSync} from 'node:child_process';import {fileURLToPath} from 'node:url';import {releaseEnvironment} from '../shared/site.mjs';
const result=spawnSync(process.execPath,[fileURLToPath(new URL('../node_modules/astro/astro.js',import.meta.url)),'build'],{env:releaseEnvironment(process.env),stdio:'inherit'});if(result.error)throw result.error;process.exit(result.status??1);

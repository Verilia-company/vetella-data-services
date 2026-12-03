import {writeFile} from 'node:fs/promises';
const development=process.env.WORKSPACE_ENV==='development';
await writeFile(new URL('../public/assets/neon-environment.js',import.meta.url),'export const developmentBranch='+development+';\n');

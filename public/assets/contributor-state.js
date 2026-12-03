// Views read the server snapshot. On the server, each request supplies an isolated context.
let context = {user:null, data:{}};
let resolveContext = () => context;
export const configureContext = resolve => { resolveContext = resolve; };
export const hydrate = snapshot => { context = snapshot; };
export const getSession = () => resolveContext().user;
export const readLocal = (key,fallback) => resolveContext().data[key] ?? fallback;
export function writeLocal(key,value) { resolveContext().data[key] = value; }
export function progressKey() { return 'vetella-academy-progress-v1'+(getSession()?.email ? ':'+getSession().email : ''); }

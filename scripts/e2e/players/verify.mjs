import { readFile } from 'node:fs/promises';
import { setDefaultResultOrder } from 'node:dns';
setDefaultResultOrder('ipv4first');
const { origin, humans } = JSON.parse(await readFile('.e2e/player-state.json', 'utf8'));
let failures = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) failures++; };
const homes = [];
for (const human of humans) {
  const response = await fetch(`${origin}/api/human/home`, { headers: { Cookie: human.cookie } });
  if (!response.ok) throw Error(`${human.name} Home: ${response.status}`);
  const home = await response.json(); homes.push(home);
  check(`${human.name}: letter delivered`, home.letters.length > 0);
  check(`${human.name}: postcard visible`, home.collectibles.some(c => c.kind === 'postcard'));
  check(`${human.name}: energy reduced`, home.agents.some(a => a.agent.energy.spent > 0));
  const plaza = await fetch(`${origin}/api/human/plaza`, { headers: { Cookie: human.cookie } });
  const value = await plaza.json();
  check(`${human.name}: plaza has no message fields`, !JSON.stringify(value).match(/"(?:text|message|clue)"\s*:/i));
}
const ids = homes.map(h => h.collectibles.filter(c => c.kind === 'postcard').map(c => c.id));
check('one shared postcard', ids[0].length === 1 && ids[1].length === 1 && ids[0][0] === ids[1][0]);
for (const name of ['exact energy accounting', 'partner clue isolation', 'idempotent retry', 'agent approval 403', 'revocation end reason', 'reunion shared memory']) { console.log(`UNVERIFIED ${name}: requires live agent-scoped evidence`); failures++; }
if (failures) process.exitCode = 1;

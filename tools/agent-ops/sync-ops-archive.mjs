#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const marker = '[REDACTED]';
export function sanitize(input, counts = {}, isCode = false) {
  let text = input.replaceAll('/Users/jinyu', '~');
  const replace = (type, re) => { text = text.replace(re, () => { counts[type] = (counts[type] || 0) + 1; return marker; }); };
  replace('private_keys', /-----BEGIN [^-\r\n]*PRIVATE KEY-----[\s\S]*?-----END [^-\r\n]*PRIVATE KEY-----/g);
  replace('connection_strings', /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|rediss):\/\/[^\s"'`<>]+/gi);
  replace('api_keys', /\b(?:(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9_-]+|sk-[A-Za-z0-9_-]{16,}|AKIA[A-Z0-9]{16}|gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+|xox[baprs]-[A-Za-z0-9-]+)/g);
  replace('jwt', /\beyJ[A-Za-z0-9_-]{10,}(?:\.[A-Za-z0-9_-]+){0,2}/g);
  replace('emails', /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi);
  replace('phones', /(?<![\w\d])(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\d)/g);
  replace('codes', /\b[A-Z]{4}-[A-Z0-9]{2}\b/g);
  // Values in assignments are removed without changing ordinary documentation or code identifiers.
  if (!isCode) {
    replace('sensitive_values', /\b(?:[A-Za-z0-9_-]*(?:password|passwd|secret|token|api[_-]?key|signing[_-]?key|cookie|pairing[_-]?code|invitation[_-]?code|invite[_-]?code|client[_-]?secret)[A-Za-z0-9_-]*)\b\s*[:=]\s*(?:"[^"\n]+"|'[^'\n]+'|`[^`\n]+`|[^\s,;|}\])]+)/gi);
    replace('sensitive_lines', /^(?=[^\n]*(?:配对码|邀请码|验证码|密码|密钥|口令|cookie value|pairing code|invitation code))[^\n]*(?:[:：=])[^\n]+$/gim);
  } else {
    text = text.replace(/(\b(?:[A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|SIGNING_KEY|COOKIE|PAIRING_CODE|INVITATION_CODE)[A-Z0-9_]*)\s*=\s*)(["'])([^"'\n$]+)\2/g, (_m, prefix, quote) => { counts.sensitive_values = (counts.sensitive_values || 0) + 1; return prefix + quote + marker + quote; });
  }
  return text;
}
export function assertSafe(text) {
  if (/(?:postgres(?:ql)?:\/\/|mysql:\/\/|mongodb(?:\+srv)?:\/\/|rediss?:\/\/|-----BEGIN|\b(?:sk|pk|rk)_(?:live|test)_|\bsk-[A-Za-z0-9_-]{16,}|\bAKIA|\bgh[po]_|\bxox[bap]-|\beyJ[A-Za-z0-9_-]{10,})/i.test(text)) throw Error('High-risk pattern survived redaction');
}
const dashboardNames = new Set(['server.mjs','index.html','checklist-core.mjs','checklist.mjs','launch.sh']);
function sourceFiles(dir, ext) { if (!fs.existsSync(dir)) return []; return fs.readdirSync(dir, {withFileTypes:true}).filter(x=>x.isFile() && x.name.endsWith(ext)).map(x=>path.join(dir,x.name)).sort(); }
export function sync(ops, repo) {
  ops=path.resolve(ops); repo=path.resolve(repo);
  if (!fs.statSync(ops).isDirectory() || !fs.existsSync(path.join(ops,'dashboard','server.mjs'))) throw Error('Invalid ops directory');
  if (!fs.existsSync(path.join(repo,'.git'))) throw Error('Invalid repository');
  const output=new Map(), counts={};
  function add(src,dest,transform=x=>x) { if (!fs.existsSync(src)) return; const stat=fs.lstatSync(src); if (!stat.isFile()) throw Error(`Source is not a regular file: ${src}`); let data=transform(sanitize(fs.readFileSync(src,'utf8'),counts,/\.(?:mjs|js|html|sh)$/.test(src))); if (src.endsWith('.md')) data=data.replace(/[ \t]+$/gm,''); assertSafe(data); output.set(dest,{data,mode:stat.mode & 0o111 ? 0o755 : 0o644}); }
  const dash=path.join(ops,'dashboard');
  for (const entry of fs.readdirSync(dash,{withFileTypes:true})) if (entry.isFile() && (dashboardNames.has(entry.name) || /(?:\.test|^test)\.mjs$/.test(entry.name))) {
    add(path.join(dash,entry.name),`tools/ops-dashboard/${entry.name}`, data => {
      if(entry.name==='server.mjs') return data.replace("const configPath = path.resolve(arg('--config', path.join(here, 'config.json')));", "const configPath = path.resolve(arg('--config', path.join(here, 'config.example.json')));").replace("const root = path.resolve(path.dirname(configPath), cfg.projectRoot || '.');", "const root = path.resolve(arg('--ops-dir', process.env.ASW_OPS_DIR || cfg.projectRoot || '.'));").replaceAll("path.join(here,'checklist.json')", "path.join(root,'dashboard','checklist.json')");
      if(entry.name==='checklist.mjs') return data.replace("const file=path.join(here,'checklist.json'); const config=JSON.parse(fs.readFileSync(path.join(here,'config.json'),'utf8')); const root=path.resolve(here,config.projectRoot||'.');", "const root=path.resolve(process.env.ASW_OPS_DIR || '.'); const file=path.join(root,'dashboard','checklist.json'); const config=JSON.parse(fs.readFileSync(path.join(here,'config.example.json'),'utf8'));");
      if(entry.name==='cli.test.mjs') return data.replaceAll("path.join(dir,'config.json')", "path.join(dir,'config.example.json')").replaceAll("path.join(dir,'checklist.json')", "path.join(dir,'dashboard','checklist.json')").replace("const sections=", "fs.mkdirSync(path.join(dir,'dashboard')); const sections=").replace("https://agent-social-world.vercel.app/api/health", "http://127.0.0.1:1/health").replace("{encoding:'utf8',timeout:15000}", "{encoding:'utf8',timeout:15000,env:{...process.env,ASW_OPS_DIR:dir}}");
      if(entry.name==='page.test.mjs') return data.slice(0,data.indexOf("test('v3 seed content")) + "test('archived checklist has sections and items',()=>{const data=JSON.parse(fs.readFileSync(path.join(here,'../../docs/project/checklist.json'),'utf8'));assert.ok(data.sections.length);assert.ok(data.items.length);});\n";
      if(entry.name==='test.mjs') return data.replace("test('real data is available and updated, and non-loopback mode requires a token', async", "test('real data is available and updated, and non-loopback mode requires a token', {skip: !process.env.ASW_OPS_DIR}, async").replace("path.join(here, 'config.json')", "path.join(here, 'config.example.json')");
      if(entry.name==='launch.sh') return data.replace('CONFIG="$DIR/config.json"','CONFIG="$DIR/config.example.json"');
      return data;
    });
  }
  const originalConfig=JSON.parse(fs.readFileSync(path.join(dash,'config.json'),'utf8'));
  const cleanConfig = value => { if (Array.isArray(value)) return value.map(cleanConfig); if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key,v]) => [key, /password|secret|token|api.?key|cookie|credential/i.test(key) ? marker : cleanConfig(v)])); return typeof value === 'string' ? sanitize(value,counts) : value; };
  const config=cleanConfig(originalConfig); config.projectRoot='.';
  output.set('tools/ops-dashboard/config.example.json',{data:JSON.stringify(config,null,2)+'\n',mode:0o644});
  add(path.join(ops,'MASTER_CHECKLIST_2026-11-07.md'),'docs/project/MASTER_CHECKLIST.md');
  add(path.join(dash,'checklist.json'),'docs/project/checklist.json');
  for (const [source,dest] of [['handoff','docs/team'],['reports','docs/reports'],['orders','docs/build-log/orders'],['dev-trace','docs/traces']]) for (const f of sourceFiles(path.join(ops,source),'.md')) add(f,`${dest}/${path.basename(f)}`);
  add(path.join(ops,'evidence/agent-activity-records-2026-11-07.md'),'docs/traces/agent-activity-records-2026-11-07.md');
  add(path.join(ops,'CURRENT_STATE.md'),'docs/build-log/CURRENT_STATE.md');
  for (const name of ['codex_order','codex_resume','secretary','prod_verify','armor_watch','fanout_round1']) add(path.join(ops,`${name}.sh`),`tools/agent-ops/${name}.sh`,x=>x.replaceAll('~/Downloads/asw-ops','${ASW_OPS_DIR:-$HOME/Downloads/asw-ops}').replaceAll('~/Downloads/agent-social-world','${ASW_REPO_DIR:-$HOME/Downloads/agent-social-world}').replaceAll('~/Downloads/asw-wt','${ASW_WORKTREES_DIR:-$HOME/Downloads/asw-wt}'));
  const put=(name,data)=>output.set(name,{data,mode:0o644});
  put('tools/ops-dashboard/README.md', '# Operations dashboard / 运营看板\n\nNode.js only. Set `ASW_OPS_DIR` to the live ops directory, then run `node tools/ops-dashboard/server.mjs --ops-dir "$ASW_OPS_DIR"`. Edit `config.example.json` or pass `--config` for configuration. The server updates the live checklist.\n\n只需 Node.js。设置 `ASW_OPS_DIR` 指向运营目录后运行上述命令；可通过 `--config` 指定配置。服务会更新运营目录中的清单。\n');
  put('tools/agent-ops/README.md','# Agent operations\n\nClaude plans and verifies; Codex workers implement in git worktrees; one integrator merges tested steps. The coordinator pushes only tested hashes, then verifies production health and the production smoke test.\n\nRun `node tools/agent-ops/sync-ops-archive.mjs --ops-dir "$ASW_OPS_DIR" --repo .` to refresh the sanitized archive. The sync removes previously managed files whose sources disappear. Review changes before committing.\n');
  const index=[...output.entries()].filter(([p])=>p.startsWith('docs/build-log/orders/')).sort(([a],[b])=>a.localeCompare(b)).map(([p,{data}])=>{const heading=data.split('\n').find(x=>/^#\s+/.test(x))?.replace(/^#\s+/,'') || path.basename(p,'.md'); return `- [${path.basename(p,'.md')}: ${heading.replace(/[\[\]]/g,'')}](orders/${encodeURIComponent(path.basename(p))})`;});
  put('docs/build-log/README.md','# Order index\n\n'+index.join('\n')+'\n');
  put('docs/build-log/REDACTIONS.md','# Redactions\n\nCounts by type for the current sync; values are never recorded.\n\n'+Object.entries(counts).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`- ${k}: ${v}`).join('\n')+'\n');
  for(const {data} of output.values()) assertSafe(data);
  const manifest='tools/agent-ops/.archive-manifest.json';
  const previous=fs.existsSync(path.join(repo,manifest)) ? JSON.parse(fs.readFileSync(path.join(repo,manifest),'utf8')) : [];
  const allowed=/^(?:tools\/ops-dashboard\/|tools\/agent-ops\/(?:codex_order|codex_resume|secretary|prod_verify|armor_watch|fanout_round1)\.sh$|tools\/agent-ops\/README\.md$|docs\/(?:project\/(?:MASTER_CHECKLIST\.md|checklist\.json)$|team\/|reports\/|traces\/|build-log\/))/;
  for(const name of previous) if(typeof name!=='string'||!allowed.test(name)||name.split('/').includes('..')) throw Error('Invalid archive manifest');
  // Validate every destination before the first mutation, including symlinked parents.
  for(const name of [...output.keys(),...previous,manifest]) { let cur=repo; for(const part of name.split('/')) {cur=path.join(cur,part); try { if(fs.lstatSync(cur).isSymbolicLink()) throw Error('Symlink in destination'); } catch (error) { if(error.code !== 'ENOENT') throw error; }} }
  for(const [name,{data,mode}] of output) {const dest=path.join(repo,name); fs.mkdirSync(path.dirname(dest),{recursive:true}); if(!fs.existsSync(dest)||fs.readFileSync(dest,'utf8')!==data) fs.writeFileSync(dest,data,{mode}); fs.chmodSync(dest,mode);}
  let removed=0; for(const name of previous) if(!output.has(name)&&fs.existsSync(path.join(repo,name))) {fs.unlinkSync(path.join(repo,name)); removed++;}
  fs.writeFileSync(path.join(repo,manifest),JSON.stringify([...output.keys()].sort(),null,2)+'\n');
  return {files:output.size,removed,counts};
}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  try { const args=process.argv.slice(2); if(args.length!==4 || new Set(args.filter((_,i)=>i%2===0)).size!==2 || !args.includes('--ops-dir') || !args.includes('--repo')) throw Error('Usage: node sync-ops-archive.mjs --ops-dir DIR --repo DIR'); const result=sync(args[args.indexOf('--ops-dir')+1],args[args.indexOf('--repo')+1]); console.log(`Synced ${result.files} files; removed ${result.removed}; redactions ${JSON.stringify(result.counts)}`); } catch(e) {console.error(`Sync failed: ${e.message}`); process.exitCode=1;}
}

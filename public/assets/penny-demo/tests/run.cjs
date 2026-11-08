/* eslint-disable @typescript-eslint/no-require-imports -- Offline Node test runner; excluded from Vitest discovery. */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const C = require('../world.js');
(async () => {
 const results=[];
 for (const name of ['world','excursions','recall-report','physics-destinations','v6','v7','expression','community','rendering','promotion','conversation']) results.push(...(await require('./'+name+'.suite.cjs')(C,assert)).map(r=>({suite:name,...r})));
 const failed=results.filter(r=>r.status!=='passed');
 const report={at:new Date().toISOString(),total:results.length,passed:results.length-failed.length,results};
 if(process.argv.includes('--save'))fs.writeFileSync(path.join(__dirname,'results-conversation.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({total:results.length,passed:results.length-failed.length,failed},null,2));
 if(failed.length)process.exitCode=1;
})();

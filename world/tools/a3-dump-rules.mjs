
import fs from 'fs';
for (const f of process.argv.slice(2)) {
  const j = JSON.parse(fs.readFileSync(f,'utf8'));
  const rules = Array.isArray(j) ? j : (j.rules||[]);
  console.log('=== FILE', f, 'rules', rules.length);
  for (const r of rules) {
    const when = JSON.stringify(r.when ?? null);
    const iff = Array.isArray(r.if) ? r.if.map(c=>c.fact??c.compare??JSON.stringify(c)).join(' && ') : JSON.stringify(r.if);
    console.log('* ' + (r.id||'(noid)') + (r.who?('  who='+r.who):'') + (r.meaning?('  // '+r.meaning):''));
    if (when!=='null') console.log('   when: ' + when.slice(0,400));
    if (iff && iff!=='null') console.log('   if: ' + iff.slice(0,400));
    for (const t of (r.then||[])) {
      let line = JSON.stringify(t.text ?? t.say ?? null);
      if (line === undefined) line = '(undef)';
      const extra = Object.keys(t).filter(k=>!['text','say'].includes(k)).map(k=>k+'='+JSON.stringify(t[k])).join(' ');
      console.log('   > ' + line.slice(0,800) + (extra?('  ['+extra.slice(0,240)+']'):''));
    }
  }
}

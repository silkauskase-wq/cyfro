// Words we don't embroider (hate slurs, extremist codes). Same rules as the shop's cipher page.
const LONG = ['NIGGER','NIGGA','FAGGOT','KIKE','WETBACK','TRANNY','RETARD','RAGHEAD','TOWELHEAD','BEANER','HEILHITLER','SIEGHEIL','WHITEPOWER','KILLALL','HITLER','KKK'];
const SHORT = ['FAG','SPIC','CHINK','GOOK','COON','DYKE','NAZI','RAPE','ISIS','1488'];
function blocked(w) {
  const s = String(w || '').toUpperCase().replace(/0/g,'O').replace(/1/g,'I').replace(/3/g,'E').replace(/4/g,'A').replace(/5/g,'S').replace(/\$/g,'S').replace(/@/g,'A');
  const j = s.replace(/[^A-Z]/g, ''), t = s.split(/[^A-Z0-9]+/);
  return LONG.some(x => j.includes(x)) || t.some(x => SHORT.includes(x)) || String(w).replace(/\s/g, '').includes('1488');
}
module.exports = { blocked };

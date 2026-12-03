// Vollständigkeit: Wann hat der Sammeldienst lückenlos gesammelt?
// runs.json hält die Zeiträume, in denen der Sammeldienst lief ([Beginn, Ende] in Sekunden seit 1970, UTC).
// Zeiträume mit weniger als GAP Lücke gelten als durchgehend.
// Eine Abfahrt ist sicher erfasst, wenn der Dienst von 15 Minuten vor bis 15 Minuten nach ihr lief
// (Tafeln vorher, Abruf der Fahrt alle 5 Minuten). Ein ganzer Betriebstag braucht zusätzlich 90 Minuten danach,
// weil Fahrten, die vor 3 Uhr beginnen, erst danach enden.
import fs from 'node:fs/promises';
export const RUNS='data/runs.json';
const GAP=4*60,PRE=15*60,POST=15*60;
export async function readRuns(){try{const o=JSON.parse(await fs.readFile(RUNS,'utf8'));return o.r||[]}catch(_){return []}}
export async function addRun(a,b){const r=await readRuns();r.push([Math.round(a),Math.round(b)]);r.sort((x,y)=>x[0]-y[0]);
 const m=[];for(const x of r){const z=m[m.length-1];if(z&&x[0]<=z[1]+GAP)z[1]=Math.max(z[1],x[1]);else m.push(x.slice())}
 const lim=b-70*86400;const out=m.filter(x=>x[1]>=lim);await fs.writeFile(RUNS,JSON.stringify({v:2,r:out}));return out}
const P=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
// Berliner Ortszeit (Datum + Stunde) -> Sekunden UTC
export function berlinSec(ymd,h){const [y,m,d]=ymd.split('-').map(Number);let t=Date.UTC(y,m-1,d,h);
 for(let k=0;k<3;k++){const p={};for(const x of P.formatToParts(new Date(t)))p[x.type]=x.value;const loc=Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute);const diff=loc-Date.UTC(y,m-1,d,h);if(!diff)break;t-=diff}return t/1000}
const addDay=(ymd,n)=>new Date(Date.parse(ymd+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
export const covered=(R,S,E)=>R.some(x=>x[0]<=S&&x[1]>=E);
// Stunde h (Soll-Abfahrt, Berliner Zeit) eines Betriebstags; 0 bis 3 Uhr liegen am Kalendertag danach
export const hourDone=(R,bt,h)=>{const s=berlinSec(h<3?addDay(bt,1):bt,h);return covered(R,s-PRE,s+3600+POST)};
// ganzer Betriebstag: 3 Uhr bis 3 Uhr am Folgetag
export const dayDone=(R,bt)=>covered(R,berlinSec(bt,3)-PRE,berlinSec(addDay(bt,1),3)+90*60);

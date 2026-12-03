// Fasst die Tagesdateien der letzten WINDOW Betriebstage zu data/stats.json zusammen:
// je Schlüssel „Haltestelle | Linie | nächster Halt | Stunde der Soll-Abfahrt“ die Verteilung der
// Abfahrtsverspätung in Sekunden (p, Sekunden -> Anzahl). Nur lückenlos erfasste Stunden zählen; hc[h] zählt diese Tage je Stunde.
import fs from 'node:fs/promises';
import {readRuns,hourDone} from './cover.mjs';
const WINDOW=56; // acht Wochen, damit Fahrplanwechsel nach einiger Zeit durchschlagen
export async function build(today,R){R=R||await readRuns();const files=(await fs.readdir('data/daily').catch(()=>[])).filter(f=>/^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().slice(-WINDOW);
 const out={v:3,first:R.length?new Date(R[0][0]*1000).toISOString():null,hc:Array(24).fill(0),gen:new Date().toISOString(),genDay:today||new Date().toISOString().slice(0,10),window:WINDOW,from:null,to:null,days:0,n:0,np:0,trips:0,h:{},p:{}};
 for(const f of files){const d=JSON.parse(await fs.readFile('data/daily/'+f,'utf8'));if(!d.np)continue;const bt=f.slice(0,10);
  const ok=Array.from({length:24},(_,h)=>hourDone(R,bt,h));if(!ok.some(Boolean))continue;ok.forEach((v,h)=>{if(v)out.hc[h]++});
  out.days++;out.trips+=d.trips;if(!out.from)out.from=bt;out.to=bt;
  for(const k in d.p){if(!ok[+k.split('|')[3]])continue;const t=out.p[k]||(out.p[k]={});for(const s in d.p[k]){t[s]=(t[s]||0)+d.p[k][s];out.np+=d.p[k][s]}}}
 await fs.writeFile('data/stats.json',JSON.stringify(out));return `stats.json: ${out.days} Tage, vollständige Stunden ${out.hc.join(',')}, ${out.np} Abfahrten, ${Object.keys(out.p).length} Schlüssel`}
if(import.meta.url===`file://${process.argv[1]}`)console.log(await build());

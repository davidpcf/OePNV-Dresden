// Sammelt die Fahrten von Straßenbahn und S-Bahn Dresden aus der EFA-Schnittstelle des VVO.
// Ein Aufruf läuft RUNMIN Minuten (Standard 14) und arbeitet jede Minute:
//  1. Alle 10 Minuten die Abfahrtstafeln (STATIONS) lesen und neue Fahrten vormerken.
//  2. Fällige Fahrten abrufen: laufende etwa alle 5 Minuten und noch einmal kurz nach ihrem Ende.
//     Die EFA liefert je Halt Soll- und Ist-/Prognosezeit (Straßenbahn auf 6 s genau, S-Bahn in ganzen Minuten).
//     Liegt die Zeit eines Halts vor dem Abruf, gilt sie als Ist-Zeit und wird festgehalten, denn nach dem Ende
//     der Fahrt verschwinden die Echtzeitwerte bald aus der EFA.
//  3. Beendete Fahrten: Abfahrtsverspätung (Ist ab minus Soll ab) je Haltestelle | Linie | nächster Halt | Stunde
//     in data/daily/<Betriebstag>.json, die ganze Fahrt in data/trips/<Betriebstag>.json (30 Tage, für die Simulation).
//  4. Am Ende entstehen data/stats.json (Auswertung über 8 Wochen) und data/trips/index.json.
// Haltezeiten gibt es nicht: Die EFA nennt an jedem Halt dieselbe Zeit für Ankunft und Abfahrt.
import fs from 'node:fs/promises';
import {STATIONS,dm,trip,btOf,rel,berlinHour,stops} from './efa.mjs';
import {build} from './build.mjs';
import {addRun,dayDone,readRuns} from './cover.mjs';
const MIN=60e3,RUNMIN=+(process.env.RUNMIN||14),T0=Date.now();
const STATE='data/state.json',DAILY='data/daily/',TRIPS='data/trips/',KEEP=30;
const readJ=async(f,d)=>{try{return JSON.parse(await fs.readFile(f,'utf8'))}catch(_){return d}};
async function pool(items,n,fn){let i=0;await Promise.all(Array.from({length:n},async()=>{while(i<items.length){const k=i++;await fn(items[k]).catch(e=>console.warn(String(e)))}}))}
const st=await readJ(STATE,{v:2,known:{},open:{},done:{},lastDm:0});
if(st.v!==2)Object.assign(st,{v:2,known:{},open:{},done:{},lastDm:0});
const days={},tdays={};let nFin=0,nFetch=0,nDm=0,errs=0;
async function day(bt){if(!days[bt])days[bt]=await readJ(DAILY+bt+'.json',{v:1,bt,trips:0,n:0,np:0,h:{},p:{}});return days[bt]}
async function tday(bt){if(!tdays[bt])tdays[bt]=await readJ(TRIPS+bt+'.json',{v:1,bt,t:{}});return tdays[bt]}
// 1. Abfahrtstafeln
async function discover(){let ok=0;await pool(STATIONS,4,async id=>{const j=await dm(id);if(!j)return;ok++;nDm++;
  for(const e of j.stopEvents||[]){const t=e.transportation||{},pp=t.properties||{};if(!t.id||pp.tripCode==null)continue;
   const ms=Date.parse(e.departureTimePlanned||e.arrivalTimePlanned||'');if(!ms)continue;const bt=btOf(ms);const k=t.id+'|'+pp.tripCode+'|'+bt;
   if(st.done[k]||st.known[k])continue;st.known[k]={line:t.id,tc:pp.tripCode,stop:id,t:ms,bt,num:t.number,dir:(t.destination&&t.destination.name)||'',next:ms}}});
 if(!ok)throw new Error('Keine Abfahrtstafel erreichbar');st.lastDm=Date.now()}
// 2. Fahrt abrufen und gemessene Zeiten übernehmen
async function fetchOne(k){const q=st.known[k];const now=Date.now();const j=await trip(q.line,q.tc,q.stop,q.t);nFetch++;const S=stops(j);
 if(S.length<2){if(now-q.t>4*60*MIN){finish(k,true)}else q.next=now+10*MIN;return}
 const o=st.open[k]||(st.open[k]={S:S.map(h=>[h[0],h[1],h[2],null,null]),rt:false});
 // Halte über die Haltestellen-ID zuordnen (Umleitungen ändern die Folge selten; dann gilt die neue Folge)
 if(o.S.length!==S.length||o.S.some((h,i)=>h[0]!==S[i][0])){const old=new Map(o.S.map(h=>[h[0],h]));o.S=S.map(h=>{const p=old.get(h[0]);return [h[0],h[1],h[2],p?p[3]:null,p?p[4]:null]})}
 let anyRt=false;
 S.forEach((h,i)=>{const z=o.S[i];z[1]=h[1];z[2]=h[2];if(h[3]!=null||h[4]!=null)anyRt=true;
  if(h[3]!=null&&h[3]<=now)z[3]=h[3];if(h[4]!=null&&h[4]<=now)z[4]=h[4]});
 if(anyRt)o.rt=true;
 const L=S.length,first=S[0][4]??S[0][2],lastP=S[L-1][1]??S[L-1][2],lastE=S[L-1][3]??lastP;
 if(o.S[L-1][3]!=null||(o.rt&&!anyRt&&now>lastP)||now>lastE+30*MIN||now>lastP+3*60*MIN){finish(k);return}
 // nächster Abruf: vor dem Start kurz danach, unterwegs alle 5 Minuten, am Ende eine Minute nach der erwarteten Ankunft
 q.next=now<first?Math.max(now+MIN,first+2*MIN):Math.min(now+5*MIN,Math.max(now+MIN,lastE+MIN))}
async function finishAsync(k){const q=st.known[k],o=st.open[k];delete st.known[k];delete st.open[k];st.done[k]=q.bt;if(!o)return;
 const bt=q.bt,L=o.S.length,line=String(q.num||'');
 (await tday(bt)).t[k]=[line,q.dir,o.S.map(h=>[h[0],rel(h[1],bt),rel(h[2],bt),rel(h[3],bt),rel(h[4],bt)])];
 const D=await day(bt);let add=0;
 for(let i=0;i<L-1;i++){const h=o.S[i];if(h[4]==null||h[2]==null)continue;const v=Math.round((h[4]-h[2])/1000);if(v<-900||v>7200)continue;
  const key=`${h[0]}|${line}|${o.S[i+1][0]}|${berlinHour(h[2])}`;const hh=D.p[key]||(D.p[key]={});hh[v]=(hh[v]||0)+1;D.np++;add++}
 if(add)D.trips++;nFin++}
const fin=[];function finish(k){fin.push(finishAsync(k))}
// Hauptschleife: jede Minute
while(Date.now()-T0<RUNMIN*MIN){const t1=Date.now();
 try{if(t1-st.lastDm>=10*MIN-5000)await discover()}catch(e){errs++;console.warn(String(e))}
 const due=Object.keys(st.known).filter(k=>st.known[k].next<=Date.now());
 await pool(due,6,fetchOne).catch(()=>errs++);await Promise.all(fin.splice(0));
 const w=MIN-(Date.now()-t1);if(Date.now()-T0+w>=RUNMIN*MIN)break;if(w>0)await new Promise(r=>setTimeout(r,w))}
await Promise.all(fin.splice(0));
// speichern
for(const bt in days){await fs.mkdir(DAILY,{recursive:true});await fs.writeFile(DAILY+bt+'.json',JSON.stringify(days[bt]))}
for(const bt in tdays){await fs.mkdir(TRIPS,{recursive:true});await fs.writeFile(TRIPS+bt+'.json',JSON.stringify(tdays[bt]))}
const RUNS=await addRun(T0/1000,Date.now()/1000);
{const lim=new Date(Date.now()-KEEP*864e5).toISOString().slice(0,10);const fl=(await fs.readdir(TRIPS).catch(()=>[])).filter(f=>/^\d{4}-\d\d-\d\d\.json$/.test(f)).sort();const idx=[];
 for(const f of fl){const bt=f.slice(0,10);if(bt<lim){await fs.rm(TRIPS+f);continue}const d=tdays[bt]||await readJ(TRIPS+f,{t:{}});idx.push([bt,Object.keys(d.t).length,dayDone(RUNS,bt)?1:0])}
 if(fl.length)await fs.writeFile(TRIPS+'index.json',JSON.stringify({v:2,gen:new Date().toISOString(),first:RUNS.length?new Date(RUNS[0][0]*1000).toISOString():null,days:idx}))}
{const lim=new Date(Date.now()-3*864e5).toISOString().slice(0,10);for(const k in st.done)if(st.done[k]<lim)delete st.done[k];
 for(const k in st.known)if(Date.now()-st.known[k].t>8*60*MIN){delete st.known[k];delete st.open[k]}}
await fs.writeFile(STATE,JSON.stringify(st));
console.log(`${RUNMIN} min: Tafeln ${nDm}, Abrufe ${nFetch}, beendet ${nFin}, vorgemerkt ${Object.keys(st.known).length}, Fehler ${errs}`);
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin'}).format(new Date());
console.log(await build(today,RUNS));

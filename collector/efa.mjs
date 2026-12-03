// Zugriff auf die EFA-Schnittstelle des VVO (efa.vvo-online.de) und gemeinsame Hilfen
export const EFA='https://efa.vvo-online.de/std3/';
// Abfahrtstafeln: Knotenhaltestellen, Endstellen der Straßenbahn und S-Bahn-Stationen.
// Eine Fahrt wird erfasst, wenn sie auf einer dieser Tafeln erscheint (die Tafeln reichen gut 90 Minuten voraus).
export const STATIONS=[
 // Knoten
 33000037,33000007,33000016,33000205,33000145,33000068,33000090,33000270,33000262,33000048,33000028,33004217,33000115,33000335,33004225,
 33000077,33000295,33000123,33004160,33000173,33000251,33000149,33000030,33000088,33000163,33000280,33000302,33000202,33000824,33000322,
 // Endstellen und Einsetzpunkte
 33000344,33006588,33000338,33000791,33004226,33000183,33000314,33000075,33000585,33000165,33000253,33000101,33000191,33000135,33000275,
 33000523,33004144,33000148,33000098,33000250,33000321,33000127,33000001,33000013,33004215,33000070,
 // S-Bahn
 33000267,33000166,33004210,33004079,33003370,33003598,33000617,33006201,36070228,33001200];
const UA={'User-Agent':'oepnv-dresden-sammeldienst (GitHub Actions)'};
// nur Straßenbahn (Klasse 4) und S-Bahn (Klasse 1)
const EXCL='&excludedMeans=checkbox'+[0,2,3,5,6,7,8,9,10,11].map(m=>'&exclMOT_'+m+'=1').join('');
export async function get(q){for(let k=0;k<3;k++){try{const r=await fetch(EFA+q,{headers:UA,signal:AbortSignal.timeout(25000)});if(r.ok)return await r.json();if(r.status===404)return null}catch(e){}
 await new Promise(r=>setTimeout(r,1500*(k+1)))}throw new Error('EFA nicht erreichbar: '+q.slice(0,80))}
export const dm=id=>get(`XML_DM_REQUEST?outputFormat=rapidJSON&type_dm=stop&name_dm=${id}&mode=direct&useRealtime=1&limit=250${EXCL}`);
const P=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
export function parts(ms){const p={};for(const x of P.formatToParts(new Date(ms)))p[x.type]=x.value;return p}
export const trip=(line,tc,stop,ms)=>{const p=parts(ms);return get(`XML_TRIPSTOPTIMES_REQUEST?outputFormat=rapidJSON&line=${encodeURIComponent(line)}&tripCode=${tc}&stopID=${stop}&date=${p.year}${p.month}${p.day}&time=${p.hour}${p.minute}&tStOTType=all&useRealtime=1`)};
// Betriebstag: 3 Uhr bis 3 Uhr (Berliner Zeit); eine Fahrt gehört zum Tag ihrer ersten Soll-Abfahrt
export function btOf(ms){const p=parts(ms-3*3600e3);return `${p.year}-${p.month}-${p.day}`}
// Sekunden seit 0 Uhr des Betriebstags (nach Mitternacht über 86400)
export function rel(ms,bt){if(ms==null)return null;const p=parts(ms);const dd=Math.round((Date.UTC(+p.year,+p.month-1,+p.day)-Date.UTC(+bt.slice(0,4),+bt.slice(5,7)-1,+bt.slice(8,10)))/864e5);return dd*86400+ +p.hour*3600+ +p.minute*60+ +p.second}
export const berlinHour=ms=>+parts(ms).hour;
const pd=s=>s?Date.parse(s):null;
export const sid=x=>+((x.parent&&x.parent.properties&&x.parent.properties.stopId)||(x.properties&&x.properties.stopId)||0);
// Fahrtverlauf -> Halte [Haltestelle, Soll an, Soll ab, Ist/Prognose an, Ist/Prognose ab] in ms;
// mehrere Bahnsteige derselben Haltestelle direkt hintereinander werden zu einem Halt zusammengefasst
// Die 10 und die 12 gehen an der Ludwig-Hartmann-Straße ineinander über. Die EFA liefert die Fahrt dann bis zum Ende der
// Folgelinie mit, obwohl die Folgelinie eine eigene Fahrt ist. Deshalb endet die Fahrt dort, wo sich das Fahrtziel am Halt ändert.
export function cutThrough(l,seq){if((l!=='10'&&l!=='12')||!seq.length)return seq;const dt=x=>x&&x.properties&&x.properties.DestinationText;const d0=dt(seq[0]);
 const c=seq.findIndex(x=>dt(x)&&dt(x)!==d0);return c>0?seq.slice(0,c+1):seq}
export function stops(j){const S=[];const seq=cutThrough(String(j&&j.leg&&j.leg.transportation&&j.leg.transportation.number||''),(j&&j.leg&&j.leg.stopSequence)||[]);for(const x of seq){const id=sid(x);if(!id)continue;
  const h=[id,pd(x.arrivalTimePlanned),pd(x.departureTimePlanned),pd(x.arrivalTimeEstimated),pd(x.departureTimeEstimated)];
  const z=S[S.length-1];if(z&&z[0]===id){z[2]=h[2]??z[2];z[4]=h[4]??z[4];continue}S.push(h)}
 return S}

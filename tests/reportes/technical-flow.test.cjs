const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../../dolibarr/starbuckskpi/portal');
function boot(page){
  const c=vm.createContext({URL,URLSearchParams,location:new URL('http://localhost/reportes.php?area=ti'),history:{replaceState(){}},document:{querySelectorAll:()=>[]},SB_BOOTSTRAP:{area:'ti',page,
    meta:{today:'2026-10-30',cutoff:'2026-10-23',periods:['2026-01','2026-10']},payload:{periods:['2025-12','2026-01'],latestPeriods:{payments:'2026-01',tickets:'2026-10',consistency:'2026-10'},availability:{emails:0,notifications:0}}}});c.window=c;
  for(const f of ['ti/js/config.js','portal.js'])vm.runInContext(fs.readFileSync(path.join(root,f),'utf8'),c);
  return c;
}
test('Technical navigation defaults to source activity and hides only empty integration pages',()=>{
  const c=boot('payments');assert.equal(c.SB.config.defaultPeriod,'2026-01');
  assert.deepEqual(Array.from(c.SB.config.pages,p=>p.id),['tickets','payments','consistency','health','disponibilidad']); // disponibilidad: reporte 3.7.5.2 del dashboard de 24
  assert.ok(c.SB.config.periods.includes('2025-12'));assert.equal(c.SB.periodDays('2026-10'),31);
  assert.ok(c.SB.config.environments.some(e=>e.id==='academic'));
  assert.ok(boot('email').SB.config.pages.some(p=>p.id==='email'),'Bookmarked integration page remains accessible');
});

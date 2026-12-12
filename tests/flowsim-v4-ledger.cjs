const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');

(async()=>{
 for(const filename of ['FlowSimV4.html','flow-stages.html']){
 const source=fs.readFileSync(path.join(__dirname,'..',filename),'utf8');
 const dom=new JSDOM(source,{runScripts:'dangerously'}),w=dom.window,d=w.document,$=id=>d.getElementById(id),F=w.FlowSimV4;
 const set=(key,value)=>{$(key).value=value;$(key).dispatchEvent(new w.Event('input',{bubbles:true}));};
 const input=key=>$('ledger-column-'+key),columns=()=>Array.from($('ledgerHead').querySelectorAll('th'),th=>th.dataset.column);
 let blob;w.URL.createObjectURL=value=>(blob=value,'blob:test');w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=()=>{};w.print=()=>{};
 const csv=async()=>{$('csv').click();return new Promise(resolve=>{const reader=new w.FileReader();reader.onload=()=>resolve(reader.result.replace(/"Generated","[^"\r\n]*"/,'"Generated","TIME"'));reader.readAsText(blob);});};
 function aligned(keys){assert.deepEqual(columns(),keys);for(const row of $('ledgerBody').rows){assert.equal(row.cells.length,keys.length);assert.deepEqual(Array.from(row.cells,td=>td.dataset.column),keys);}}
 try{
  const keys=Array.from(F.columns,c=>c[0]),defaultKeys=keys.filter(k=>k!=='monthlyRoe'),engineColumns=JSON.stringify(F.columns),engineResult=JSON.stringify(F.simulate()),fullCsv=await csv();
  $('pdf').click();const printData=Array.from($('printReport').querySelectorAll('.print-section'),el=>el.innerHTML);
  assert($('columnPicker').hidden);assert.equal($('columnsToggle').getAttribute('aria-expanded'),'false');
  assert.equal($('columnsToggle').getAttribute('aria-controls'),'columnPicker');
  assert.equal($('columnOptions').querySelectorAll('input[type=checkbox]').length,keys.length);
  for(const key of keys){assert.equal(input(key).labels.length,1);assert.equal(input(key).checked,defaultKeys.includes(key));}
  assert(input('month').disabled);aligned(defaultKeys);
  $('columnsToggle').click();assert(!$('columnPicker').hidden);assert.equal($('columnsToggle').getAttribute('aria-expanded'),'true');
  input('cash').focus();input('cash').click();assert.equal(d.activeElement,input('cash'));aligned(defaultKeys.filter(k=>k!=='cash'));
  assert.equal($('columnCount').textContent,(defaultKeys.length-1)+' / '+keys.length);assert.match($('columnStatus').textContent,new RegExp((defaultKeys.length-1)+' of '+keys.length));
  input('cash').click();aligned(defaultKeys);$('columnsAll').click();aligned(keys);
  // Every optional column can be independently hidden, and values stay attached to the right heading.
  for(const key of keys.filter(k=>k!=='month')){input(key).click();assert(!columns().includes(key));input(key).click();aligned(keys);}
  $('columnsNone').click();aligned(['month']);assert.equal($('ledgerBody').rows[0].cells[0].textContent,'1');
  input('financed').click();input('payBills').click();aligned(['month','financed','payBills']);
  assert.equal($('ledgerBody').rows[0].cells[1].textContent,'$2,512.50');assert.equal($('ledgerBody').rows[0].cells[2].textContent,'$987.50');
  $('warningsOnly').click();aligned(['month','financed','payBills']);assert.equal(await csv(),fullCsv,'CSV must be independent of the view and warning filter');
  $('pdf').click();assert.deepEqual(Array.from($('printReport').querySelectorAll('.print-section'),el=>el.innerHTML),printData,'Print must retain all months and all fields');
  assert.equal(JSON.stringify(F.columns),engineColumns);assert.equal(JSON.stringify(F.simulate()),engineResult);
  set('months',1);aligned(['month','financed','payBills']);
  set('months',1.5);assert(!$('error').hidden);assert.equal($('ledgerBody').rows.length,0);input('assets').click();
  $('reset').click();aligned(['month','financed','payBills','assets']);assert.equal($('ledgerBody').rows.length,120);
  input('assets').focus();input('assets').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));assert($('columnPicker').hidden);assert.equal(d.activeElement,$('columnsToggle'));
  for(let n=0;n<3;n++){$('columnsToggle').click();assert(!$('columnPicker').hidden);$('columnsDone').click();assert($('columnPicker').hidden);assert.equal(d.activeElement,$('columnsToggle'));}
  $('columnsToggle').click();$('columnsAll').click();aligned(keys);assert.equal($('columnCount').textContent,keys.length+' / '+keys.length);
  // No matching warning rows still retain the selected headings.
  set('assets',1000000);$('warningsOnly').click();assert.equal($('ledgerBody').rows.length,0);assert(!$('empty').hidden);input('pay').click();assert(!columns().includes('pay'));
  $('reset').click();set('assets',0);set('cash',0);set('pay',0);assert.equal($('ledgerBody').rows.length,0);$('columnsNone').click();aligned(['month']);

  if(filename==='flow-stages.html'){
    assert.match(fullCsv,/"Economic momentum \(USD\)","Monthly ROE \(%\)"/);
    $('pdf').click();assert.match($('printReport').textContent,/Economic performanceMonthEconomic momentumMonthly ROE/);
    $('columnsAll').click();if($('warningsOnly').getAttribute('aria-pressed')==='true')$('warningsOnly').click();
    set('months',1);
    for(const [k,v] of Object.entries({assets:20000,debt:10000,cash:5000,upfront:0,pay:1500,bills:0,growth:0,yield:12,apr:36,financeStart:0,months:1}))set(k,v);
    const shown=k=>$('ledgerBody').querySelector('[data-column="'+k+'"]').textContent;
    assert.equal(shown('economicMomentum'),'-$100.00');
    assert.equal(shown('monthlyRoe'),'-1.00%');
    assert.equal(shown('capitalized'),'$100.00');
    assert.match(await csv(),/,"-100","-1"(?:\r?\n|$)/);
    $('pdf').click();assert.match($('printReport').textContent,/Monthly ROE1-\$100\.00-1\.00%/);
    set('debt',20000);assert.equal(shown('monthlyRoe'),'N/A');
    assert.match(await csv(),/,"-400","N\/A"(?:\r?\n|$)/);
    const base={assets:10000,debt:0,cash:0,pay:0,bills:0,growth:0,yield:0,apr:0,financeStart:0,months:1};
    const shock=F.simulate({...base,stressStart:1,shock:20}).final;
    assert.equal(shock.economicMomentum,-2000);assert.equal(shock.monthlyRoe,-0.2);
    const upfront=F.simulate({...base,cash:10000,upfront:5000,pay:2000,yield:12}).final;
    assert.equal(upfront.economicMomentum,150);assert.equal(upfront.monthlyRoe,0.01);
  }
  console.log(filename+' ledger PASS: labeled controls, stable row alignment, bulk/individual choices, repeated dismissal and focus, view preferences across rerenders/reset, empty/invalid states, and complete unchanged CSV/print/engine data.');
 }finally{w.close();}
 const fresh=new JSDOM(source,{runScripts:'dangerously'});try{assert.equal(fresh.window.document.querySelectorAll('#ledgerHead th').length,filename==='flow-stages.html'?30:29);}finally{fresh.window.close();}
 }
})().catch(error=>{console.error(error);process.exitCode=1;});

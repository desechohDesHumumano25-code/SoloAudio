const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const lang=require('./idiomas.js');
const es=require('./idiomas/es.json'),en=require('./idiomas/en.json');
assert.deepEqual(es,lang.packs.es);assert.deepEqual(en,lang.packs.en);
assert.deepEqual(Object.keys(es),Object.keys(en));
assert.equal(lang.phrase('xx','mute'),"");
assert.equal(lang.phrase('custom','apply',lang.validate({apply:'Custom'})),'Custom');
assert.equal(lang.phrase('custom','normal',lang.validate({apply:'Custom'})),es.normal);
for(const x of [[],null,{},JSON.parse('{"__proto__":"hi"}'),{apply:'no\n'},{apply:1},{what:'x'}])assert.equal(lang.validate(x),null);
function item(){return {hidden:false,disabled:false,textContent:'',checked:false,value:'',files:[],options:[{},{},{}],events:{},addEventListener(k,f){this.events[k]=f;}}}
async function run(){
  const api={reloads:0,exec:0,closed:0};
  const el=Object.fromEntries('status modes lite apply open lang import pack lang-status'.split(' ').map(id=>[id,item()]));
  const normal=item(),low=item(),audio=item(); normal.value='normal';low.value='low';audio.value='audio';normal.checked=true;
  const nodes={normal,low,audio}; const caption=item();caption.dataset={t:'heading'};
  const data=new Map(); const tab={id:4,url:'https://www.youtube.com/watch?v=a'};
  const state={mode:'low',lite:true,status:'low-active',reason:'live',quality:'tiny',paused:true};
  const ctx={URL,SoloLang:lang,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)},window:{close:()=>api.closed++},
    document:{documentElement:{lang:''},getElementById:id=>el[id],querySelectorAll:()=>[caption],
      querySelector:q=>q.includes(':checked')?Object.values(nodes).find(x=>x.checked):nodes[q.match(/"([^"]+)"/)[1]]},
    chrome:{tabs:{query:async()=>[tab],reload:async()=>api.reloads++,create:async()=>{}},scripting:{executeScript:async()=>{api.exec++;return [{result:state}];}}}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync('popup.js','utf8'),ctx);await new Promise(setImmediate);normal.checked=false;
  assert.equal(low.checked,true);assert.equal(el.lite.checked,true);
  assert.match(el.status.textContent,/Calidad: tiny/);
  el.lang.value='en';el.lang.events.change();
  assert.equal(ctx.document.documentElement.lang,'en');assert.equal(data.get('solo-language'),'en');
  assert.match(el.status.textContent,/Quality: tiny/);
  assert.equal(el.lite.checked,true);assert.equal(api.exec,1);assert.equal(api.reloads,0);assert.equal(api.closed,0);
  el.pack.files=[{size:20,text:async()=>JSON.stringify({heading:'Custom heading'})}];await el.pack.events.change();
  assert.equal(caption.textContent,'Custom heading');assert.equal(data.get('solo-language'),'custom');assert.equal(api.reloads,0);
  el.pack.files=[{size:20,text:async()=>JSON.stringify({bad:'Bad'})}];await el.pack.events.change();
  assert.equal(el['lang-status'].textContent,es.badPack);assert.equal(caption.textContent,'Custom heading');
  console.log('Idioma: diccionarios idénticos al empaquetado; cambio e importación sin reinicio ni recarga.');
}
run().catch(e=>{console.error(e);process.exitCode=1});

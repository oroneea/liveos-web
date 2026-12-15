import {mount as life} from './productivity.mjs?v=premium1'
import {mount as ledger, totals} from './ledger.mjs?v=ledger-examples'
import {createCloudSync} from './cloud-sync.mjs?v=auto-cloud'

const supabase = globalThis.supabase?.createClient(
 'https://iexbhtdwsgfepsinvmac.supabase.co',
 'sb_publishable_DPDcsO0S5ggAm65yH43X5g_skpnPBkj'
)
let editing = false
const sync = createCloudSync(supabase, {canRefresh: () => !editing})
const sections={overview:'Обзор',finance:'Финансы',habits:'Привычки',tasks:'Задачи',time:'Время',goals:'Цели',skills:'Развитие',settings:'Настройки'}
import {icon} from './icons.mjs'
const nav=document.querySelector('nav')
const root=document.querySelector('#workspace')
root.addEventListener('input', event => {
 if (!event.target.closest('#cloudSync')) editing = true
})
for(const [key,label] of Object.entries(sections)){
 const a=document.createElement('a')
 a.href='#'+key
 a.innerHTML=icon(key)+label
 nav.append(a)
}
const keys=['liveos.life.v1','liveos.ledger.v1']
function settings(){
 root.innerHTML=`<article><h2>Хранение данных</h2>
 <p>Записи хранятся только в этом браузере по этому адресу. При очистке данных сайта они исчезнут. Скачайте резервную копию и храните её в безопасном месте. Файл не зашифрован.</p>
 <button id="saveBackup">Скачать резервную копию</button>
 <p>Восстановление заменит текущие записи обоих разделов. При включённой синхронизации изменения также сохранятся в облаке.</p>
 <input type="file" accept=".json" id="restore" aria-label="Восстановить копию">
 <output></output></article><article id="cloudSync"></article><article><h2>Знакомство с LiveOS</h2><a href="./demo/">Открыть отдельное финансовое демо с примерами ↗</a></article>`
 sync.mount(root.querySelector('#cloudSync'))
 root.querySelector('#saveBackup').onclick=()=>{
  const data=Object.fromEntries(keys.map(k=>[k,JSON.parse(localStorage.getItem(k))]))
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'LiveOS-1',data})],{type:'application/json'}))
  a.download='LiveOS-'+new Date().toISOString().slice(0,10)+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 root.querySelector('#restore').onchange=async e=>{
  const f=e.target.files[0]
  if(!f)return
  const old=keys.map(k=>localStorage.getItem(k))
  try{
   const {format,data}=JSON.parse(await f.text())
   if(format!=='LiveOS-1'||!keys.every(k=>Object.hasOwn(data,k)&&typeof data[k]==='object'&&!Array.isArray(data[k])))throw Error()
   if(!confirm('Заменить все записи данными из своей резервной копии?'))return
   try{
    for(const k of keys)data[k]===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(data[k]))
    location.reload()
   }catch(err){
    keys.forEach((k,i)=>old[i]===null?localStorage.removeItem(k):localStorage.setItem(k,old[i]))
    throw err
   }
  }catch{root.querySelector('output').textContent='Не удалось восстановить копию'}
  finally{e.target.value=''}
 }
}
let cleanup
function render(){
 editing = false
 cleanup?.()
 cleanup=undefined
 const section=Object.hasOwn(sections,location.hash.slice(1))?location.hash.slice(1):'finance'
 document.body.dataset.screen=section
 for(const a of nav.children)a.classList.toggle('active',a.hash==='#'+section)
 document.title=sections[section]+' · LiveOS'
 document.querySelector('main > h1').hidden=section!=='settings'
 document.querySelector('main > h1').textContent=sections[section]
 root.replaceChildren()
 if(section==='settings')settings()
 else if(section==='finance')ledger(root)
 else cleanup=life(root,section,totals())
 window.scrollTo(0,0)
}
window.addEventListener('hashchange',render)
render()

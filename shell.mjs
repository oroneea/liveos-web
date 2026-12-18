import {icon} from './icons.mjs?v=desktop1'
import {KEYS, writeProfile} from './sync-state.mjs?v=auto-cloud'
import {mount as life} from './productivity.mjs?v=desktop1'
import {mount as ledger, totals} from './ledger.mjs?v=desktop1'
import {createCloudSync} from './cloud-sync.mjs?v=auto-cloud'

const supabase = globalThis.supabase?.createClient(
 'https://iexbhtdwsgfepsinvmac.supabase.co',
 'sb_publishable_DPDcsO0S5ggAm65yH43X5g_skpnPBkj'
)
let editing = false
const sync = createCloudSync(supabase, {canRefresh: () => !editing && !document.querySelector('dialog[open]')})
const sections={overview:'Рабочий стол',finance:'Финансы',habits:'Привычки',tasks:'Задачи',time:'Время',goals:'Цели',skills:'Развитие',settings:'Настройки'}
const nav=document.querySelector('nav')
const root=document.querySelector('#workspace')
root.addEventListener('input', event => {
 if (!event.target.closest('#cloudSync,dialog')) editing = true
})
for(const [key,label] of Object.entries(sections)){
 if(key==='overview')continue
 const a=document.createElement('a')
 a.title=label
 a.setAttribute('aria-label',label)
 a.href='#'+key
 a.innerHTML=icon(key)+`<span>${label}</span>`
 nav.append(a)
}
const menu=document.querySelector('.os-top button')
const desk=document.querySelector('.os-top a')
function toggleModules(open) {
 menu.setAttribute('aria-expanded', String(open))
 nav.parentElement.classList.toggle('expanded', open)
}
menu.onclick=()=>toggleModules(menu.getAttribute('aria-expanded')!=='true')
document.addEventListener('click', e=>{
 if (!menu.contains(e.target)) toggleModules(false)
})
document.addEventListener('keydown', e=>{
 if (e.key==='Escape' && menu.getAttribute('aria-expanded')==='true') {
  toggleModules(false)
  menu.focus()
 }
})
function validBackupPart(value, fields) {
 if(value===null)return true
 if(!value || typeof value!=='object' || Array.isArray(value))return false
 // Earlier profiles can omit collections, but a broken collection would
 // otherwise turn into an empty list when the application next loads.
 return fields.some(k=>Object.hasOwn(value,k)) && fields.every(k=>
  !Object.hasOwn(value,k) || (Array.isArray(value[k]) &&
   value[k].every(row=>row && typeof row==='object' && !Array.isArray(row))))
}
function settings(){
 root.innerHTML=`<article><h2>Хранение данных</h2>
 <p>Записи хранятся только в этом браузере по этому адресу. При очистке данных сайта они исчезнут. Скачайте резервную копию и храните её в безопасном месте. Файл не зашифрован.</p>
 <button id="saveBackup">Скачать резервную копию</button>
 <p>Восстановление заменит текущие записи обоих разделов. При включённой синхронизации изменения также сохранятся в облаке.</p>
 <input type="file" accept=".json" id="restore" aria-label="Восстановить копию">
 <output></output></article><article id="cloudSync"></article><article><h2>Знакомство с LiveOS</h2><a href="./demo/">Открыть отдельное финансовое демо с примерами ↗</a></article>`
 sync.mount(root.querySelector('#cloudSync'))
 root.querySelector('#saveBackup').onclick=()=>{
  const data=Object.fromEntries(KEYS.map(k=>[k,JSON.parse(localStorage.getItem(k))]))
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify({format:'LiveOS-1',data})],{type:'application/json'}))
  a.download='LiveOS-'+new Date().toISOString().slice(0,10)+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 root.querySelector('#restore').onchange=async e=>{
  const f=e.target.files[0]
  if(!f)return
  const output=e.target.parentElement.querySelector('output')
  try{
   const {format,data}=JSON.parse(await f.text())
   if(format!=='LiveOS-1' ||
      !validBackupPart(data[KEYS[0]],['tasks','habits','goals','skills','timeEntries']) ||
      !validBackupPart(data[KEYS[1]],['accounts','transactions','categories','currencies','rules','recurring','budgets']))throw Error()
   if(!output.isConnected || !confirm('Заменить все записи данными из своей резервной копии?'))return
   writeProfile(localStorage,data)
   location.reload()
  }catch{output.textContent='Не удалось восстановить копию'}
  finally{e.target.value=''}
 }
}
let cleanup
function render(){
 editing = false
 cleanup?.()
 cleanup=undefined
 const section=Object.hasOwn(sections,location.hash.slice(1))?location.hash.slice(1):'overview'
 toggleModules(false)
 document.querySelector('#day-summary').replaceChildren()
 document.body.dataset.screen=section
 menu.classList.toggle('active',section!=='overview')
 for(const a of [desk,...nav.children]){
  const active=a.hash==='#'+section
  a.classList.toggle('active',active)
  if(active) a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 }
 document.title=sections[section]+' · LiveOS'
 document.querySelector('main > h1').hidden=section!=='settings'
 document.querySelector('main > h1').textContent=sections[section]
 root.replaceChildren()
 if(section==='settings')settings()
 else if(section==='finance')ledger(root)
 else cleanup=life(root,section,section==='overview' ? totals() : null)
 window.scrollTo(0,0)
}
window.addEventListener('hashchange',render)
render()

import {buildReport} from './report.mjs'
import {periodFor, shiftPeriod} from './periods.mjs'
import {addDailyDemoHistory} from './daily-history.mjs'

const $ = id => document.getElementById(id)
const fields = $('entry').elements
const accounts = [{id:'Карта', opening:200000},{id:'Наличные',opening:28000}]
const key = 'liveos.demo.v1'
const today = new Date().toLocaleDateString('sv-SE')
const money = n => (n/100).toLocaleString('ru-RU')+' ₾'
const events = JSON.parse(localStorage.getItem(key)) ?? [
 {date:today,type:'income',to:'Карта',amount:240000,category:'Зарплата'},
 {date:today,type:'expense',from:'Карта',amount:7400,category:'Продукты'},
 {date:today,type:'expense',from:'Карта',amount:1200,category:'Кафе'}
]
// Seed older months in existing demo profiles as well as fresh ones.
const sampleMonths = [
 ['2026-10', 238000, 13200, [6900, 5500, 8200, 6300, 5400]],
 ['2026-11', 245000, 10800, [7500, 6200, 7900, 6900, 5800]]
]
for (const [month, salary, sideIncome, groceries] of sampleMonths) {
 const samples = [
  [3, 'income', salary, 'Зарплата', 'Карта'],
  [4, 'expense', 48000, 'Жильё', 'Карта'],
  [6, 'expense', 1850, 'Кафе', 'Наличные'],
  [9, 'expense', 3200, 'Транспорт', 'Карта'],
  [13, 'expense', 2450, 'Здоровье', 'Карта'],
  [17, 'income', sideIncome, 'Подработка', 'Карта'],
  [21, 'expense', 2300, 'Кафе', 'Наличные'],
  [26, 'expense', 4100, 'Транспорт', 'Карта'],
  ...groceries.map((amount, index) => [5 + 6 * index, 'expense', amount, 'Продукты', 'Карта'])
 ]
 for (const [day, type, amount, category, account] of samples) {
  const date = month + '-' + String(day).padStart(2, '0')
  const sampleId = 'history-' + date
  if (events.some(event => event.sampleId === sampleId)) continue
  events.push({ sampleId, date, type, amount, category, [type === 'income' ? 'to' : 'from']: account })
 }
}
const novemberDemo = [
 { sampleId: "november-demo-001", date: "2026-11-05", type: "income", amount: 125000, category: "Подработка", to: "Карта", note: "Демо: оплата за фриланс-проект" },
 { sampleId: "november-demo-002", date: "2026-11-08", type: "expense", amount: 8740, category: "Продукты", from: "Карта", note: "Демо: недельная закупка в супермаркете" },
 { sampleId: "november-demo-003", date: "2026-11-14", type: "expense", amount: 2350, category: "Транспорт", from: "Карта", note: "Демо: пополнение транспортной карты" },
]
for (const sample of novemberDemo) {
 if (!events.some(event => event.sampleId === sample.sampleId)) events.push(sample)
}
addDailyDemoHistory(events)
const month = new URLSearchParams(location.search).get('month')
const state = {mode:'month',anchor:/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) ? month+'-01' : today}

for(const {id} of accounts){
 fields.from.add(new Option(id,id))
 fields.to.add(new Option('→ '+id,id))
}
fields.date.value = fields.date.max = today
function configure(){
 const type = fields.type.value
 fields.category.hidden = type==='transfer'
 fields.to.hidden = !fields.category.hidden
 fields.to.value = accounts.find(a=>a.id!==fields.from.value).id
 const choices = type==='income'?['Зарплата','Подработка','Другое']:['Продукты','Кафе','Транспорт','Жильё','Здоровье','Другое']
 fields.category.replaceChildren(...choices.map(s=>new Option(s,s)))
}
fields.type.onchange = configure
fields.from.onchange = ()=>{fields.to.value = accounts.find(a=>a.id!==fields.from.value).id}
configure()

function row(parent,label,value,cls=''){
 const line=document.createElement('div')
 line.className='row'
 const title=document.createElement('span')
 title.textContent=label
 const price=document.createElement('b')
 price.textContent=value
 price.className=cls
 line.append(title,price)
 $(parent).append(line)
}
function empty(parent,text){
 const note=document.createElement('p')
 note.className='empty'
 note.textContent=text
 $(parent).append(note)
}
function render(){
 const period=periodFor(state.mode,state.anchor)
 const report=buildReport(accounts,events,period)

 $('period-label').textContent=period.label
 for(const button of document.querySelectorAll('[data-mode]')){
  button.setAttribute('aria-pressed',String(button.dataset.mode===state.mode))
 }

 $('stats').innerHTML = [
  ['Текущий баланс <small>· за всё время</small>',report.allTime.total,''],
  ['Доходы <small>· за период</small>',report.period.income,'income'],
  ['Расходы <small>· за период</small>',report.period.expense,'expense']
 ].map(([label,n,cls])=>'<div class="card '+cls+'">'+label+'<b>'+money(n)+'</b></div>').join('')

 for(const id of ['wallet','details','log']) $(id).replaceChildren()
 for(const [name,sum] of Object.entries(report.allTime.balances)) row('wallet',name,money(sum))

 const categoryEntries=Object.entries(report.period.categories)
 if(categoryEntries.length===0){
  empty('details','За выбранный период расходов нет.')
 }else{
  for(const [name,sum] of categoryEntries){
   row('details',name,money(sum))
   const bar=document.createElement('progress')
   bar.max=report.period.expense
   bar.value=sum
   $('details').append(bar)
  }
 }

 const periodEvents=[...report.period.transactions].reverse().sort((a,b)=>b.date.localeCompare(a.date))
 if(periodEvents.length===0){
  empty('log','За выбранный период операций нет.')
 }else{
  let day
  for(const t of periodEvents){
   if(day!==t.date){
    day=t.date
    const heading=document.createElement('p')
    heading.textContent=day.split('-').reverse().join('.')
    $('log').append(heading)
   }
   const title=t.type==='transfer'?t.from+' → '+t.to:t.category+' · '+(t.from||t.to)
   const sign={income:'+',expense:'−',transfer:''}[t.type]
   row('log',[title,t.note].filter(Boolean).join(' · '),sign+money(t.amount),t.type)
  }
 }
}

$('prev-period').onclick = ()=>{state.anchor=shiftPeriod(state.mode,state.anchor,-1);render()}
$('next-period').onclick = ()=>{state.anchor=shiftPeriod(state.mode,state.anchor,1);render()}
for(const button of document.querySelectorAll('[data-mode]')){
 button.onclick = ()=>{state.mode=button.dataset.mode;render()}
}

$('entry').onsubmit = e=>{
 e.preventDefault()
 const msg=document.querySelector('output')
 msg.textContent=''
 const t=Object.fromEntries(new FormData(e.target))
 const [whole,fraction='']=t.amount.split(/[.,]/)
 t.amount=Number(whole+fraction.padEnd(2,'0'))
 if(!Number.isSafeInteger(t.amount)||t.amount<=0){msg.textContent='Введите положительную сумму';return}
 if(t.type==='transfer'){
  if(t.from===t.to){msg.textContent='Выберите разные счета';return}
  delete t.category
 }else if(t.type==='income'){t.to=t.from;delete t.from}
 else delete t.to
 const next=[...events,t]
 try{buildReport(accounts,next,periodFor(state.mode,t.date));localStorage.setItem(key,JSON.stringify(next))}
 catch{msg.textContent='Не удалось сохранить. Проверьте сумму и доступ к хранилищу.';return}
 events.push(t)
 fields.amount.value=fields.note.value=''
 state.anchor=t.date
 render()
}
render()

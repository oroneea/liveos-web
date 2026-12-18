const paths = {
  plus:'M5 12h14M12 5v14',
  arrow:'M6 18 18 6M6 6h12v12',
  check:'M5 12l5 5L20 7',
  close:'M6 6l12 12M6 18 18 6',
  wallet:'M20 9V6H5a2 2 0 0 1 0-4h12v4M3 4v15a2 2 0 0 0 2 2h15V9H5M20 12h-4a2 2 0 0 0 0 4h4',
  overview:'M3 10 12 3l9 7v11h-6v-8H9v8H3Z',
  finance:'M3 21v-7h4v7Zm7 0V9h4v12Zm7 0V3h4v18Z',
  habits:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  tasks:'M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM7 12l4 4 6-7',
  time:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
  goals:'M21 10a9 9 0 1 1-7-7M17 12a5 5 0 1 1-5-5M12 12l6-6V3l3-2v3h2l-2 2h-3',
  skills:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4Q16 3 12 6v15',
  settings:'M3 7h3m5 0h10M3 17h10m5 0h3M6 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M13 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  medal:'M12 2a7 7 0 1 0 .01 0M7 14l-2 8 7-3 7 3-2-8',
}
export function icon(name){
  return `<svg class="os-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`
}

import {createHash, generateKeyPairSync, sign, verify, createPublicKey} from 'node:crypto'
import cfg from './genesis.json' with {type:'json'}

export const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex')
export function units(value) {
  if(typeof value !== 'string' || !/^\d{1,6}([.,]\d{1,5})?$/.test(value)) throw Error('Podaj kwotę z maksymalnie 5 miejscami po przecinku.')
  const [whole, fraction=''] = value.split(/[.,]/)
  const amount = Number(whole)*100000 + Number(fraction.padEnd(5,'0'))
  if(amount<=0 || amount>cfg.initialUnits) throw Error('Kwota poza zakresem.')
  return amount
}
export function generate() {
  return {keys:cfg.demoWeights.map(()=>generateKeyPairSync('ed25519').privateKey.export({format:'pem',type:'pkcs8'})),blocks:[],pending:[],libraryPending:[]}
}
function genesis(keys) {
  return hash([cfg,keys.map(k=>createPublicKey(k).export({format:'pem',type:'spki'}))])
}
export function apply(state,tx) {
  if(typeof tx.to!=='string'|| !/^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/.test(tx.to)) throw Error('Identyfikator musi mieć 2–32 znaki.')
  if(!Number.isSafeInteger(tx.amount)||tx.amount<=0||tx.amount>state.free) throw Error('Niewystarczające środki lub niepoprawna kwota.')
  state.free-=tx.amount
  state.accounts.set(tx.to,(state.accounts.get(tx.to)||0)+tx.amount)
}
export function emptyLibrary() {
  return {books:new Map(),students:new Map(),loans:new Map()}
}
function validBarcode(value) {
  if(typeof value!=='string'||! /^[\x21-\x7E]{1,64}$/.test(value)) throw Error('Niepoprawny kod kreskowy.')
}
function validName(value,label,required=true) {
  if(typeof value!=='string'||(required&&!value.trim())||value.trim().length>160) throw Error(`Podaj poprawną nazwę ${label} (maksymalnie 160 znaków).`)
  return value.trim()
}
export function applyLibrary(library,event) {
  if(!event||typeof event!=='object'||Array.isArray(event)) throw Error('Niepoprawne zdarzenie biblioteki.')
  if(event.kind==='register-book') {
    validBarcode(event.barcode)
    if(library.students.has(event.barcode)) throw Error('Ten kod jest już przypisany do ucznia.')
    library.books.set(event.barcode,validName(event.name,'książki'))
    return
  }
  if(event.kind==='register-student') {
    validBarcode(event.barcode)
    if(library.books.has(event.barcode)) throw Error('Ten kod jest już przypisany do książki.')
    library.students.set(event.barcode,validName(event.name??'', 'ucznia',false))
    return
  }
  if(event.kind==='borrow'||event.kind==='return') {
    validBarcode(event.studentBarcode)
    validBarcode(event.bookBarcode)
    if(!library.students.has(event.studentBarcode)) throw Error('Najpierw przypisz kod do ucznia.')
    if(!library.books.has(event.bookBarcode)) throw Error('Najpierw dodaj książkę do katalogu.')
    const loan=library.loans.get(event.bookBarcode)
    if(event.kind==='borrow') {
      if(loan) throw Error('Ta książka jest już wypożyczona.')
      library.loans.set(event.bookBarcode,{studentBarcode:event.studentBarcode,at:event.at})
      return
    }
    if(!loan) throw Error('Ta książka nie jest wypożyczona.')
    if(loan.studentBarcode!==event.studentBarcode) throw Error('Książkę może zwrócić tylko uczeń, który ją wypożyczył.')
    library.loans.delete(event.bookBarcode)
    return
  }
  throw Error('Nieznany rodzaj zdarzenia biblioteki.')
}
export function check(block,keys,prev,height) {
  const {votes,digest,...body}=block
  if(body.prev!==prev || body.height!==height || hash(body)!==digest) throw Error('Niezgodny hash bloku.')
  const seen=new Set()
  let weight=0
  for(const {id,sig} of votes){
    if(!Number.isInteger(id)|| !keys[id] || seen.has(id) || !verify(null,Buffer.from(digest),createPublicKey(keys[id]),Buffer.from(sig,'base64'))) throw Error('Błąd podpisu.')
    seen.add(id)
    weight+=cfg.demoWeights[id]
  }
  if(weight*3<=cfg.demoWeights.reduce((a,b)=>a+b)*2) throw Error('Brak kworum.')
}
export function replay(db){
  if(db.keys.length!==cfg.demoWeights.length) throw Error('Niepoprawny zestaw kluczy.')
  const state={free:cfg.initialUnits,accounts:new Map()}
  const library=emptyLibrary()
  let prev=genesis(db.keys)
  db.blocks.forEach((b,i)=>{
    check(b,db.keys,prev,i+1)
    b.transfers.forEach(tx=>apply(state,tx))
    for(const event of b.libraryEvents??[]) applyLibrary(library,event)
    prev=b.digest
  })
  const reserved=structuredClone(state)
  db.pending.forEach(tx=>apply(reserved,tx))
  const reservedLibrary=structuredClone(library)
  for(const event of db.libraryPending??[]) applyLibrary(reservedLibrary,event)
  return {state,prev,reserved,library,reservedLibrary}
}
export function produce(db,prev,time=Date.now()){
  const body={height:db.blocks.length+1,time,prev,transfers:db.pending,libraryEvents:db.libraryPending??[]}
  const digest=hash(body)
  const votes=db.keys.map((key,id)=>({id,sig:sign(null,Buffer.from(digest),key).toString('base64')}))
  const block={...body,digest,votes}
  check(block,db.keys,prev,body.height)
  return block
}

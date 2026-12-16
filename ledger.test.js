import test from 'node:test'
import assert from 'node:assert/strict'
import {generate,units,apply,applyLibrary,produce,replay} from './ledger.js'

function commit(db) {
 const block=produce(db,replay(db).prev)
 db.blocks.push(block)
 db.pending=[]
 return block
}
test('Pięć miejsc i limit podaży',()=>{
 assert.equal(units('0,00001'),1)
 assert.equal(units('100000'),10000000000)
 for(const v of ['0','-1','1.000001','1e3','100000.00001','',NaN]) assert.throws(()=>units(v))
})
test('Rezerwacja i odtworzenie salda po restarcie',()=>{
 const db=generate()
 db.pending.push({to:'Ola',amount:1})
 const {reserved,state}=replay(db)
 assert.equal(state.free,10000000000)
 assert.equal(reserved.free,9999999999)
 assert.throws(()=>apply(reserved,{to:'Ola',amount:10000000000}))
 commit(db)
 const result=replay(JSON.parse(JSON.stringify(db))).state
 assert.equal(result.free+result.accounts.get('Ola'),10000000000)
})
test('Bloki puste i ciągłość',()=>{
 const db=generate(), first=commit(db), second=commit(db)
 assert.equal(first.transfers.length,0)
 assert.equal(second.prev,first.digest)
 db.blocks.shift()
 assert.throws(()=>replay(db))
})
test('Zmiana kwoty po zatwierdzeniu',()=>{
 const db=generate()
 db.pending=[{to:'Ola',amount:2}]
 commit(db).transfers[0].amount=5
 assert.throws(()=>replay(db))
})
test('Kworum ważone, duplikaty i fałszywy podpis',()=>{
 const db=generate(), b=commit(db), [a,c,d]=b.votes
 b.votes=[a,c];replay(db)
 b.votes=[a,d];assert.throws(()=>replay(db))
 b.votes=[a,a];assert.throws(()=>replay(db))
 b.votes=[a,{...c,sig:a.sig}];assert.throws(()=>replay(db))
})
test('Identyfikatory kont',()=>{
 for(const to of ['','<script>','x y',null])assert.throws(()=>apply(replay(generate()).state,{to,amount:1}))
})
test('Biblioteka rejestruje kody i blokuje ponowne wypożyczenie',()=>{
 const db=generate(), library=replay(db).reservedLibrary
 applyLibrary(library,{kind:'register-student',barcode:']C1/U123',name:'Ala'})
 applyLibrary(library,{kind:'register-book',barcode:'B456',name:'Mały Książę'})
 applyLibrary(library,{kind:'borrow',studentBarcode:']C1/U123',bookBarcode:'B456',at:10})
 assert.throws(()=>applyLibrary(library,{kind:'borrow',studentBarcode:']C1/U123',bookBarcode:'B456'}),/już wypożyczona/)
 assert.throws(()=>applyLibrary(library,{kind:'return',studentBarcode:'U999',bookBarcode:'B456'}),/Najpierw przypisz/)
 applyLibrary(library,{kind:'register-student',barcode:'U999',name:'Jan'})
 assert.throws(()=>applyLibrary(library,{kind:'return',studentBarcode:'U999',bookBarcode:'B456'}),/tylko uczeń/)
 applyLibrary(library,{kind:'return',studentBarcode:']C1/U123',bookBarcode:'B456'})
 applyLibrary(library,{kind:'borrow',studentBarcode:'U999',bookBarcode:'B456',at:20})
 assert.equal(library.loans.get('B456').studentBarcode,'U999')
})
test('Zdarzenia biblioteki są weryfikowane podczas odtwarzania łańcucha',()=>{
 const db=generate()
 db.libraryPending=[
  {kind:'register-student',barcode:'U123',name:'Ala',at:1},
  {kind:'register-book',barcode:'B456',name:'Mały Książę',at:2},
  {kind:'borrow',studentBarcode:'U123',bookBarcode:'B456',at:3}
 ]
 db.blocks.push(produce(db,replay(db).prev))
 db.libraryPending=[]
 const result=replay(JSON.parse(JSON.stringify(db)))
 assert.equal(result.library.loans.get('B456').studentBarcode,'U123')
 db.libraryPending=[{kind:'borrow',studentBarcode:'U123',bookBarcode:'B456',at:4}]
 db.blocks.push(produce(db,result.prev))
 db.libraryPending=[]
 assert.throws(()=>replay(JSON.parse(JSON.stringify(db))),/już wypożyczona/)
})

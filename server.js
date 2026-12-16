import {createServer} from 'node:http'
import {randomBytes} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'
import {generate,replay,produce,apply,applyLibrary,units} from './ledger.js'
import cfg from './genesis.json' with {type:'json'}

const host='127.0.0.1:8787', origin='http://'+host
const secret=randomBytes(32).toString('hex')
const file='data/local.json'
mkdirSync('data',{recursive:true,mode:0o700})
function save(data){
  writeFileSync(file+'.tmp',JSON.stringify(data),{mode:0o600})
  renameSync(file+'.tmp',file)
}
if(!existsSync(file)) save(generate())
let db=JSON.parse(readFileSync(file))
let {state,prev,reserved,library,reservedLibrary}=replay(db)
const interval=cfg.blockSeconds*1000
let next=Date.now()+interval
function tick(){
  const block=produce(db,prev)
  const updated={...db,blocks:[...db.blocks,block],pending:[],libraryPending:[]}
  save(updated)
  db=updated
  prev=block.digest
  state=reserved
  reserved=structuredClone(state)
  library=reservedLibrary
  reservedLibrary=structuredClone(library)
  next=Date.now()+interval
  setTimeout(tick,interval)
}
function queue(list){
  if(!Array.isArray(list)||!list.length||db.pending.length+list.length>1000) throw Error('Limit 1000 przelewów na blok.')
  const candidate=structuredClone(reserved)
  const batch=list.map(item=>{
    const tx={to:item.to,amount:units(item.value)}
    apply(candidate,tx)
    return tx
  })
  const updated={...db,pending:db.pending.concat(batch)}
  save(updated)
  db=updated
  reserved=candidate
}
function queueLibrary(events){
  if(!Array.isArray(events)||!events.length||(db.libraryPending??[]).length+events.length>1000) throw Error('Limit 1000 zdarzeń biblioteki na blok.')
  const candidate=structuredClone(reservedLibrary)
  const batch=events.map(item=>{
    const event={...item,at:Date.now()}
    applyLibrary(candidate,event)
    return event
  })
  const updated={...db,libraryPending:[...(db.libraryPending??[]),...batch]}
  save(updated)
  db=updated
  reservedLibrary=candidate
}
const html=readFileSync('index.html')
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  if(req.headers.host!==host || (req.headers.origin && req.headers.origin!==origin)) return res.writeHead(403).end()
  if(req.url==='/' && req.method==='GET') return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
  if(req.url==='/favicon.ico') return res.writeHead(204).end()
  if(req.headers['x-session']!==secret) return res.writeHead(403).end()
  res.setHeader('Content-Type','application/json')
  if(req.method==='GET' && req.url==='/state') return res.end(JSON.stringify({
    cfg,next,free:state.free,available:reserved.free,accounts:[...state.accounts],pending:db.pending,
    height:db.blocks.length,blocks:db.blocks.slice(-20).reverse(),
    library:{books:[...library.books],students:[...library.students],loans:[...library.loans]},
    libraryAvailable:{books:[...reservedLibrary.books],students:[...reservedLibrary.students],loans:[...reservedLibrary.loans]},
    libraryPending:db.libraryPending??[]
  }))
  if(req.method==='GET' && req.url==='/export') return res.end(JSON.stringify({cfg,blocks:db.blocks,accounts:[...state.accounts],free:state.free}))
  if(req.method!=='POST'||!['/pay','/library'].includes(req.url)) return res.writeHead(404).end()
  try{
    let raw=''
    req.setEncoding('utf8')
    for await(const part of req){raw+=part;if(raw.length>90000) throw Error('Zbyt długa lista.')}
    const payload=JSON.parse(raw)
    if(req.url==='/pay') queue(payload)
    else queueLibrary(payload)
    res.end('{}')
  }catch(e){res.writeHead(400).end(JSON.stringify({error:e.code?'Nie udało się zapisać danych.':e.message}))}
}).listen(8787,'127.0.0.1',()=>{
  console.log('STiFCoin — otwórz prywatny link w przeglądarce:\n'+origin+'/#'+secret)
  setTimeout(tick,interval)
})

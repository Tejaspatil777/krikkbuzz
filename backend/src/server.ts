import { WebSocketServer } from 'ws'
import { buildApp, getHub } from './app'

const app = buildApp({ startSimulator: true })
await app.ready()
const hub = getHub(app)!
const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 })
const server = app.server
server.on('upgrade',(request,socket,head)=>{
  const url=new URL(request.url??'/',`http://${request.headers.host??'localhost'}`)
  if(url.pathname!=='/ws'||url.searchParams.get('matchId')!=='demo'){socket.destroy();return}
  wss.handleUpgrade(request,socket,head,ws=>{
    const raw=url.searchParams.get('since')
    const since=raw===null?undefined:/^\d+$/.test(raw)?Number(raw):undefined
    if(raw!==null&&since===undefined){ws.close(1008,'Invalid since');return}
    const detach=hub.join({send:data=>{if(ws.readyState===ws.OPEN&&ws.bufferedAmount<1024*1024)ws.send(data);else if(ws.readyState===ws.OPEN)ws.close(1013,'Client is too slow')}},since)
    ws.on('message',()=>ws.close(1008,'Read-only socket'))
    ws.on('close',detach);ws.on('error',detach)
  })
})
const heartbeat=setInterval(()=>{for(const ws of wss.clients){const socket=ws as typeof ws&{alive?:boolean};if(socket.alive===false){ws.terminate();continue}socket.alive=false;ws.ping()}},30000)
wss.on('connection',ws=>{const socket=ws as typeof ws&{alive?:boolean};socket.alive=true;ws.on('pong',()=>{socket.alive=true})})
const port=Number(process.env.PORT??4000)
await app.listen({port,host:'0.0.0.0'})
app.log.info(`API and WebSocket on http://localhost:${port}`)
process.on('SIGINT',()=>{clearInterval(heartbeat);wss.close();void app.close()})
process.on('SIGTERM',()=>{clearInterval(heartbeat);wss.close();void app.close()})

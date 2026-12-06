// ===== MINIMAL BASE TEST - Commands නෑ! Pair Only! =====
import { default as makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys'
import fs from 'fs-extra'
import pino from 'pino'
import express from 'express'

const OWNER = "94717823266"
let latestCode = ''
let status = 'starting'

const app = express()
app.get('/', (req,res)=> res.send('TEST BOT'))
app.get('/pair', (req,res)=> res.send(`<html><head><meta http-equiv="refresh" content="5"></head><body style="text-align:center;padding:40px;font-family:sans-serif"><h2>🔑 TEST PAIR CODE</h2><h1 style="font-size:50px;color:#25D366">${latestCode || '⏳ ඉන්න...'}</h1><p>Status: ${status}</p></body></html>`))
app.listen(process.env.PORT || 3000, ()=> console.log('Web on '+ (process.env.PORT || 3000)))

async function start(){
  console.log('=== STARTING MINIMAL TEST ===')
  const { state, saveCreds } = await useMultiFileAuthState('./session')
  const { version } = await fetchLatestBaileysVersion()
  console.log('Using Version:', version)

  const sock = makeWASocket({
    version,
    logger: pino({level:'silent'}),
    auth: state,
    printQRInTerminal: false,
    browser: ["Ubuntu","Chrome","20.0.04"],
    syncFullHistory: false,
    markOnlineOnConnect: false
  })
  sock.ev.on('creds.update', saveCreds)

  // ===== BASE FIX: Socket Connecting වෙනකල් ඉඳලා, ඊට පස්සේ 1 පාරයි Code ඉල්ලන්නේ! =====
  if(!state.creds.registered){
    status = 'waiting-pair'
    sock.ev.on('connection.update', async (u)=>{
      if(u.connection === 'connecting' && !latestCode){
        await new Promise(r=> setTimeout(r, 3000))
        try{
          const code = await sock.requestPairingCode(OWNER)
          latestCode = code
          console.log('🔑 TEST PAIR CODE:', code)
        }catch(e){ console.log('Pair Fail:', e.message); latestCode = '' }
      }
    })
  }

  sock.ev.on('connection.update', async (u)=>{
    const { connection, lastDisconnect } = u
    console.log('Connection:', connection, 'Code:', lastDisconnect?.error?.output?.statusCode)
    if(connection === 'open'){
      status = 'connected'
      latestCode = ''
      console.log('✅✅✅ BASE WORKING! CONNECTED! ✅✅✅')
      await sock.sendMessage(sock.user.id, { text: 'BASE TEST SUCCESS! ✅' }).catch(()=>{})
    }
    if(connection === 'close'){
      const code = lastDisconnect?.error?.output?.statusCode
      if(code === DisconnectReason.loggedOut){ fs.removeSync('./session'); console.log('Logged Out - Session Deleted') }
      else {
        console.log('Reconnect in 5s...')
        latestCode = ''
        setTimeout(start, 5000)
      }
    }
  })
}
start()

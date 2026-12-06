// ===== AKUMA - FULL FIXED BASE - Pair Code Only! No Auto Change! =====
import { default as makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys'
import fs from 'fs-extra'
import pino from 'pino'
import express from 'express'

const OWNER = "94717823266"
let latestCode = ''
let status = 'starting'
let pairingRequested = false
let sock = null

const app = express()
app.get('/', (req,res)=> res.send('AKUMA ONLINE ✅'))
app.get('/pair', (req,res)=> res.send(`<html><head><meta http-equiv="refresh" content="30"></head><body style="text-align:center;padding:40px;font-family:sans-serif"><h2>🔑 AKUMA PAIR CODE</h2><h1 style="font-size:55px;color:#25D366;letter-spacing:5px">${latestCode || '⏳ ඉන්න...'}</h1><p>Status: ${status}</p><p>Code එක දැක්ක ගමන් තත්පර 10 ඇතුලත WhatsApp එකේ ගහන්න!</p></body></html>`))
app.listen(process.env.PORT || 3000, ()=> console.log('Web on '+ (process.env.PORT || 3000)))

async function start(){
  console.log('=== STARTING AKUMA FIXED BASE ===')
  const { state, saveCreds } = await useMultiFileAuthState('./session')
  const { version } = await fetchLatestBaileysVersion()
  console.log('Using Version:', version)

  sock = makeWASocket({
    version,
    logger: pino({level:'silent'}),
    auth: state,
    printQRInTerminal: false,
    browser: ["Ubuntu","Chrome","20.0.04"],
    syncFullHistory: false,
    markOnlineOnConnect: false,
    connectTimeoutMs: 60000,
    keepAliveIntervalMs: 20000
  })
  sock.ev.on('creds.update', saveCreds)

  // ===== PAIR CODE - 1 පාරයි! =====
  if(!state.creds.registered && !pairingRequested){
    pairingRequested = true
    status = 'waiting-pair'
    sock.ev.on('connection.update', async (u)=>{
      if(u.connection === 'connecting' && !latestCode){
        await new Promise(r=> setTimeout(r, 3000))
        try{
          const code = await sock.requestPairingCode(OWNER)
          latestCode = code
          status = 'pair-ready'
          console.log('🔑 PAIR CODE:', code, '| Owner:', OWNER)
        }catch(e){
          console.log('Pair Fail:', e.message)
          latestCode = ''
          pairingRequested = false
        }
      }
    })
  }

  sock.ev.on('connection.update', async (u)=>{
    const { connection, lastDisconnect } = u
    console.log('Connection:', connection, 'DisconnectCode:', lastDisconnect?.error?.output?.statusCode)
    if(connection === 'open'){
      status = 'connected'
      latestCode = ''
      pairingRequested = false
      console.log('✅✅✅ AKUMA CONNECTED! ✅✅✅')
      await sock.sendMessage(sock.user.id, { text: '✅ AKUMA CONNECTED! Base Fixed! 🎉' }).catch(()=>{})
    }
    if(connection === 'close'){
      const code = lastDisconnect?.error?.output?.statusCode
      if(code === DisconnectReason.loggedOut){
        console.log('Logged Out - Deleting Session')
        fs.removeSync('./session')
        latestCode = ''
        pairingRequested = false
        setTimeout(start, 5000)
        return
      }
      // ✅ FIX: Pair වෙලා නැත්තම් Restart කරන්න එපා! Code එක මාරු වෙන්නේ නෑ!
      if(state.creds.registered){
        console.log('Was Connected - Reconnect in 5s...')
        pairingRequested = false
        latestCode = ''
        setTimeout(start, 5000)
      } else {
        console.log('Pairing Socket Closed - Code එක තියාගන්නවා, Restart නෑ!')
        status = 'pair-expired - Redeploy කරන්න!'
        // latestCode Clear කරන්නේ නෑ! එකම Code එක පෙන්නනවා!
      }
    }
  })

  // ===== COMMANDS - ඔයාගේ Commands මෙතනින් පස්සේ දාන්න! =====
  sock.ev.on('messages.upsert', async ({messages})=>{
    const m = messages[0]
    if(!m.message || m.key.fromMe) return
    const text = m.message.conversation || m.message.extendedTextMessage?.text || ''
    const from = m.key.remoteJid
    if(text.trim() === '.ping'){
      await sock.sendMessage(from, { text: '🏓 Pong! AKUMA Online! ✅' })
    }
    if(text.trim() === '.menu'){
      await sock.sendMessage(from, { text: '🤖 *AKUMA MD*\n\n.ping - Check Online\n.menu - Menu\n\n✅ Base Fixed!' })
    }
  })
}
start()

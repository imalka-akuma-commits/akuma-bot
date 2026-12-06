// ===== AKUMA - FINAL FIX - Button එකෙන් Code ගන්න! =====
import { default as makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys'
import fs from 'fs-extra'
import pino from 'pino'
import express from 'express'

const OWNER = "94717823266"
let latestCode = ''
let status = 'starting - Button එක ඔබන්න!'
let sock = null
let isStarting = false

const app = express()
app.get('/', (req,res)=> res.send('AKUMA ONLINE ✅'))
app.get('/pair', (req,res)=> res.send(`<html><body style="text-align:center;padding:40px;font-family:sans-serif">
<h2>🔑 AKUMA PAIR CODE</h2>
<h1 style="font-size:55px;color:#25D366;letter-spacing:5px">${latestCode || '⏳ ඉන්න...'}</h1>
<p>Status: ${status}</p>
<a href="/pair/new" style="display:inline-block;background:#25D366;color:white;padding:15px 30px;font-size:20px;text-decoration:none;border-radius:10px;margin-top:20px">🔄 අලුත් Code එකක් ගන්න!</a>
<p style="margin-top:20px">1. මුලින් WhatsApp > Linked Devices > Link with phone number > 94717823266 ටයිප් කරලා තියාගන්න!</p>
<p>2. ඊට පස්සේ මේ Button එක ඔබලා Code එක ආව ගමන් තත්පර 10 ඇතුලත ගහන්න!</p>
</body></html>`))

// ✅ අලුත් Code එකක් ඉල්ලන Route එක!
app.get('/pair/new', async (req,res)=>{
  latestCode = ''
  status = 'Code එක හදනවා...'
  await start(true)
  res.redirect('/pair')
})
app.listen(process.env.PORT || 3000, ()=> console.log('Web on '+ (process.env.PORT || 3000)))

async function start(forceNew=false){
  if(isStarting) return
  isStarting = true
  try{ if(forceNew && sock){ try{ sock.end() }catch{} sock = null } }catch{}
  console.log('=== STARTING ===')
  const { state, saveCreds } = await useMultiFileAuthState('./session')
  const { version } = await fetchLatestBaileysVersion()
  sock = makeWASocket({
    version, logger: pino({level:'silent'}), auth: state,
    printQRInTerminal: false, browser: ["Ubuntu","Chrome","20.0.04"],
    syncFullHistory: false, markOnlineOnConnect: false,
    connectTimeoutMs: 60000, keepAliveIntervalMs: 20000
  })
  sock.ev.on('creds.update', saveCreds)

  if(!state.creds.registered){
    // Socket Connect වෙනකල් ඉඳලා Code එක ඉල්ලනවා!
    sock.ev.on('connection.update', async (u)=>{
      if(u.connection === 'connecting' && !latestCode){
        await new Promise(r=> setTimeout(r, 2000))
        try{
          const code = await sock.requestPairingCode(OWNER)
          latestCode = code
          status = 'pair-ready - ඉක්මනට ගහන්න!'
          console.log('🔑 PAIR CODE:', code)
        }catch(e){ console.log('Pair Fail:', e.message); status = 'Fail - ආයේ Button එක ඔබන්න!'; }
      }
    })
  }

  sock.ev.on('connection.update', async (u)=>{
    const { connection, lastDisconnect } = u
    console.log('Connection:', connection)
    if(connection === 'open'){
      status = 'connected'
      latestCode = ''
      console.log('✅✅✅ CONNECTED! ✅✅✅')
      await sock.sendMessage(sock.user.id, { text: '✅ AKUMA CONNECTED! 🎉' }).catch(()=>{})
    }
    if(connection === 'close'){
      const code = lastDisconnect?.error?.output?.statusCode
      if(code === DisconnectReason.loggedOut){ fs.removeSync('./session'); status = 'Logged Out - Button එක ඔබන්න!'; }
      else if(!state.creds.registered){
        status = 'Code Expired - Button එක ආයේ ඔබන්න!'
        latestCode = ''
      } else {
        setTimeout(()=> start(true), 5000)
      }
    }
  })

  sock.ev.on('messages.upsert', async ({messages})=>{
    const m = messages[0]
    if(!m.message || m.key.fromMe) return
    const text = m.message.conversation || m.message.extendedTextMessage?.text || ''
    if(text.trim() === '.ping') await sock.sendMessage(m.key.remoteJid, { text: '🏓 Pong! AKUMA Online! ✅' })
    if(text.trim() === '.menu') await sock.sendMessage(m.key.remoteJid, { text: '🤖 *AKUMA MD*\n\n.ping - Check Online\n.menu - Menu' })
  })
  isStarting = false
}
start()

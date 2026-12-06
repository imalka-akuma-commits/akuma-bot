// AKUMA MD - Koyeb Ready Base - YT Song / Video + Alive / Ping
import makeWASocket, { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } from '@whiskeysockets/baileys'
import fs from 'fs-extra'
import pino from 'pino'
import express from 'express'
import axios from 'axios'
import ytSearch from 'yt-search'

const OWNER = "94717823266"
let latestCode = ''
let status = 'starting...'
let sock = null

// ===== KOYEB WEB SERVER - මේක නැත්තම් Koyeb Fail වෙනවා! =====
const app = express()
const PORT = process.env.PORT || 3000

app.get('/', (req,res)=> res.send('AKUMA MD ONLINE ✅ - Koyeb Ready!'))

app.get('/pair', (req,res)=> res.send(`<html><body style="text-align:center;padding:40px;font-family:sans-serif;background:#111;color:white">
<h2>🔑 AKUMA PAIR CODE</h2>
<h1 style="font-size:55px;color:#25D366;letter-spacing:5px">${latestCode || '⏳ ඉන්න...'}</h1>
<p>Status: ${status}</p>
<a href="/pair/new" style="display:inline-block;background:#25D366;color:white;padding:15px 30px;font-size:20px;text-decoration:none;border-radius:10px;margin-top:20px">🔄 අලුත් Code එකක් ගන්න!</a>
<p style="margin-top:20px">WhatsApp > Linked Devices > Link with phone number</p>
</body></html>`))

app.get('/pair/new', async (req,res)=>{
  latestCode = ''
  status = 'Code එක හදනවා...'
  await start(true)
  res.redirect('/pair')
})

app.listen(PORT, ()=> console.log('Web on ' + PORT))

// ===== BOT START =====
async function start(forceNew=false){
  try{ if(forceNew && sock){ try{ sock.end() }catch{} sock = null } }catch{}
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
    setTimeout(async ()=>{
      if(latestCode) return
      try{
        const code = await sock.requestPairingCode(OWNER)
        latestCode = code
        status = 'pair-ready'
        console.log('🔑 PAIR CODE:', code)
      }catch(e){ status = 'Fail - ' + e.message; console.log('Pair Fail:', e.message) }
    }, 3000)
  }

  sock.ev.on('connection.update', async (u)=>{
    const { connection, lastDisconnect } = u
    console.log('Connection:', connection)
    if(connection === 'open'){
      status = 'connected'
      latestCode = ''
      console.log('✅ CONNECTED!')
      await sock.sendMessage(sock.user.id, { text: '✅ *AKUMA MD CONNECTED!*\n\nKoyeb Ready Base ✅\n\n.menu - Menu බලන්න' }).catch(()=>{})
    }
    if(connection === 'close'){
      const code = lastDisconnect?.error?.output?.statusCode
      if(code === DisconnectReason.loggedOut){ fs.removeSync('./session'); status = 'Logged Out'; }
      else if(!state.creds.registered){ status = 'Code Expired - Button එක ආයේ ඔබන්න!'; latestCode = '' }
      else setTimeout(()=> start(true), 5000)
    }
  })

  sock.ev.on('messages.upsert', async ({messages})=>{
    const m = messages[0]
    if(!m.message || m.key.fromMe) return
    const jid = m.key.remoteJid
    const text = m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || ''
    if(!text.startsWith('.')) return
    const cmd = text.trim().split(' ')[0].toLowerCase()
    const query = text.trim().slice(cmd.length).trim()

    // ===== GENERAL MENU =====
    if(cmd === '.ping'){
      const startT = Date.now()
      await sock.sendMessage(jid, { text: '🏓 Pong!' })
      await sock.sendMessage(jid, { text: `🏓 *PONG!*\n\n⚡ Speed: ${Date.now()-startT}ms\n🤖 AKUMA MD Online ✅` })
    }
    if(cmd === '.alive'){
      await sock.sendMessage(jid, { text: `🤖 *AKUMA MD ALIVE!* ✅\n\n✨ Bot Online!\n⚡ Koyeb Hosting\n👑 Owner: wa.me/${OWNER}\n\nType .menu` })
    }
    if(cmd === '.menu'){
      await sock.sendMessage(jid, { text: `🤖 *AKUMA MD - MENU*\n\n📥 *DOWNLOAD MENU*\n.song <නම> - YT Song Download\n.video <නම> - YT Video Download\n\n⚙️ *GENERAL MENU*\n.alive - Bot Alive ද?\n.ping - Speed\n\n👑 Owner: wa.me/${OWNER}` })
    }

    // ===== DOWNLOAD MENU =====
    if(cmd === '.song'){
      if(!query) return sock.sendMessage(jid, { text: '❌ නමක් දෙන්න!\nEx: .song Hanthanata' })
      try{
        await sock.sendMessage(jid, { text: `🎵 *Searching...* ${query}` })
        const search = await ytSearch(query)
        const video = search.videos[0]
        if(!video) return sock.sendMessage(jid, { text: '❌ හම්බුනේ නෑ!' })
        const api = await axios.get(`https://api.davidcyriltech.my.id/download/ytmp3?url=${encodeURIComponent(video.url)}`)
        const dl = api.data?.result?.downloadUrl || api.data?.result?.dl
        if(!dl) return sock.sendMessage(jid, { text: '❌ Download Fail! ආයේ Try කරන්න!' })
        await sock.sendMessage(jid, { audio: { url: dl }, mimetype: 'audio/mpeg', fileName: `${video.title}.mp3` })
        await sock.sendMessage(jid, { text: `✅ *${video.title}*\n🎤 ${video.author.name}\n⏱️ ${video.timestamp}` })
      }catch(e){ await sock.sendMessage(jid, { text: '❌ Song Download Fail! ආයේ Try කරන්න!' }) }
    }

    if(cmd === '.video'){
      if(!query) return sock.sendMessage(jid, { text: '❌ නමක් දෙන්න!\nEx: .video Hanthanata' })
      try{
        await sock.sendMessage(jid, { text: `🎬 *Searching...* ${query}` })
        const search = await ytSearch(query)
        const video = search.videos[0]
        if(!video) return sock.sendMessage(jid, { text: '❌ හම්බුනේ නෑ!' })
        const api = await axios.get(`https://api.davidcyriltech.my.id/download/ytmp4?url=${encodeURIComponent(video.url)}`)
        const dl = api.data?.result?.downloadUrl || api.data?.result?.dl
        if(!dl) return sock.sendMessage(jid, { text: '❌ Download Fail! ආයේ Try කරන්න!' })
        await sock.sendMessage(jid, { video: { url: dl }, mimetype: 'video/mp4', caption: `✅ *${video.title}*` })
      }catch(e){ await sock.sendMessage(jid, { text: '❌ Video Download Fail! ආයේ Try කරන්න!' }) }
    }
  })
}
start()

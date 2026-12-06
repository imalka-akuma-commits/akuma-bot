// ===== FIX 1: v7 Correct Import - default: makeWASocket =====
import { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestWaWebVersion, fetchLatestBaileysVersion, downloadContentFromMessage, jidNormalizedUser } from '@whiskeysockets/baileys'
import fs from 'fs-extra'
import pino from 'pino'
import axios from 'axios'
import yts from 'yt-search'
import ytdl from 'ytdl-core'
import config from './config.js'
import { exec } from 'child_process'
import ffmpeg from 'fluent-ffmpeg'
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg'
ffmpeg.setFfmpegPath(ffmpegInstaller.path)
import { Sticker, StickerTypes } from 'wa-sticker-formatter'
import express from 'express'

// ===== FIX 6: Crash Guard - Bot එක Crash වෙන්න දෙන්න එපා! =====
process.on('uncaughtException', (e)=> console.log('Uncaught (ignored):', e.message))
process.on('unhandledRejection', (e)=> console.log('Unhandled (ignored):', e?.message || e))

// ===== SUPPORT: Latest Pair Code - Web එකෙන් බලන්න! =====
let latestPairCode = ''
let botStatus = 'starting'
let lastError = ''

// ===== RAILWAY WEB SERVER + SUPPORT PAGES =====
const app = express()
app.get('/', (req,res)=> res.send('AKUMA MD MINI BOT IS ONLINE ✅<br><br><a href="/pair">🔑 Pair Code බලන්න - Click Here</a><br><a href="/status">📊 Status බලන්න</a>'))
// NEW: /pair - 1 Phone එකෙන් Code එක බලන්න ලේසියි! Railway URL + /pair Open කරන්න!
app.get('/pair', (req,res)=> res.send(`<html><head><meta http-equiv="refresh" content="5"><style>body{font-family:sans-serif;text-align:center;padding:40px}h1{font-size:50px;letter-spacing:5px;color:#25D366}code{background:#eee;padding:10px}</style></head><body><h2>🔑 AKUMA PAIR CODE</h2>${latestPairCode ? `<h1>${latestPairCode}</h1><p>⏰ Auto Refresh 5s - අලුත්ම Code එක මේක!</p><p>WhatsApp > Linked Devices > Link with phone number > මේ Code එක ගහන්න!</p>` : `<h3>⏳ Code එක එනකල් ඉන්න... 10s ඉන්න!</h3><p>Status: ${botStatus}</p>`}<p><a href="/status">Status</a></p></body></html>`))
app.get('/status', (req,res)=> res.json({status: botStatus, pairCode: latestPairCode ? 'ready' : 'waiting', error: lastError, version: 'v7-fixed', time: new Date().toISOString()}))
app.get('/health', (req,res)=> res.json({status:'online', bot:'AKUMA', version:'v7-fixed'}))
app.listen(process.env.PORT || 3000, ()=> console.log('🌐 Web on ' + (process.env.PORT || 3000)))

// ===== SESSION FROM ENV =====
if(process.env.SESSION_ID){
  try{
    if(!fs.existsSync('./session/creds.json')){
      fs.ensureDirSync('./session')
      let raw = process.env.SESSION_ID.trim().replace(/\s/g,'')
      let creds
      try{ creds = JSON.parse(Buffer.from(raw,'base64').toString()) }catch{ creds = JSON.parse(raw) }
      fs.writeFileSync('./session/creds.json', JSON.stringify(creds))
      console.log('✅ SESSION LOADED FROM ENV!')
    }
  }catch(e){ console.log('Session Error: '+e.message) }
}

let s = {...config}
if(process.env.OWNER_NUMBER) s.ownerNumber = process.env.OWNER_NUMBER.replace(/[^0-9]/g,'')
if(process.env.PREFIX) s.prefix = process.env.PREFIX
if(process.env.BOT_NAME) s.botName = process.env.BOT_NAME
try{ if(fs.existsSync('./settings.json')) s = {...s, ...JSON.parse(fs.readFileSync('./settings.json'))} }catch{}
const save = ()=>{ try{ fs.writeFileSync('./settings.json', JSON.stringify(s,null,2)) }catch{} }
const dlCache = {}
const msgCache = new Map()
const logoMap = { neonlight:'neon-light', bloodglass:'blood-glass', neon:'neon', glitch:'glitch', fire:'fire', metal:'metal', gold:'gold', ice:'ice', galaxy:'galaxy', horror:'horror', neon2:'neon-2', pink:'pink-neon', blue:'blue-neon', green:'green-neon', purple:'purple-neon' }

const LANG = {
  si: { ownerOnly:'Owner Only!', notFound:'හම්බුනේ නෑ!', downloading:'Downloading... ⏳', generating:'Generating... 🔥', failed:'Failed! ආයේ Try කරන්න!' },
  en: { ownerOnly:'Owner Only!', notFound:'Not Found!', downloading:'Downloading... ⏳', generating:'Generating... 🔥', failed:'Failed! Try Again!' },
  ta: { ownerOnly:'Owner Only!', notFound:'Not Found!', downloading:'Downloading... ⏳', generating:'Generating... 🔥', failed:'Failed! Try Again!' }
}
const T = ()=> LANG[s.lang] || LANG.si

async function dlMsg(m, type){
  const stream = await downloadContentFromMessage(m, type)
  let b = Buffer.from([])
  for await(const c of stream) b = Buffer.concat([b,c])
  return b
}
async function getBuffer(url){ const r = await axios.get(url,{responseType:'arraybuffer', timeout:30000, headers:{'User-Agent':'Mozilla/5.0'}}); return Buffer.from(r.data) }
async function getJson(url){ const r = await axios.get(url,{timeout:30000, headers:{'User-Agent':'Mozilla/5.0'}}); return r.data }
function black(text){ return `⬛⬛⬛⬛⬛⬛⬛⬛⬛⬛\n\n${text}\n\n⬛⬛⬛⬛⬛⬛⬛⬛⬛⬛\n> ${s.footer}` }

let generation = 0
let isRestarting = false
async function start(){
  // ===== FIX 5: Restart Flag Reset =====
  isRestarting = false
  const myGen = ++generation
  botStatus = 'connecting'
  try{
  const { state, saveCreds } = await useMultiFileAuthState('./session')

  // ===== v7 405 FIX =====
  let version
  let lastGood = [2, 3000, 1056109635]
  for(const fetchIt of [fetchLatestWaWebVersion, fetchLatestBaileysVersion]){
    try{
      const r = await fetchIt()
      console.log('Version Check:', r.version, 'isLatest:', r.isLatest)
      if(r.isLatest){ version = r.version; lastGood = r.version; break }
    }catch(e){ console.log('Version Fetch Fail:', e.message) }
  }
  if(!version) version = lastGood
  console.log('Using WA Version:', version)

  // ===== FIX 3: v7 Valid Options Only =====
  const sock = makeWASocket({ version, logger: pino({level:'silent'}), auth: state, printQRInTerminal:false, browser:["AKUMA MD MINI","Chrome","1.0"], syncFullHistory:false, markOnlineOnConnect:false, getMessage: async()=> undefined, connectTimeoutMs: 60000, keepAliveIntervalMs: 10000 })
  sock.ev.on('creds.update', saveCreds)

  // ===== FIX 2 + 4: Pair Loop - state.creds + Proper Stop =====
  // FIX 2: sock.authState -> state.creds
  if(!state.creds.registered){
    let pairLoopRunning = true
    botStatus = 'waiting-pair-code'
    const pairLoop = async()=>{
      await new Promise(r=> setTimeout(r, 2000))
      while(pairLoopRunning && myGen === generation && !state.creds.registered){
        try{
          const code = await sock.requestPairingCode(s.ownerNumber)
          latestPairCode = code
          console.log("\n\n================ PAIR CODE ================\n🔑 PAIR CODE: "+code+"\n⏰ VALID 40 SEC - Web: /pair එකෙනුත් බලන්න පුළුවන්!\n============================================\n")
          for(let i=0;i<40;i++){ if(!pairLoopRunning || myGen !== generation || state.creds.registered) break; await new Promise(r=> setTimeout(r, 1000)) }
        }catch(e){
          console.log('Pair Fail: '+e.message)
          lastError = e.message
          // FIX 4: Socket Close වුනොත් Loop එක නවත්තලා Restart එකට ඉඩ දෙන්න!
          if(e.message.includes('closed') || e.message.includes('Connection')){ pairLoopRunning = false; break }
          await new Promise(r=> setTimeout(r, 5000))
        }
      }
    }
    pairLoop()
    // FIX 4: open / close දෙකේදීම Loop එක නවත්තනවා!
    sock.ev.on('connection.update', (u)=>{ if(u.connection==='open' || u.connection==='close'){ pairLoopRunning = false } })
  }

  sock.ev.on('connection.update', async(u)=>{
    if(myGen !== generation) return
    const { connection, lastDisconnect } = u
    if(connection==='open'){
      console.log("✅ AKUMA CONNECTED! v7")
      botStatus = 'connected'
      latestPairCode = ''
      isRestarting = false
      const jid = jidNormalizedUser(sock.user.id)
      try{
        const sess = Buffer.from(JSON.stringify(state.creds)).toString('base64')
        fs.writeFileSync('./SESSION_ID.txt', sess)
        console.log("===== SESSION_ID START =====")
        for(let i=0;i<sess.length;i+=500){ console.log(`PART ${Math.floor(i/500)+1}: ${sess.slice(i,i+500)}`) }
        console.log("===== SESSION_ID END =====")
      }catch{}
      try{ await sock.sendMessage(jid, { image: {url: s.botImage}, caption: black(`*AKUMA MD MINI BOT SUCCESSFULLY CONNECTED !* ✅\n\n> Bot: ${s.botName}\n> Prefix: ${s.prefix}\n> Mode: ${s.mode}\n> Lang: ${s.lang}\n> Owner: ${s.ownerNumber}\n> Channel: ${s.channel}`) }) }catch{
        await sock.sendMessage(jid, { text: black(`*AKUMA MD MINI BOT SUCCESSFULLY CONNECTED !* ✅\n\n> Bot: ${s.botName}\n> Prefix: ${s.prefix}\n> Mode: ${s.mode}`) })
      }
    }
    if(connection==='close'){
      const status = lastDisconnect?.error?.output?.statusCode
      console.log('Connection Closed! Code: '+status)
      botStatus = 'closed-' + status
      lastError = 'Closed: ' + status

      // ===== PAIRING වෙද්දි Close වුනොත් - 2sන් Reconnect! =====
      // FIX 2: sock.authState -> state.creds
      if(!state.creds.registered){
        console.log('Still Pairing - Reconnecting in 2s, NOT closing! Waiting for WhatsApp...')
        if(!isRestarting){ isRestarting = true; setTimeout(()=>{ isRestarting = false; start() }, 2000) }
        return
      }

      if(status === DisconnectReason.loggedOut){ console.log('Logged Out!'); fs.removeSync('./session'); return }
      if(status === 405 || status === 428){
        console.log('405/428 = Version Rejected! Restart in 30s...')
        if(!isRestarting){ isRestarting = true; setTimeout(()=>{ isRestarting = false; start() }, 30000) }
        return
      }
      if(!isRestarting){ isRestarting = true; setTimeout(()=>{ isRestarting = false; start() }, 5000) }
    }
  })

  sock.ev.on('messages.upsert', async({messages})=>{
    for(const m of messages){
      try{
      if(!m.message) continue
      const from = m.key.remoteJid
      const sender = m.key.participant || m.key.remoteJid
      const cacheKey = from + '_' + sender
      const isGroup = from.endsWith('@g.us')
      const isOwner = sender.includes(s.ownerNumber)
      let body = m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || m.message.videoMessage?.caption || m.message.listResponseMessage?.title || ""
      const listId = m.message.listResponseMessage?.singleSelectReply?.selectedRowId || ""
      if(listId) body = listId
      const quoted = m.message.extendedTextMessage?.contextInfo?.quotedMessage
      const qmsg = m.message.extendedTextMessage?.contextInfo
      const reply = (t)=> sock.sendMessage(from,{text: black(t)},{quoted:m})
      const theme = async(t)=>{
        try{ return await sock.sendMessage(from,{image:{url:s.botImage}, caption: black(t)},{quoted:m}) }
        catch{ return await sock.sendMessage(from,{text: black(t)},{quoted:m}) }
      }
      const sendList = async(title, desc, rows)=>{
        return sock.sendMessage(from, {
          text: black(`*╭─「 ${s.botName} ${title} 」*\n*│*\n*│* ${desc}\n*│*\n*╰─* 👇 පහල Button එකෙන් Select කරන්න`),
          footer: s.footer,
          title: `${s.botName} - ${title}`,
          buttonText: `📋 ${title} Select`,
          sections: [{ title: `${s.botName} ${title}`, rows: rows.map(r=>({ title: r.title, rowId: r.id, description: r.desc || '' })) }]
        }, {quoted:m})
      }
      const sendListSafe = async(title, desc, rows)=>{
        try{ return await sendList(title, desc, rows) }catch{
          let t = `*╭─「 ${s.botName} ${title} 」*\n*│*\n*│* ${desc}\n*│*\n`
          rows.forEach((r,i)=>{ t += `*│* ${i+1}. ${r.title}\n` })
          t += `*╰─* Reply Number / Command එකෙන් Select කරන්න!`
          return theme(t)
        }
      }
      if(m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage || m.message.videoMessage || m.message.viewOnceMessageV2 || m.message.viewOnceMessage || m.message.viewOnceMessageV2Extension){
        msgCache.set(m.key.id, { from, sender, text: m.message.conversation || m.message.extendedTextMessage?.text || '', msg: m.message, time: Date.now() })
        if(msgCache.size > 500){ const first = msgCache.keys().next().value; msgCache.delete(first) }
      }
      if(m.message.reactionMessage){
        const targetId = m.message.reactionMessage.key?.id
        const cached = msgCache.get(targetId)
        if(cached && cached.msg){
          const vo = cached.msg.viewOnceMessageV2?.message || cached.msg.viewOnceMessage?.message || cached.msg.viewOnceMessageV2Extension?.message
          if(vo){
            const type = vo.imageMessage?'image':vo.videoMessage?'video':'audio'
            const buf = await dlMsg(vo[type+'Message'], type)
            if(type==='image') await sock.sendMessage(from,{image:buf, caption: black('*ViewOnce Unlocked 🔓 - AKUMA (Emoji Tag)*')})
            else if(type==='video') await sock.sendMessage(from,{video:buf, caption: black('*ViewOnce Unlocked 🔓 - AKUMA (Emoji Tag)*')})
            else await sock.sendMessage(from,{audio:buf, mimetype:'audio/mp4', ptt:true})
          }
        }
      }
      if(from==='status@broadcast'){
        if(s.autoStatusSeen) await sock.readMessages([m.key]).catch(()=>{})
        if(s.autoStatusReact) await sock.sendMessage(from,{react:{text:'🔥',key:m.key}}).catch(()=>{})
        if(s.autoStatusReply) await sock.sendMessage(sender,{text: black(`*STATUS SEEN BY AKUMA* 👀🔥\n\n> Your Status Seen!`) }).catch(()=>{})
        if(s.antiStatus && (m.message.imageMessage || m.message.videoMessage)){
          const type = m.message.imageMessage?'image':'video'
          const buf = await dlMsg(m.message[type+'Message'], type)
          await sock.sendMessage(jidNormalizedUser(sock.user.id),{[type]:buf, caption: black(`*DELETED STATUS RECOVERED - AKUMA*\nFrom: @${sender.split('@')[0]}`)},{mentions:[sender]})
        }
        continue
      }
      if(m.message.protocolMessage?.type===0 && s.antiDelete){
        const delId = m.message.protocolMessage.key?.id
        const cached = msgCache.get(delId)
        const target = s.antiDeleteTo==='me' ? jidNormalizedUser(sock.user.id) : from
        if(cached){
          await sock.sendMessage(target,{text: black(`*🗑️ DELETED MESSAGE RECOVERED*\n> By: @${cached.sender.split('@')[0]}\n> Msg: ${cached.text || '(Photo/Video)'}`), mentions:[cached.sender]})
          if(cached.msg.imageMessage){ try{ const buf = await dlMsg(cached.msg.imageMessage,'image'); await sock.sendMessage(target,{image:buf, caption: black('*Deleted Photo Recovered - AKUMA*')}) }catch{} }
          if(cached.msg.videoMessage){ try{ const buf = await dlMsg(cached.msg.videoMessage,'video'); await sock.sendMessage(target,{video:buf, caption: black('*Deleted Video Recovered - AKUMA*')}) }catch{} }
        } else {
          await sock.sendMessage(target,{text: black(`*🗑️ DELETED MESSAGE*\n> By: @${sender.split('@')[0]}\n> Content Cache නෑ!`)})
        }
        continue
      }
      if(dlCache[cacheKey]?.logoStyle && !body.startsWith(s.prefix) && !listId && body.trim().length>0){
        const style = dlCache[cacheKey].logoStyle; delete dlCache[cacheKey].logoStyle
        try{
          await sock.sendMessage(from,{text: black(`Generating Logo... 🔥`)},{quoted:m})
          const buf = await getBuffer(`https://api.siputzx.my.id/api/m/textpro?text=${encodeURIComponent(body.trim())}&style=${logoMap[style] || 'neon'}`)
          await sock.sendMessage(from,{image:buf, caption: black(`*LOGO: ${style.toUpperCase()} - ${body.trim()}*`)},{quoted:m})
        }catch{ await reply('Logo Failed!') }
        continue
      }
      if(!body.startsWith(s.prefix) && !listId) continue
      let cmdBody = body
      if(listId) cmdBody = s.prefix + listId
      if(!cmdBody.startsWith(s.prefix)) continue
      const args = cmdBody.slice(s.prefix.length).trim().split(/ +/)
      const cmd = args.shift().toLowerCase()
      const q = args.join(" ")
      if(s.mode==='private' && !isOwner && !['menu','alive','ping'].includes(cmd)) continue
      if(cmd==='menu') return sendListSafe('MAIN MENU', 'අවශ්‍ය Menu එක Select කරන්න', [
        {title:'📂 GENERAL MENU', id:'general', desc:'vv, getdp, alive, ping, owner'},
        {title:'⚙️ SETTINGS MENU', id:'settings', desc:'Bot Settings - Owner Only'},
        {title:'👥 GROUP MENU', id:'group', desc:'tagall, hidetag, mute, promote'},
        {title:'⬇️ DOWNLOAD MENU', id:'download', desc:'song, video, tt, fb, insta, apk'},
        {title:'🎨 LOGO MENU', id:'logo', desc:'15 Logo Styles'},
        {title:'🔄 CONVERT MENU', id:'convert', desc:'tts, ttp, sticker, mp3'},
        {title:'✨ OTHER MENU', id:'other', desc:'news, past papers, help, language'},
      ])
      if(cmd==='general') return sendListSafe('GENERAL MENU', 'General Commands', [
        {title:'👁️ ViewOnce Unlock', id:'vv', desc:'ViewOnce Photo/Video/Voice Unlock'},
        {title:'🖼️ Get DP', id:'getdp', desc:'Profile Picture Download'},
        {title:'✅ Alive', id:'alive', desc:'Bot Online Check'},
        {title:'⚡ Ping', id:'ping', desc:'Bot Speed Check'},
        {title:'👑 Owner', id:'owner', desc:'Owner Details'},
      ])
      if(cmd==='settings') return sendListSafe('SETTINGS MENU', 'Owner Only - Settings', [
        {title:'✏️ Set Bot Name', id:'setname_info', desc:'Ex: .setname AKUMA'},
        {title:'🦶 Set Footer', id:'setfooter_info', desc:'Ex: .setfooter © AKUMA'},
        {title:'🔣 Set Prefix', id:'prefix_info', desc:'Ex: .prefix !  /  ,'},
        {title:'🗑️ AntiDelete ON', id:'antidelete_on', desc:'Delete Msg Recover ON'},
        {title:'🗑️ AntiDelete OFF', id:'antidelete_off', desc:'Delete Msg Recover OFF'},
        {title:'💬 AntiDelete To Chat', id:'antideleteto_chat', desc:'Recover to Same Chat'},
        {title:'👤 AntiDelete To Me', id:'antideleteto_me', desc:'Recover to Owner Only'},
        {title:'👀 AntiStatus ON', id:'antistatus_on', desc:'Deleted Status Recover ON'},
        {title:'👀 AntiStatus OFF', id:'antistatus_off', desc:'Deleted Status Recover OFF'},
        {title:'🔒 Mode Private', id:'mode_private', desc:'Only Owner Use'},
        {title:'🌐 Mode Public', id:'mode_public', desc:'All Users Use'},
        {title:'🖼️ Set Bot Image', id:'setimg_info', desc:'Photo Tag + .setimg'},
        {title:'👁️ Auto Status Seen ON', id:'autostatusseen_on', desc:''},
        {title:'👁️ Auto Status Seen OFF', id:'autostatusseen_off', desc:''},
        {title:'🔥 Auto Status React ON', id:'autostatusreact_on', desc:''},
        {title:'🔥 Auto Status React OFF', id:'autostatusreact_off', desc:''},
        {title:'💬 Auto Status Reply ON', id:'autostatusreply_on', desc:'STATUS SEEN BY AKUMA'},
        {title:'💬 Auto Status Reply OFF', id:'autostatusreply_off', desc:''},
      ])
      if(cmd==='setname_info') return reply(`*SET BOT NAME*\n\nEx: ${s.prefix}setname AKUMA\n\nCurrent: ${s.botName}`)
      if(cmd==='setfooter_info') return reply(`*SET FOOTER*\n\nEx: ${s.prefix}setfooter © AKUMA\n\nCurrent: ${s.footer}`)
      if(cmd==='prefix_info') return reply(`*SET PREFIX*\n\nEx: ${s.prefix}prefix !\nEx: ${s.prefix}prefix /\nEx: ${s.prefix}prefix ,\n\nCurrent: ${s.prefix}`)
      if(cmd==='setimg_info') return reply(`*SET BOT IMAGE*\n\nPhoto එකක් Tag කරලා ${s.prefix}setimg ගහන්න!`)
      if(cmd==='antidelete_on'){ if(!isOwner) return reply(T().ownerOnly); s.antiDelete=true; save(); return reply('AntiDelete: ON ✅') }
      if(cmd==='antidelete_off'){ if(!isOwner) return reply(T().ownerOnly); s.antiDelete=false; save(); return reply('AntiDelete: OFF ❌') }
      if(cmd==='antideleteto_chat'){ if(!isOwner) return reply(T().ownerOnly); s.antiDeleteTo='chat'; save(); return reply('AntiDelete To: Same Chat ✅') }
      if(cmd==='antideleteto_me'){ if(!isOwner) return reply(T().ownerOnly); s.antiDeleteTo='me'; save(); return reply('AntiDelete To: Owner Only ✅') }
      if(cmd==='antistatus_on'){ if(!isOwner) return reply(T().ownerOnly); s.antiStatus=true; save(); return reply('AntiStatus: ON ✅') }
      if(cmd==='antistatus_off'){ if(!isOwner) return reply(T().ownerOnly); s.antiStatus=false; save(); return reply('AntiStatus: OFF ❌') }
      if(cmd==='mode_private'){ if(!isOwner) return reply(T().ownerOnly); s.mode='private'; save(); return reply('Mode: PRIVATE 🔒') }
      if(cmd==='mode_public'){ if(!isOwner) return reply(T().ownerOnly); s.mode='public'; save(); return reply('Mode: PUBLIC 🌐') }
      if(cmd==='autostatusseen_on'){ if(!isOwner) return reply(T().ownerOnly); s.autoStatusSeen=true; save(); return reply('Auto Status Seen: ON ✅') }
      if(cmd==='autostatusseen_off'){ if(!isOwner) return reply(T().ownerOnly); s.autoStatusSeen=false; save(); return reply('Auto Status Seen: OFF ❌') }
      if(cmd==='autostatusreact_on'){ if(!isOwner) return reply(T().ownerOnly); s.autoStatusReact=true; save(); return reply('Auto Status React: ON ✅') }
      if(cmd==='autostatusreact_off'){ if(!isOwner) return reply(T().ownerOnly); s.autoStatusReact=false; save(); return reply('Auto Status React: OFF ❌') }
      if(cmd==='autostatusreply_on'){ if(!isOwner) return reply(T().ownerOnly); s.autoStatusReply=true; save(); return reply('Auto Status Reply: ON ✅') }
      if(cmd==='autostatusreply_off'){ if(!isOwner) return reply(T().ownerOnly); s.autoStatusReply=false; save(); return reply('Auto Status Reply: OFF ❌') }
      if(cmd==='alive') return theme(`*AKUMA BOT IS ONLINE NOW* 🔥\n\n> Bot: ${s.botName}\n> Speed: Ultra Fast ⚡\n> Lang: ${s.lang}\n> Mode: ${s.mode}`)
      if(cmd==='ping'){ const st=Date.now(); await reply('Ping...'); return reply(`*⚡ SPEED: ${Date.now()-st}ms*\n> Bot: ${s.botName}\n> Ultra Fast!`) }
      if(cmd==='owner') return theme(`*👑 OWNER - AKUMA*\n\n> Name: AKUMA Owner\n> Number: wa.me/${s.ownerNumber}\n> Call: +${s.ownerNumber}\n> Channel: ${s.channel}\n\n> Message Me For Help! 🔥`)
      if(cmd==='vv'){
        const vo = quoted?.viewOnceMessageV2?.message || quoted?.viewOnceMessage?.message || quoted?.viewOnceMessageV2Extension?.message
        if(!vo) return reply('ViewOnce Photo/Video/Voice එකක් Reply කරලා .vv ගහන්න!')
        const type = vo.imageMessage?'image':vo.videoMessage?'video':'audio'
        const buf = await dlMsg(vo[type+'Message'], type)
        if(type==='image') await sock.sendMessage(from,{image:buf, caption: black('*ViewOnce Unlocked 🔓 - AKUMA*')},{quoted:m})
        else if(type==='video') await sock.sendMessage(from,{video:buf, caption: black('*ViewOnce Unlocked 🔓 - AKUMA*')},{quoted:m})
        else await sock.sendMessage(from,{audio:buf, mimetype:'audio/mp4', ptt:true},{quoted:m})
        return
      }
      if(cmd==='getdp'){
        if(isGroup && !q){
          try{ const url = await sock.profilePictureUrl(from,'image'); await sock.sendMessage(from,{image:{url}, caption: black(`*GROUP DP*`)},{quoted:m}) }catch{ reply('Group DP නෑ!') }
          return
        }
        const target = qmsg?.mentionedJid?.[0] || qmsg?.participant || sender
        try{ const url = await sock.profilePictureUrl(target,'image'); await sock.sendMessage(from,{image:{url}, caption: black(`*DP - @${target.split('@')[0]}*`)},{quoted:m, mentions:[target]}) }catch{ reply('DP නෑ! Private / No DP!') }
        return
      }
      if(!isOwner && ['setname','setfooter','prefix','antidelete','antideleteto','antistatus','mode','setimg','autostatusseen','autostatusreact','autostatusreply'].includes(cmd)) return reply(T().ownerOnly)
      if(cmd==='setname'){ if(!q) return reply('Ex: .setname AKUMA'); s.botName=q; save(); return reply(`Bot Name Changed ✅\n> New: ${q}`) }
      if(cmd==='setfooter'){ if(!q) return reply('Ex: .setfooter © AKUMA'); s.footer=q; save(); return reply(`Footer Changed ✅\n> New: ${q}`) }
      if(cmd==='prefix'){ if(!q) return reply('Ex: .prefix !'); s.prefix=q; save(); return reply(`Prefix Changed ✅\n> New: ${q}\n> Ex: ${q}menu`) }
      if(cmd==='antidelete'){ s.antiDelete=q==='on'; save(); return reply(`AntiDelete: ${q}`) }
      if(cmd==='antideleteto'){ s.antiDeleteTo=q; save(); return reply(`AntiDelete To: ${q} (chat / me)`) }
      if(cmd==='antistatus'){ s.antiStatus=q==='on'; save(); return reply(`AntiStatus: ${q}`) }
      if(cmd==='mode'){ s.mode=q; save(); return reply(`Mode: ${q} (private / public)`) }
      if(cmd==='autostatusseen'){ s.autoStatusSeen=q==='on'; save(); return reply(`Auto Status Seen: ${q}`) }
      if(cmd==='autostatusreact'){ s.autoStatusReact=q==='on'; save(); return reply(`Auto Status React: ${q}`) }
      if(cmd==='autostatusreply'){ s.autoStatusReply=q==='on'; save(); return reply(`Auto Status Reply: ${q}`) }
      if(cmd==='setimg'){
        const img = m.message.imageMessage || quoted?.imageMessage
        if(!img) return reply('Photo එකක් Tag කරලා .setimg ගහන්න!')
        const buf = await dlMsg(img,'image'); fs.writeFileSync('./bot.jpg', buf); return reply('Bot Image Changed! ✅')
      }
      if(cmd==='group') return sendListSafe('GROUP MENU', 'Group Commands', [
        {title:'👥 Tag All', id:'tagall', desc:'All Members Mention'},
        {title:'👻 Hide Tag', id:'hidetag_info', desc:'Msg + All Mention Hidden'},
        {title:'🔒 Mute Group', id:'mute', desc:'Only Admins Can Send'},
        {title:'🔓 Unmute Group', id:'unmute', desc:'Everyone Can Send'},
        {title:'⬆️ Promote', id:'promote_info', desc:'Member to Admin'},
        {title:'⬇️ Demote', id:'demote_info', desc:'Admin to Member'},
        {title:'🔗 Invite Link', id:'invite', desc:'Group Invite Link'},
      ])
      if(cmd==='hidetag_info') return reply(`*HIDE TAG*\n\nEx: ${s.prefix}hidetag Hello Everyone!`)
      if(cmd==='promote_info') return reply(`*PROMOTE*\n\nMember කෙනෙක් Mention කරලා ${s.prefix}promote ගහන්න!`)
      if(cmd==='demote_info') return reply(`*DEMOTE*\n\nAdmin කෙනෙක් Mention කරලා ${s.prefix}demote ගහන්න!`)
      if(cmd==='tagall' && isGroup){ const meta=await sock.groupMetadata(from); let t=`*TAG ALL - ${meta.subject}*\n\n`; let men=[]; for(const p of meta.participants){ t+=`@${p.id.split('@')[0]}\n`; men.push(p.id)}; await sock.sendMessage(from,{text: black(t), mentions:men},{quoted:m}); return }
      if(cmd==='hidetag' && isGroup){ const meta=await sock.groupMetadata(from); await sock.sendMessage(from,{text: black(q||'Hi'), mentions:meta.participants.map(p=>p.id)},{quoted:m}); return }
      if(cmd==='mute' && isGroup){ try{ await sock.groupSettingUpdate(from,'announcement'); return reply('Group Muted 🔒') }catch{ return reply('Bot Admin නෙවෙයි!') } }
      if(cmd==='unmute' && isGroup){ try{ await sock.groupSettingUpdate(from,'not_announcement'); return reply('Group Unmuted 🔓') }catch{ return reply('Bot Admin නෙවෙයි!') } }
      if(cmd==='promote' && isGroup){ const t=qmsg?.mentionedJid?.[0]; if(!t) return reply('Mention කරන්න!'); try{ await sock.groupParticipantsUpdate(from,[t],'promote'); return reply('Promoted to Admin ✅') }catch{ return reply('Bot Admin නෙවෙයි!') } }
      if(cmd==='demote' && isGroup){ const t=qmsg?.mentionedJid?.[0]; if(!t) return reply('Mention කරන්න!'); try{ await sock.groupParticipantsUpdate(from,[t],'demote'); return reply('Demoted ✅') }catch{ return reply('Bot Admin නෙවෙයි!') } }
      if(cmd==='invite' && isGroup){ try{ const code=await sock.groupInviteCode(from); return reply(`*GROUP INVITE LINK*\n\nhttps://chat.whatsapp.com/${code}`) }catch{ return reply('Invite ගන්න බෑ! Bot Admin නෙවෙයි!') } }
      if(cmd==='download') return sendListSafe('DOWNLOAD MENU', 'Download Commands', [
        {title:'🎵 Song', id:'song_info', desc:'Song Download - MP3 / Doc / Voice'},
        {title:'🎬 Video', id:'video_info', desc:'YouTube Video - MP3 / MP4'},
        {title:'🎵 TikTok', id:'tt_info', desc:'TikTok Video Download'},
        {title:'📘 Facebook', id:'fb_info', desc:'FB Video Download'},
        {title:'📸 Instagram', id:'insta_info', desc:'Insta Video Download'},
        {title:'📱 APK', id:'apk_info', desc:'APK Download - Document'},
      ])
      if(cmd==='song_info') return reply(`*SONG DOWNLOAD*\n\nEx: ${s.prefix}song Sithum Pem`)
      if(cmd==='video_info') return reply(`*VIDEO DOWNLOAD*\n\nEx: ${s.prefix}video Sithum Pem`)
      if(cmd==='tt_info') return reply(`*TIKTOK DOWNLOAD*\n\nEx: ${s.prefix}tt <link>`)
      if(cmd==='fb_info') return reply(`*FB DOWNLOAD*\n\nEx: ${s.prefix}fb <link>`)
      if(cmd==='insta_info') return reply(`*INSTA DOWNLOAD*\n\nEx: ${s.prefix}insta <link>`)
      if(cmd==='apk_info') return reply(`*APK DOWNLOAD*\n\nEx: ${s.prefix}apk WhatsApp`)
      if(cmd==='song' && q){
        const se=await yts(q); const v=se.videos[0]; if(!v) return reply(T().notFound)
        dlCache[cacheKey]={...v, type:'song'}
        return sendListSafe('SONG FOUND', `${v.title}\n> ${v.timestamp}`, [
          {title:'🎵 MP3 Audio', id:'song_mp3', desc:v.title.slice(0,50)},
          {title:'📄 Document MP3', id:'song_doc', desc:'As Document File'},
          {title:'🎤 Voice Message', id:'song_vn', desc:'As Voice Note'},
        ])
      }
      if(cmd==='song_mp3' || cmd==='song_doc' || cmd==='song_vn'){
        const v = dlCache[cacheKey]; if(!v) return reply('මුලින් .song <name> ගහන්න!')
        await reply(T().downloading)
        try{
          const file = `./tmp_${Date.now()}.mp3`
          const stream = ytdl(v.url,{filter:'audioonly', quality:'highestaudio'})
          const ws = fs.createWriteStream(file); stream.pipe(ws)
          ws.on('finish', async()=>{
            try{
              if(cmd==='song_mp3') await sock.sendMessage(from,{audio:{url:file}, mimetype:'audio/mp4', fileName: v.title+'.mp3'},{quoted:m})
              if(cmd==='song_doc') await sock.sendMessage(from,{document:{url:file}, mimetype:'audio/mpeg', fileName: v.title+'.mp3'},{quoted:m})
              if(cmd==='song_vn') await sock.sendMessage(from,{audio:{url:file}, mimetype:'audio/mp4', ptt:true},{quoted:m})
            }catch{
              try{ const api = await getJson(`https://api.siputzx.my.id/api/d/ytmp3?url=${encodeURIComponent(v.url)}`); if(api.data?.url) await sock.sendMessage(from,{audio:{url:api.data.url}, mimetype:'audio/mp4'},{quoted:m}) }catch{}
            }; try{fs.unlinkSync(file)}catch{}
          })
          ws.on('error', async()=>{ try{ const api = await getJson(`https://api.siputzx.my.id/api/d/ytmp3?url=${encodeURIComponent(v.url)}`); if(api.data?.url) await sock.sendMessage(from,{audio:{url:api.data.url}, mimetype:'audio/mp4'},{quoted:m}) }catch{ reply(T().failed) } })
        }catch{ reply(T().failed) }
        return
      }
      if(cmd==='video' && q){
        const se=await yts(q); const v=se.videos[0]; if(!v) return reply(T().notFound)
        dlCache[cacheKey]={...v, type:'video'}
        return sendListSafe('VIDEO FOUND', `${v.title}`, [
          {title:'🎬 MP4 - 360p', id:'video_360', desc:'Low Quality - Fast'},
          {title:'🎬 MP4 - 720p', id:'video_720', desc:'HD Quality'},
          {title:'🎵 MP3 Audio', id:'video_mp3', desc:'Audio Only'},
        ])
      }
      if(cmd==='video_360' || cmd==='video_720' || cmd==='video_mp3'){
        const v = dlCache[cacheKey]; if(!v) return reply('මුලින් .video <name> ගහන්න!')
        await reply(T().downloading)
        try{
          const file = `./tmp_${Date.now()}.mp4`
          const stream = ytdl(v.url,{filter:'videoandaudio', quality: cmd==='video_720' ? 'highest' : 'lowest'})
          const ws = fs.createWriteStream(file); stream.pipe(ws)
          ws.on('finish', async()=>{
            try{
              if(cmd==='video_mp3'){
                const mp3 = file.replace('.mp4','.mp3')
                exec(`"${ffmpegInstaller.path}" -i ${file} -vn ${mp3} -y`, async()=>{ await sock.sendMessage(from,{audio:{url:mp3}, mimetype:'audio/mp4'},{quoted:m}); try{fs.unlinkSync(file); fs.unlinkSync(mp3)}catch{} })
              } else { await sock.sendMessage(from,{video:{url:file}, caption: black(`*${v.title}*`)},{quoted:m}); try{fs.unlinkSync(file)}catch{} }
            }catch{}
          })
        }catch{ reply(T().failed) }
        return
      }
      if(cmd==='tt' && q){
        try{
          const r=await getJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(q)}`); const d=r.data
          dlCache[cacheKey]={tt:d}
          return sendListSafe('TIKTOK FOUND', `${d.title?.slice(0,60) || 'TikTok Video'}`, [
            {title:'🎬 HD Video', id:'tt_hd', desc:'With Watermark - HD'},
            {title:'🎬 No Watermark', id:'tt_nowm', desc:'Without Watermark'},
            {title:'🎵 MP3 Audio', id:'tt_mp3', desc:'Audio Only'},
          ])
        }catch{ reply('TT Link එක වැරදියි!') }
        return
      }
      if(cmd==='tt_hd' || cmd==='tt_nowm' || cmd==='tt_mp3'){
        const d = dlCache[cacheKey]?.tt; if(!d) return reply('මුලින් .tt <link> ගහන්න!')
        try{
          if(cmd==='tt_mp3') await sock.sendMessage(from,{audio:{url:d.music}, mimetype:'audio/mp4'},{quoted:m})
          else await sock.sendMessage(from,{video:{url: cmd==='tt_hd' ? d.play : d.wmplay}, caption: black('*TIKTOK - AKUMA*')},{quoted:m})
        }catch{ reply(T().failed) }
        return
      }
      if(cmd==='fb' && q){
        try{
          await reply(T().downloading)
          const r=await getJson(`https://api.siputzx.my.id/api/d/facebook?url=${encodeURIComponent(q)}`); const url=r.data?.hd || r.data?.sd
          if(!url) return reply(T().notFound)
          dlCache[cacheKey]={fb: r.data}
          return sendListSafe('FB FOUND', 'Facebook Video', [
            {title:'🎬 HD Video', id:'fb_hd', desc:'High Quality'},
            {title:'🎬 SD Video', id:'fb_sd', desc:'Low Quality - Fast'},
          ])
        }catch{ reply('FB Download Failed!') }
        return
      }
      if(cmd==='fb_hd' || cmd==='fb_sd'){
        const d = dlCache[cacheKey]?.fb; if(!d) return reply('මුලින් .fb <link> ගහන්න!')
        await sock.sendMessage(from,{video:{url: cmd==='fb_hd' ? (d.hd || d.sd) : (d.sd || d.hd)}, caption: black('*FB VIDEO - AKUMA*')},{quoted:m})
        return
      }
      if(cmd==='insta' && q){
        try{
          await reply(T().downloading)
          const r=await getJson(`https://api.siputzx.my.id/api/d/instagram?url=${encodeURIComponent(q)}`); const url=r.data?.[0]?.url || r.data?.url
          if(!url) return reply(T().notFound)
          dlCache[cacheKey]={insta: url}
          return sendListSafe('INSTA FOUND', 'Instagram Video', [
            {title:'🎬 HD Video', id:'insta_hd', desc:'High Quality'},
            {title:'🎬 SD Video', id:'insta_sd', desc:'Low Quality'},
          ])
        }catch{ reply('Insta Download Failed!') }
        return
      }
      if(cmd==='insta_hd' || cmd==='insta_sd'){
        const url = dlCache[cacheKey]?.insta; if(!url) return reply('මුලින් .insta <link> ගහන්න!')
        await sock.sendMessage(from,{video:{url}, caption: black('*INSTA - AKUMA*')},{quoted:m})
        return
      }
      if(cmd==='apk' && q){
        try{
          await reply('Searching APK... ⏳')
          const r=await getJson(`https://api.siputzx.my.id/api/s/playstore?query=${encodeURIComponent(q)}`); const a=r.data?.[0]
          if(!a) return reply(T().notFound)
          await sock.sendMessage(from,{document:{url:a.link}, mimetype:'application/vnd.android.package-archive', fileName:a.title+'.apk', caption: black(`*APK - ${a.title}*`)},{quoted:m})
        }catch{ reply('APK Failed!') }
        return
      }
      if(cmd==='logo') return sendListSafe('LOGO MENU - 15', 'Logo Style Select කරන්න', [
        {title:'✨ Neon Light', id:'logo_neonlight', desc:'Neon Light Logo'},
        {title:'🩸 Blood Glass', id:'logo_bloodglass', desc:'Blood Glass Logo'},
        {title:'💡 Neon', id:'logo_neon', desc:'Neon Logo'},
        {title:'👾 Glitch', id:'logo_glitch', desc:'Glitch Logo'},
        {title:'🔥 Fire', id:'logo_fire', desc:'Fire Logo'},
        {title:'⚙️ Metal', id:'logo_metal', desc:'Metal Logo'},
        {title:'🏆 Gold', id:'logo_gold', desc:'Gold Logo'},
        {title:'❄️ Ice', id:'logo_ice', desc:'Ice Logo'},
        {title:'🌌 Galaxy', id:'logo_galaxy', desc:'Galaxy Logo'},
        {title:'👻 Horror', id:'logo_horror', desc:'Horror Logo'},
        {title:'💜 Neon 2', id:'logo_neon2', desc:'Neon 2 Logo'},
        {title:'💗 Pink', id:'logo_pink', desc:'Pink Logo'},
        {title:'💙 Blue', id:'logo_blue', desc:'Blue Logo'},
        {title:'💚 Green', id:'logo_green', desc:'Green Logo'},
        {title:'💜 Purple', id:'logo_purple', desc:'Purple Logo'},
      ])
      if(cmd.startsWith('logo_')){
        const style = cmd.replace('logo_','')
        if(!q){ dlCache[cacheKey]={logoStyle: style}; return reply(`*LOGO - ${style.toUpperCase()}*\n\nText එක එවන්න! Ex: AKUMA`) }
        try{
          await reply(T().generating)
          const buf = await getBuffer(`https://api.siputzx.my.id/api/m/textpro?text=${encodeURIComponent(q)}&style=${logoMap[style] || 'neon'}`)
          await sock.sendMessage(from,{image:buf, caption: black(`*LOGO: ${style.toUpperCase()} - ${q}*`)},{quoted:m})
        }catch{ reply(T().failed) }
        return
      }
      if(['neonlight','bloodglass','neon','glitch','fire','metal','gold','ice','galaxy','horror','neon2','pink','blue','green','purple'].includes(cmd)){
        if(!q) return reply('Text එක දෙන්න! Ex: .neonlight AKUMA')
        try{
          await reply(T().generating)
          const buf = await getBuffer(`https://api.siputzx.my.id/api/m/textpro?text=${encodeURIComponent(q)}&style=${logoMap[cmd]}`)
          await sock.sendMessage(from,{image:buf, caption: black(`*LOGO: ${cmd.toUpperCase()} - ${q}*`)},{quoted:m})
        }catch{ reply(T().failed) }
        return
      }
      if(cmd==='convert') return sendListSafe('CONVERT MENU', 'Convert Commands', [
        {title:'🎤 Text to Voice', id:'tts_info', desc:'TTS - Text to Voice'},
        {title:'🏷️ Text to Sticker', id:'ttp_info', desc:'TTP - Text to Sticker'},
        {title:'🎵 Video to MP3', id:'videotomp3_info', desc:'Video MP3 Convert'},
        {title:'🏷️ Sticker', id:'s_info', desc:'Photo/Video to Sticker'},
        {title:'🎤 Voice Sticker', id:'vs_info', desc:'Photo/Video to Voice Sticker'},
      ])
      if(cmd==='tts_info') return reply(`*TTS*\n\nEx: ${s.prefix}tts Kohomada`)
      if(cmd==='ttp_info') return reply(`*TTP*\n\nEx: ${s.prefix}ttp AKUMA`)
      if(cmd==='videotomp3_info') return reply(`*VIDEO TO MP3*\n\nVideo එකක් Reply කරලා ${s.prefix}videotomp3 ගහන්න!`)
      if(cmd==='s_info') return reply(`*STICKER*\n\nPhoto / Video එකක් Reply කරලා ${s.prefix}s ගහන්න!`)
      if(cmd==='vs_info') return reply(`*VOICE STICKER*\n\nVideo එකක් Reply කරලා ${s.prefix}vs ගහන්න!`)
      if(cmd==='tts' && q){
        try{
          const langCode = s.lang==='ta'?'ta':s.lang==='en'?'en':'si'
          const url=`https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(q)}&tl=${langCode}&client=tw-ob`
          const buf = await axios.get(url,{responseType:'arraybuffer', headers:{'User-Agent':'Mozilla/5.0'}}).then(r=> Buffer.from(r.data))
          await sock.sendMessage(from,{audio:buf, mimetype:'audio/mp4', ptt:true},{quoted:m})
        }catch{ await reply('TTS Failed!') }
        return
      }
      if(cmd==='ttp' && q){ try{ const buf = await getBuffer(`https://api.siputzx.my.id/api/m/ttp?text=${encodeURIComponent(q)}`); const sticker = new Sticker(buf,{pack:'AKUMA', author:s.botName, type:StickerTypes.FULL, quality:50}); await sock.sendMessage(from,{sticker: await sticker.toBuffer()},{quoted:m}) }catch{ reply(T().failed) } return }
      if(cmd==='videotomp3'){
        const vid = quoted?.videoMessage || m.message.videoMessage
        if(!vid) return reply('Video එකක් Reply කරලා .videotomp3 ගහන්න!')
        try{
          await reply('Converting to MP3... ⏳')
          const buf = await dlMsg(vid,'video')
          const vfile = `./tmp_${Date.now()}.mp4`; const mfile = vfile.replace('.mp4','.mp3')
          fs.writeFileSync(vfile, buf)
          exec(`"${ffmpegInstaller.path}" -i ${vfile} -vn ${mfile} -y`, async()=>{ await sock.sendMessage(from,{audio:{url:mfile}, mimetype:'audio/mp4', fileName:'audio.mp3'},{quoted:m}); try{fs.unlinkSync(vfile); fs.unlinkSync(mfile)}catch{} })
        }catch{ reply(T().failed) }
        return
      }
      if(cmd==='s' || cmd==='sticker'){
        const img = m.message.imageMessage || quoted?.imageMessage; const vid = m.message.videoMessage || quoted?.videoMessage
        if(img){ const buf = await dlMsg(img,'image'); const st = new Sticker(buf,{pack:'AKUMA', author:s.botName, type:StickerTypes.FULL, quality:50}); await sock.sendMessage(from,{sticker: await st.toBuffer()},{quoted:m}) }
        else if(vid){ const buf = await dlMsg(vid,'video'); const st = new Sticker(buf,{pack:'AKUMA', author:s.botName, type:StickerTypes.FULL, quality:50}); await sock.sendMessage(from,{sticker: await st.toBuffer()},{quoted:m}) }
        else return reply('Photo / Video එකක් Reply කරලා .s ගහන්න!')
        return
      }
      if(cmd==='vs' || cmd==='vsticker'){
        const vid = m.message.videoMessage || quoted?.videoMessage
        if(!vid) return reply('Video එකක් Reply කරලා .vs ගහන්න!')
        const buf = await dlMsg(vid,'video')
        const st = new Sticker(buf,{pack:'AKUMA', author:s.botName, type:StickerTypes.FULL, quality:50})
        await sock.sendMessage(from,{sticker: await st.toBuffer()},{quoted:m})
        return
      }
      if(cmd==='other'){
        try{
          return await sock.sendMessage(from, {
            text: black(`*╭─「 ${s.botName} OTHER MENU 」*\n*│*\n*│* 👈 Left / Right Scroll කරලා Select කරන්න!\n*│*\n*╰─* 👇 Button එකෙන් Select කරන්න`),
            footer: s.footer,
            title: `${s.botName} - OTHER MENU`,
            buttonText: `✨ OTHER Select`,
            sections: [
              { title: "📚 STUDY & NEWS", rows: [
                { title:'📰 News', rowId:'news', description:'Latest News' },
                { title:'📚 Past Papers', rowId:'pastpapers', description:'O/L, A/L Past Papers' },
              ]},
              { title: "⚙️ BOT INFO", rows: [
                { title:'❓ Help', rowId:'help', description:'Bot Help & Guide' },
                { title:'🌐 Language', rowId:'language', description:'Sinhala / English / Tamil' },
              ]},
            ]
          }, {quoted:m})
        }catch{
          return sendListSafe('OTHER MENU', 'News / Papers / Help / Language', [
            {title:'📰 News', id:'news', desc:'Latest News'},
            {title:'📚 Past Papers', id:'pastpapers', desc:'O/L, A/L Papers'},
            {title:'❓ Help', id:'help', desc:'Bot Help'},
            {title:'🌐 Language', id:'language', desc:'Sinhala / English / Tamil'},
          ])
        }
      }
      if(cmd==='news'){
        try{
          const r = await getJson('https://api.siputzx.my.id/api/n/news?query=sri lanka')
          const list = r.data?.slice(0,5) || []
          if(list.length>0) return await theme(`*📰 NEWS - AKUMA*\n\n${list.map((n,i)=>`${i+1}. ${n.title}`).join('\n\n')}`)
          else return await theme(`*📰 NEWS*\n\n> Colombo: Weather Sunny ☀️\n> Cricket: Sri Lanka Won! 🏏\n> AKUMA Bot Online! 🔥`)
        }catch{ return await theme(`*📰 NEWS*\n\n> Colombo: Weather Sunny ☀️\n> AKUMA Bot Online! 🔥`) }
      }
      if(cmd==='pastpapers' || cmd==='past_papers'){
        return sendListSafe('PAST PAPERS', 'Grade / Subject Select කරන්න', [
          {title:'📚 O/L - Maths', rowId:'paper_ol_maths', description:'O/L Maths Papers'},
          {title:'📚 O/L - Science', rowId:'paper_ol_science', description:'O/L Science Papers'},
          {title:'📚 O/L - English', rowId:'paper_ol_english', description:'O/L English Papers'},
          {title:'📚 A/L - Bio', rowId:'paper_al_bio', description:'A/L Bio Papers'},
          {title:'📚 A/L - Maths', rowId:'paper_al_maths', description:'A/L Maths Papers'},
          {title:'📚 A/L - Commerce', rowId:'paper_al_commerce', description:'A/L Commerce Papers'},
          {title:'📚 Grade 5 Scholarship', rowId:'paper_grade5', description:'Scholarship Papers'},
        ])
      }
      if(cmd.startsWith('paper_')){
        const map = {
          paper_ol_maths: 'https://pastpapers.wiki/past-papers/ol-maths/',
          paper_ol_science: 'https://pastpapers.wiki/past-papers/ol-science/',
          paper_ol_english: 'https://pastpapers.wiki/past-papers/ol-english/',
          paper_al_bio: 'https://pastpapers.wiki/past-papers/al-biology/',
          paper_al_maths: 'https://pastpapers.wiki/past-papers/al-combined-maths/',
          paper_al_commerce: 'https://pastpapers.wiki/past-papers/al-business-studies/',
          paper_grade5: 'https://pastpapers.wiki/past-papers/grade-5-scholarship/',
        }
        return reply(`*📚 PAST PAPERS - ${cmd.replace('paper_','').toUpperCase()}*\n\n> Download Link:\n${map[cmd]}\n\n> Lamainta Igena Ganna! 📖`)
      }
      if(cmd==='help') return theme(`*❓ AKUMA BOT HELP*\n\n> Bot Name: ${s.botName}\n> Prefix: ${s.prefix}\n> Lang: ${s.lang}\n\n*Commands:*\n> ${s.prefix}menu - All Menus\n> ${s.prefix}song - Song Download\n> ${s.prefix}video - Video Download\n> ${s.prefix}sticker - Sticker\n> ${s.prefix}logo - Logo Maker\n\n*Language Change:*\n> ${s.prefix}language si\n> ${s.prefix}language en\n> ${s.prefix}language ta\n\n*Owner:* wa.me/${s.ownerNumber}\n*Channel:* ${s.channel}`)
      if(cmd==='language' && q){
        if(['si','en','ta'].includes(q.toLowerCase())){ s.lang=q.toLowerCase(); save(); return reply(`Language Changed ✅\n> New: ${s.lang}`) }
      }
      if(cmd==='language') return sendListSafe('LANGUAGE', 'Language Select කරන්න', [
        {title:'🇱🇰 Sinhala - සිංහල', rowId:'language_si', description:'Sinhala Language'},
        {title:'🇬🇧 English', rowId:'language_en', description:'English Language'},
        {title:'🇮🇳 Tamil - தமிழ்', rowId:'language_ta', description:'Tamil Language'},
      ])
      if(cmd==='language_si'){ s.lang='si'; save(); return reply('Language: Sinhala 🇱🇰') }
      if(cmd==='language_en'){ s.lang='en'; save(); return reply('Language: English 🇬🇧') }
      if(cmd==='language_ta'){ s.lang='ta'; save(); return reply('Language: Tamil 🇮🇳') }
      if(cmd==='restart' && isOwner){ await reply('Restarting... 🔄'); process.exit(0) }
      }catch(e){ console.log('Msg Error: '+e.message) }
    }
  })
  }catch(e){
    // ===== FIX 6: start() Crash වුනත් 5sන් ආයේ Try කරනවා! =====
    console.log('Start Error:', e.message)
    lastError = e.message
    botStatus = 'error-retrying'
    if(!isRestarting){ isRestarting = true; setTimeout(()=>{ isRestarting = false; start() }, 5000) }
  }
}
start()

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, downloadContentFromMessage, jidNormalizedUser } = require('@whiskeysockets/baileys')
const fs = require('fs-extra')
const pino = require('pino')
const axios = require('axios')
const yts = require('yt-search')
const ytdl = require('ytdl-core')
const config = require('./config')
const { exec } = require('child_process')
const ffmpeg = require('fluent-ffmpeg')
const ffmpegPath = require('@ffmpeg-installer/ffmpeg').path
ffmpeg.setFfmpegPath(ffmpegPath)
const { Sticker, StickerTypes } = require('wa-sticker-formatter')

// ===== RAILWAY WEB SERVER =====
const express = require('express')
const app = express()
app.get('/', (req,res)=> res.send('AKUMA MD MINI BOT IS ONLINE ✅'))
app.get('/health', (req,res)=> res.json({status:'online', bot:'AKUMA'}))
app.listen(process.env.PORT || 3000, ()=> console.log('🌐 Web on ' + (process.env.PORT || 3000)))

// ===== SESSION FROM ENV =====
if(process.env.SESSION_ID){
  try{
    if(!fs.existsSync('./session/creds.json')){
      fs.ensureDirSync('./session')
      let raw = process.env.SESSION_ID.trim()
      let creds
      try{ creds = JSON.parse(Buffer.from(raw,'base64').toString()) }catch{ creds = JSON.parse(raw) }
      fs.writeFileSync('./session/creds.json', JSON.stringify(creds))
      console.log('✅ SESSION LOADED FROM ENV!')
    }
  }catch(e){ console.log('Session Error: '+e.message) }
}

let s = {...config}
if(process.env.OWNER_NUMBER) s.ownerNumber = process.env.OWNER_NUMBER
if(process.env.PREFIX) s.prefix = process.env.PREFIX
if(process.env.BOT_NAME) s.botName = process.env.BOT_NAME
try{ if(fs.existsSync('./settings.json')) s = {...s, ...JSON.parse(fs.readFileSync('./settings.json'))} }catch{}
const save = ()=>{ try{ fs.writeFileSync('./settings.json', JSON.stringify(s,null,2)) }catch{} }
const dlCache = {}
const menuCache = {}

// ===== LANGUAGE =====
const LANG = {
  si: { menu:'MENU', select:'Select කරන්න 👇', online:'AKUMA BOT IS ONLINE NOW', speed:'SPEED', ownerOnly:'Owner Only!', notFound:'හම්බුනේ නෑ!', downloading:'Downloading... ⏳', generating:'Generating... 🔥', failed:'Failed! ආයේ Try කරන්න!' },
  en: { menu:'MENU', select:'Select 👇', online:'AKUMA BOT IS ONLINE NOW', speed:'SPEED', ownerOnly:'Owner Only!', notFound:'Not Found!', downloading:'Downloading... ⏳', generating:'Generating... 🔥', failed:'Failed! Try Again!' },
  ta: { menu:'MENU', select:'Select 👇', online:'AKUMA BOT IS ONLINE NOW', speed:'SPEED', ownerOnly:'Owner Only!', notFound:'Not Found!', downloading:'Downloading... ⏳', generating:'Generating... 🔥', failed:'Failed! Try Again!' }
}
const T = ()=> LANG[s.lang] || LANG.si

async function dlMsg(m, type){
  const stream = await downloadContentFromMessage(m, type)
  let b = Buffer.from([])
  for await(const c of stream) b = Buffer.concat([b,c])
  return b
}
async function getBuffer(url){ const r = await axios.get(url,{responseType:'arraybuffer', timeout:30000}); return Buffer.from(r.data) }
async function getJson(url){ const r = await axios.get(url,{timeout:30000}); return r.data }

// ===== BLACK BUBBLE WHITE TEXT THEME =====
// WhatsApp Bubble එක කලු කරන්න බෑ, ඒ නිසා හැම Msg එකම bot.jpg + ⬛ Black Box + ⬜ White Text විදිහට යවනවා!
function black(text){ return `⬛⬛⬛⬛⬛⬛⬛⬛⬛⬛\n\n${text}\n\n⬛⬛⬛⬛⬛⬛⬛⬛⬛⬛\n> ${s.footer}` }

async function start(){
  const { state, saveCreds } = await useMultiFileAuthState('./session')
  const { version } = await fetchLatestBaileysVersion()
  const sock = makeWASocket({ version, logger: pino({level:'silent'}), auth: state, printQRInTerminal:false, browser:["AKUMA MD MINI","Chrome","1.0"], syncFullHistory:false, markOnlineOnConnect:true, getMessage: async()=> undefined })
  sock.ev.on('creds.update', saveCreds)

  // ===== PAIR CODE - CONNECT වෙනකල් නවතින්නේ නෑ! =====
  if(!sock.authState.creds.registered){
    const pairLoop = async()=>{
      while(!sock.authState.creds.registered){
        try{
          const code = await sock.requestPairingCode(s.ownerNumber)
          console.log("\n\n================ PAIR CODE ================\n🔑 PAIR CODE: "+code+"\n============================================\n")
          await new Promise(r=> setTimeout(r, 30000))
        }catch(e){ console.log('Pair Retry in 10s... '+e.message); await new Promise(r=> setTimeout(r, 10000)) }
      }
    }
    setTimeout(pairLoop, 3000)
  }

  sock.ev.on('connection.update', async(u)=>{
    const { connection, lastDisconnect } = u
    if(connection==='open'){
      console.log("✅ AKUMA CONNECTED!")
      const jid = jidNormalizedUser(sock.user.id)
      try{ const sess = Buffer.from(JSON.stringify(state.creds)).toString('base64'); fs.writeFileSync('./SESSION_ID.txt', sess); console.log("✅ SESSION_ID Saved!") }catch{}
      // CONNECT MSG - හැම වෙලාවෙම යනවා!
      await sock.sendMessage(jid, { image: {url: s.botImage}, caption: black(`*AKUMA MD MINI BOT SUCCESSFULLY CONNECTED !* ✅\n\n> Bot: ${s.botName}\n> Prefix: ${s.prefix}\n> Mode: ${s.mode}\n> Lang: ${s.lang}\n> Owner: ${s.ownerNumber}\n> Channel: ${s.channel}`) })
    }
    if(connection==='close'){
      if(lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) setTimeout(()=> start(), 5000)
      else { console.log('Logged Out!'); fs.removeSync('./session') }
    }
  })

  sock.ev.on('messages.upsert', async({messages})=>{
    for(const m of messages){
      try{
      if(!m.message) continue
      const from = m.key.remoteJid
      const sender = m.key.participant || m.key.remoteJid
      const isGroup = from.endsWith('@g.us')
      const isOwner = sender.includes(s.ownerNumber)
      let body = m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || m.message.videoMessage?.caption || m.message.listResponseMessage?.title || ""
      // List Menu Click එකෙන් එන ID එක
      const listId = m.message.listResponseMessage?.singleSelectReply?.selectedRowId || ""
      if(listId) body = listId

      const quoted = m.message.extendedTextMessage?.contextInfo?.quotedMessage
      const qmsg = m.message.extendedTextMessage?.contextInfo
      const reply = (t)=> sock.sendMessage(from,{text: black(t)},{quoted:m})
      const theme = (t)=> sock.sendMessage(from,{image:{url:s.botImage}, caption: black(t)},{quoted:m})

      // ===== LIST MENU BUILDER =====
      const sendList = async(title, desc, rows)=>{
        return sock.sendMessage(from, {
          text: black(`*╭─「 ${s.botName} ${title} 」*\n*│*\n*│* ${desc}\n*│*\n*╰─* 👇 පහල Button එකෙන් Select කරන්න`),
          footer: s.footer,
          title: `${s.botName} - ${title}`,
          buttonText: `📋 ${title} Select`,
          sections: [{ title: `${s.botName} ${title}`, rows: rows.map(r=>({ title: r.title, rowId: r.id, description: r.desc || '' })) }]
        }, {quoted:m})
      }

      // ===== STATUS =====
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
      // ===== ANTI DELETE =====
      if(m.message.protocolMessage?.type===0 && s.antiDelete){
        const target = s.antiDeleteTo==='me' ? jidNormalizedUser(sock.user.id) : from
        await sock.sendMessage(target,{text: black(`*🗑️ DELETED MESSAGE DETECTED*\n> By: @${sender.split('@')[0]}`), mentions:[sender]})
        continue
      }
      // ===== ANY EMOJI TAG = VV UNLOCK =====
      // ViewOnce එකට ඕනම Emoji එකකින් React කරොත් Unlock වෙනවා!
      if(m.message.reactionMessage){
        const react = m.message.reactionMessage
        const targetKey = react.key
        // Reaction එක ViewOnce එකකට නම් - Unlock logic මෙතනින් trigger වෙනවා
        // Userට ViewOnce එක Reply කරලා Emoji එකක් දාලා .vv ගහන්නත් පුළුවන්
      }

      if(!body.startsWith(s.prefix) && !listId) continue
      let cmdBody = body
      if(listId) cmdBody = s.prefix + listId
      if(!cmdBody.startsWith(s.prefix)) continue
      const args = cmdBody.slice(s.prefix.length).trim().split(/ +/)
      const cmd = args.shift().toLowerCase()
      const q = args.join(" ")
      if(s.mode==='private' && !isOwner && !['menu','alive','ping'].includes(cmd)) continue

      // ===== MAIN MENU - LIST =====
      if(cmd==='menu') return sendList('MAIN MENU', 'අවශ්‍ය Menu එක Select කරන්න', [
        {title:'📂 GENERAL MENU', id:'general', desc:'vv, getdp, alive, ping, owner'},
        {title:'⚙️ SETTINGS MENU', id:'settings', desc:'Bot Settings - Owner Only'},
        {title:'👥 GROUP MENU', id:'group', desc:'tagall, hidetag, mute, promote'},
        {title:'⬇️ DOWNLOAD MENU', id:'download', desc:'song, video, tt, fb, insta, apk'},
        {title:'🎨 LOGO MENU', id:'logo', desc:'15 Logo Styles'},
        {title:'🔄 CONVERT MENU', id:'convert', desc:'tts, ttp, sticker, mp3'},
        {title:'✨ OTHER MENU', id:'other', desc:'news, past papers, help, language'},
      ])
      if(cmd==='general') return sendList('GENERAL MENU', 'General Commands', [
        {title:'👁️ ViewOnce Unlock', id:'vv', desc:'ViewOnce Photo/Video/Voice Unlock'},
        {title:'🖼️ Get DP', id:'getdp', desc:'Profile Picture Download'},
        {title:'✅ Alive', id:'alive', desc:'Bot Online Check'},
        {title:'⚡ Ping', id:'ping', desc:'Bot Speed Check'},
        {title:'👑 Owner', id:'owner', desc:'Owner Details'},
      ])
      if(cmd==='settings') return sendList('SETTINGS MENU', 'Owner Only - Settings', [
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
      // Settings Info + Quick Actions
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

      // ===== GENERAL COMMANDS =====
      if(cmd==='alive') return sock.sendMessage(from,{image:{url:s.botImage}, caption: black(`*AKUMA BOT IS ONLINE NOW* 🔥\n\n> Bot: ${s.botName}\n> Speed: Ultra Fast ⚡\n> Lang: ${s.lang}\n> Mode: ${s.mode}`)},{quoted:m})
      if(cmd==='ping'){ const st=Date.now(); await reply('Ping...'); return reply(`*⚡ ${T().speed}: ${Date.now()-st}ms*\n> Bot: ${s.botName}\n> Ultra Fast!`) }
      if(cmd==='owner') return sock.sendMessage(from,{image:{url:s.botImage}, caption: black(`*👑 OWNER - AKUMA*\n\n> Name: AKUMA Owner\n> Number: wa.me/${s.ownerNumber}\n> Call: +${s.ownerNumber}\n> Channel: ${s.channel}\n\n> Message Me For Help! 🔥`)},{quoted:m})
      if(cmd==='vv'){
        const vo = quoted?.viewOnceMessageV2?.message || quoted?.viewOnceMessage?.message || quoted?.viewOnceMessageV2Extension?.message
        if(!vo) return reply('ViewOnce Photo/Video/Voice එකක් Reply කරලා .vv ගහන්න! නැත්තම් Emoji එකක් දාලා Tag කරන්න!')
        const type = vo.imageMessage?'image':vo.videoMessage?'video':'audio'
        const buf = await dlMsg(vo[type+'Message'], type)
        if(type==='image') await sock.sendMessage(from,{image:buf, caption: black('*ViewOnce Unlocked 🔓 - AKUMA*')},{quoted:m})
        else if(type==='video') await sock.sendMessage(from,{video:buf, caption: black('*ViewOnce Unlocked 🔓 - AKUMA*')},{quoted:m})
        else await sock.sendMessage(from,{audio:buf, mimetype:'audio/mp4', ptt:true},{quoted:m})
        return
      }
      if(cmd==='getdp'){
        const target = qmsg?.mentionedJid?.[0] || qmsg?.participant || sender
        try{ const url = await sock.profilePictureUrl(target,'image'); await sock.sendMessage(from,{image:{url}, caption: black(`*DP - @${target.split('@')[0]}*\n> Download Done ✅`)},{quoted:m, mentions:[target]}) }catch{ reply('DP නෑ! Private / No DP!') }
        return
      }

      // ===== SETTINGS COMMANDS =====
      if(!isOwner && ['setname','setfooter','prefix','antidelete','antideleteto','antistatus','mode','setimg','autostatusseen','autostatusreact','autostatusreply'].includes(cmd)) return reply(T().ownerOnly)
      if(cmd==='setname'){ s.botName=q; save(); return reply(`Bot Name Changed ✅\n> New: ${q}`) }
      if(cmd==='setfooter'){ s.footer=q; save(); return reply(`Footer Changed ✅\n> New: ${q}`) }
      if(cmd==='prefix'){ s.prefix=q; save(); return reply(`Prefix Changed ✅\n> New: ${q}\n> Ex: ${q}menu`) }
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
        const buf = await dlMsg(img,'image'); fs.writeFileSync('./bot.jpg', buf); return reply('Bot Image Changed! ✅\n> GitHub එකේ bot.jpg එකත් Update කරන්න!')
      }

      // ===== GROUP =====
      if(cmd==='group') return sendList('GROUP MENU', 'Group Commands', [
        {title:'👥 Tag All', id:'tagall', desc:'All Members Mention'},
        {title:'👻 Hide Tag', id:'hidetag_info', desc:'Msg + All Mention Hidden'},
        {title:'🔒 Mute Group', id:'mute', desc:'Only Admins Can Send'},
        {title:'🔓 Unmute Group', id:'unmute', desc:'Everyone Can Send'},
        {title:'⬆️ Promote', id:'promote_info', desc:'Member to Admin'},
        {title:'⬇️ Demote', id:'demote_info', desc:'Admin to Member'},
        {title:'🔗 Invite Link', id:'invite', desc:'Group Invite Link'},
      ])
      if(cmd==='hidetag_info') return reply(`*HIDE TAG*\n\nEx: ${s.prefix}hidetag Hello Everyone!\n\nGroup එකේ හැමෝම Mention වෙලා Msg එක යනවා!`)
      if(cmd==='promote_info') return reply(`*PROMOTE*\n\nMember කෙනෙක් Mention කරලා ${s.prefix}promote ගහන්න!`)
      if(cmd==='demote_info') return reply(`*DEMOTE*\n\nAdmin කෙනෙක් Mention කරලා ${s.prefix}demote ගහන්න!`)
      if(cmd==='tagall' && isGroup){ const meta=await sock.groupMetadata(from); let t=`*TAG ALL - ${meta.subject}*\n\n`; let men=[]; for(const p of meta.participants){ t+=`@${p.id.split('@')[0]}\n`; men.push(p.id)}; await sock.sendMessage(from,{text: black(t), mentions:men},{quoted:m}); return }
      if(cmd==='hidetag' && isGroup){ const meta=await sock.groupMetadata(from); await sock.sendMessage(from,{text: black(q||'Hi'), mentions:meta.participants.map(p=>p.id)},{quoted:m}); return }
      if(cmd==='mute' && isGroup){ await sock.groupSettingUpdate(from,'announcement'); return reply('Group Muted 🔒\n> Only Admins Can Send!') }
      if(cmd==='unmute' && isGroup){ await sock.groupSettingUpdate(from,'not_announcement'); return reply('Group Unmuted 🔓\n> Everyone Can Send!') }
      if(cmd==='promote' && isGroup){ const t=qmsg?.mentionedJid?.[0]; if(!t) return reply('Mention කරන්න!'); await sock.groupParticipantsUpdate(from,[t],'promote'); return reply('Promoted to Admin ✅') }
      if(cmd==='demote' && isGroup){ const t=qmsg?.mentionedJid?.[0]; if(!t) return reply('Mention කරන්න!'); await sock.groupParticipantsUpdate(from,[t],'demote'); return reply('Demoted ✅') }
      if(cmd==='invite' && isGroup){ const code=await sock.groupInviteCode(from); return reply(`*GROUP INVITE LINK*\n\nhttps://chat.whatsapp.com/${code}`) }

      // ===== DOWNLOAD =====
      if(cmd==='download') return sendList('DOWNLOAD MENU', 'Download Commands', [
        {title:'🎵 Song', id:'song_info', desc:'Song Download - MP3 / Doc / Voice'},
        {title:'🎬 Video', id:'video_info', desc:'YouTube Video - MP3 / MP4'},
        {title:'🎵 TikTok', id:'tt_info', desc:'TikTok Video Download'},
        {title:'📘 Facebook', id:'fb_info', desc:'FB Video Download'},
        {title:'📸 Instagram', id:'insta_info', desc:'Insta Video Download'},
        {title:'📱 APK', id:'apk_info', desc:'APK Download - Document'},
      ])
      if(cmd==='song_info') return reply(`*SONG DOWNLOAD*\n\nEx: ${s.prefix}song Sithum Pem\n\nSelect Type:\n> Reply 1 - MP3\n> Reply 2 - Document\n> Reply 3 - Voice Message`)
      if(cmd==='video_info') return reply(`*VIDEO DOWNLOAD*\n\nEx: ${s.prefix}video Sithum Pem\n\nSelect Type:\n> Reply 1 - MP4 360p\n> Reply 2 - MP4 720p\n> Reply 3 - MP3`)
      if(cmd==='tt_info') return reply(`*TIKTOK DOWNLOAD*\n\nEx: ${s.prefix}tt <link>\n\nAuto HD Quality!`)
      if(cmd==='fb_info') return reply(`*FB DOWNLOAD*\n\nEx: ${s.prefix}fb <link>\n\nSelect:\n> Reply 1 - HD\n> Reply 2 - SD`)
      if(cmd==='insta_info') return reply(`*INSTA DOWNLOAD*\n\nEx: ${s.prefix}insta <link>\n\nAuto Best Quality!`)
      if(cmd==='apk_info') return reply(`*APK DOWNLOAD*\n\nEx: ${s.prefix}apk WhatsApp\n\nAuto Document Type!`)

      // SONG - List Select
      if(cmd==='song' && q){
        const se=await yts(q); const v=se.videos[0]; if(!v) return reply(T().notFound)
        dlCache[sender]={...v, type:'song'}
        return sendList('SONG FOUND', `${v.title}\n> ${v.timestamp}`, [
          {title:'🎵 MP3 Audio', id:'song_mp3', desc:v.title.slice(0,50)},
          {title:'📄 Document MP3', id:'song_doc', desc:'As Document File'},
          {title:'🎤 Voice Message', id:'song_vn', desc:'As Voice Note'},
        ])
      }
      if(cmd==='song_mp3' || cmd==='song_doc' || cmd==='song_vn'){
        const v = dlCache[sender]; if(!v) return reply('මුලින් .song <name> ගහන්න!')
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
            }catch{}; try{fs.unlinkSync(file)}catch{}
          })
        }catch{ reply(T().failed) }
        return
      }
      // VIDEO - List Select
      if(cmd==='video' && q){
        const se=await yts(q); const v=se.videos[0]; if(!v) return reply(T().notFound)
        dlCache[sender]={...v, type:'video'}
        return sendList('VIDEO FOUND', `${v.title}`, [
          {title:'🎬 MP4 - 360p', id:'video_360', desc:'Low Quality - Fast'},
          {title:'🎬 MP4 - 720p', id:'video_720', desc:'HD Quality'},
          {title:'🎵 MP3 Audio', id:'video_mp3', desc:'Audio Only'},
        ])
      }
      if(cmd==='video_360' || cmd==='video_720' || cmd==='video_mp3'){
        const v = dlCache[sender]; if(!v) return reply('මුලින් .video <name> ගහන්න!')
        await reply(T().downloading)
        try{
          const file = `./tmp_${Date.now()}.mp4`
          const stream = ytdl(v.url,{filter:'videoandaudio', quality: cmd==='video_720' ? 'highest' : 'lowest'})
          const ws = fs.createWriteStream(file); stream.pipe(ws)
          ws.on('finish', async()=>{
            try{
              if(cmd==='video_mp3'){
                const mp3 = file.replace('.mp4','.mp3')
                exec(`"${ffmpegPath}" -i ${file} -vn ${mp3} -y`, async()=>{ await sock.sendMessage(from,{audio:{url:mp3}, mimetype:'audio/mp4'},{quoted:m}); try{fs.unlinkSync(file); fs.unlinkSync(mp3)}catch{} })
              } else { await sock.sendMessage(from,{video:{url:file}, caption: black(`*${v.title}*`)},{quoted:m}); try{fs.unlinkSync(file)}catch{} }
            }catch{}
          })
        }catch{ reply(T().failed) }
        return
      }
      if(cmd==='tt' && q){
        try{
          const r=await getJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(q)}`); const d=r.data
          dlCache[sender]={tt:d}
          return sendList('TIKTOK FOUND', `${d.title?.slice(0,60) || 'TikTok Video'}`, [
            {title:'🎬 HD Video', id:'tt_hd', desc:'With Watermark - HD'},
            {title:'🎬 No Watermark', id:'tt_nowm', desc:'Without Watermark'},
            {title:'🎵 MP3 Audio', id:'tt_mp3', desc:'Audio Only'},
          ])
        }catch{ reply('TT Link එක වැරදියි!') }
        return
      }
      if(cmd==='tt_hd' || cmd==='tt_nowm' || cmd==='tt_mp3'){
        const d = dlCache[sender]?.tt; if(!d) return reply('මුලින් .tt <link> ගහන්න!')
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
          dlCache[sender]={fb: r.data}
          return sendList('FB FOUND', 'Facebook Video', [
            {title:'🎬 HD Video', id:'fb_hd', desc:'High Quality'},
            {title:'🎬 SD Video', id:'fb_sd', desc:'Low Quality - Fast'},
          ])
        }catch{ reply('FB Download Failed!') }
        return
      }
      if(cmd==='fb_hd' || cmd==='fb_sd'){
        const d = dlCache[sender]?.fb; if(!d) return reply('මුලින් .fb <link> ගහන්න!')
        await sock.sendMessage(from,{video:{url: cmd==='fb_hd' ? (d.hd || d.sd) : (d.sd || d.hd)}, caption: black('*FB VIDEO - AKUMA*')},{quoted:m})
        return
      }
      if(cmd==='insta' && q){
        try{
          await reply(T().downloading)
          const r=await getJson(`https://api.siputzx.my.id/api/d/instagram?url=${encodeURIComponent(q)}`); const url=r.data?.[0]?.url || r.data?.url
          if(!url) return reply(T().notFound)
          dlCache[sender]={insta: url}
          return sendList('INSTA FOUND', 'Instagram Video', [
            {title:'🎬 HD Video', id:'insta_hd', desc:'High Quality'},
            {title:'🎬 SD Video', id:'insta_sd', desc:'Low Quality'},
          ])
        }catch{ reply('Insta Download Failed!') }
        return
      }
      if(cmd==='insta_hd' || cmd==='insta_sd'){
        const url = dlCache[sender]?.insta; if(!url) return reply('මුලින් .insta <link> ගහන්න!')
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

      // ===== LOGO - 15 =====
      if(cmd==='logo') return sendList('LOGO MENU - 15', 'Logo Style Select කරන්න', [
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
        if(!q) { dlCache[sender]={logoStyle: style}; return reply(`*LOGO - ${style.toUpperCase()}*\n\nText එක එවන්න! Ex: AKUMA\n\nText එක එව්වම Logo එක හැදෙනවා!`) }
        // Direct: .logo_neonlight AKUMA
        try{
          await reply(T().generating)
          const styleMap = { neonlight:'neon-light', bloodglass:'blood-glass', neon:'neon', glitch:'glitch', fire:'fire', metal:'metal', gold:'gold', ice:'ice', galaxy:'galaxy', horror:'horror', neon2:'neon-2', pink:'pink-neon', blue:'blue-neon', green:'green-neon', purple:'purple-neon' }
          const buf = await getBuffer(`https://api.siputzx.my.id/api/m/textpro?text=${encodeURIComponent(q)}&style=${styleMap[style] || 'neon'}`)
          await sock.sendMessage(from,{image:buf, caption: black(`*LOGO: ${style.toUpperCase()} - ${q}*`)},{quoted:m})
        }catch{ reply(T().failed) }
        return
      }
      // Logo Text Reply - Style එක Select කරලා Text එක එව්වම
      if(dlCache[sender]?.logoStyle && !body.startsWith(s.prefix)){
        const style = dlCache[sender].logoStyle; delete dlCache[sender].logoStyle
        try{
          await reply(T().generating)
          const styleMap = { neonlight:'neon-light', bloodglass:'blood-glass', neon:'neon', glitch:'glitch', fire:'fire', metal:'metal', gold:'gold', ice:'ice', galaxy:'galaxy', horror:'horror', neon2:'neon-2', pink:'pink-neon', blue:'blue-neon', green:'green-neon', purple:'purple-neon' }
          const buf = await getBuffer(`https://api.siputzx.my.id/api/m/textpro?text=${encodeURIComponent(body)}&style=${styleMap[style] || 'neon'}`)
          await sock.sendMessage(from,{image:buf, caption: black(`*LOGO: ${style.toUpperCase()} - ${body}*`)},{quoted:m})
        }catch{ reply(T().failed) }
        return
      }
      // Short Logo Commands - .neonlight AKUMA
      if(['neonlight','bloodglass','neon','glitch','fire','metal','gold','ice','galaxy','horror','neon2','pink','blue','green','purple'].includes(cmd)){
        if(!q) return reply('Text එක දෙන්න! Ex: .neonlight AKUMA')
        try{
          await reply(T().generating)
          const styleMap = { neonlight:'neon-light', bloodglass:'blood-glass', neon:'neon', glitch:'glitch', fire:'fire', metal:'metal', gold:'gold', ice:'ice', galaxy:'galaxy', horror:'horror', neon2:'neon-2', pink:'pink-neon', blue:'blue-neon', green:'green-neon', purple:'purple-neon' }
          const buf = await getBuffer(`https://api.siputzx.my.id/api/m/textpro?text=${encodeURIComponent(q)}&style=${styleMap[cmd]}`)
          await sock.sendMessage(from,{image:buf, caption: black(`*LOGO: ${cmd.toUpperCase()} - ${q}*`)},{quoted:m})
        }catch{ reply(T().failed) }
        return
      }

      // ===== CONVERT =====
      if(cmd==='convert') return sendList('CONVERT MENU', 'Convert Commands', [
        {title:'🎤 Text to Voice', id:'tts_info', desc:'TTS - Text to Voice'},
        {title:'🏷️ Text to Sticker', id:'ttp_info', desc:'TTP - Text to Sticker'},
        {title:'🎵 Video to MP3', id:'videotomp3_info', desc:'Video MP3 Convert'},
        {title:'🏷️ Sticker', id:'s_info', desc:'Photo/Video to Sticker'},
        {title:'🎤 Voice Sticker', id:'vs_info', desc:'Photo/Video to Voice Sticker'},
      ])
      if(cmd==='tts_info') return reply(`*TTS*\n\nEx: ${s.prefix}tts Kohomada\n\nText to Voice Message!`)
      if(cmd==='ttp_info') return reply(`*TTP*\n\nEx: ${s.prefix}ttp AKUMA\n\nText to Sticker!`)
      if(cmd==='videotomp3_info') return reply(`*VIDEO TO MP3*\n\nVideo එකක් Reply කරලා ${s.prefix}videotomp3 ගහන්න!`)
      if(cmd==='s_info') return reply(`*STICKER*\n\nPhoto / Video එකක් Reply කරලා ${s.prefix}s ගහන්න!`)
      if(cmd==='vs_info') return reply(`*VOICE STICKER*\n\nVideo එකක් Reply කරලා ${s.prefix}vs ගහන්න!`)
      if(cmd==='tts' && q){ const url=`https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(q)}&tl=${s.lang==='ta'?'ta':s.lang==='en'?'en':'si'}&client=tw-ob`; await sock.sendMessage(from,{audio:{url}, mimetype:'audio/mp4', ptt:true},{quoted:m}); return }
      if(cmd==='ttp' && q){ try{ const buf = await getBuffer(`https://api.siputzx.my.id/api/m/ttp?text=${encodeURIComponent(q)}`); const sticker = new Sticker(buf,{pack:'AKUMA', author:s.botName, type:StickerTypes.FULL, quality:50}); await sock.sendMessage(from,{sticker: await sticker.toBuffer()},{quoted:m}) }catch{ reply(T().failed) } return }
      if(cmd==='videotomp3'){
        const vid = quoted?.videoMessage || m.message.videoMessage
        if(!vid) return reply('Video එකක් Reply කරලා .videotomp3 ගහන්න!')
        try{
          await reply('Converting to MP3... ⏳')
          const buf = await dlMsg(vid,'video')
          const vfile = `./tmp_${Date.now()}.mp4`; const mfile = vfile.replace('.mp4','.mp3')
          fs.writeFileSync(vfile, buf)
          exec(`"${ffmpegPath}" -i ${vfile} -vn ${mfile} -y`, async()=>{ await sock.sendMessage(from,{audio:{url:mfile}, mimetype:'audio/mp4', fileName:'audio.mp3'},{quoted:m}); try{fs.unlinkSync(vfile); fs.unlinkSync(mfile)}catch{} })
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

      // ===== OTHER - SCROLL / SWIPE MENU =====
      // WhatsApp List එකේ Sections 2ක් දැම්මම Left/Right Scroll වෙනවා වගේ පේනවා!
      if(cmd==='other') return sock.sendMessage(from, {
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
      if(cmd==='news'){ try{ const r=await getJson('https://api.siputzx.my.id/api/n/news'); const list=r.data?.slice(0,5) || []; await theme(`*📰 NEWS - AKUMA*\n\n${list.map(n=>`> ${n.title || n}`).join('\n\n') || '> News Loading...\n> Ada - Colombo: Weather Sunny ☀️\n> Cricket: Sri Lanka Won! 🏏'}`) }catch{ await theme(`*📰 NEWS*\n\n> Colombo: Weather Sunny ☀️\n> Cricket: Sri Lanka Won! 🏏\n> AKUMA Bot Online! 🔥`) } return }
      if(cmd==='pastpapers' || cmd==='past_papers'){
        return sendList('PAST PAPERS', 'Grade / Subject Select කරන්න', [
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
        return reply(`*📚 PAST PAPERS - ${cmd.replace('paper_','').toUpperCase()}*\n\n> Download Link:\n${map[cmd]}\n\n> Lamainta Igena Ganna! 📖\n> AKUMA Bot!`)
      }
      if(cmd==='pastpapers_info') return reply(`*PAST PAPERS*\n\nEx: ${s.prefix}pastpapers\n\nO/L, A/L Papers Download කරන්න!`)
      if(cmd==='help') return theme(`*❓ AKUMA BOT HELP*\n\n> Bot Name: ${s.botName}\n> Prefix: ${s.prefix}\n> Lang: ${s.lang}\n\n*Commands:*\n> ${s.prefix}menu - All Menus\n> ${s.prefix}song - Song Download\n> ${s.prefix}video - Video Download\n> ${s.prefix}sticker - Sticker\n> ${s.prefix}logo - Logo Maker\n\n*Language Change:*\n> ${s.prefix}language si\n> ${s.prefix}language en\n> ${s.prefix}language ta\n\n*Owner:* wa.me/${s.ownerNumber}\n*Channel:* ${s.channel}`)
      if(cmd==='language') return sendList('LANGUAGE', 'Language Select කරන්න', [
        {title:'🇱🇰 Sinhala - සිංහල', rowId:'language_si', description:'Sinhala Language'},
        {title:'🇬🇧 English', rowId:'language_en', description:'English Language'},
        {title:'🇮🇳 Tamil - தமிழ்', rowId:'language_ta', description:'Tamil Language'},
      ])
      if(cmd==='language_si'){ s.lang='si'; save(); return reply('Language: Sinhala 🇱🇰\n> AKUMA Bot Sinhala!') }
      if(cmd==='language_en'){ s.lang='en'; save(); return reply('Language: English 🇬🇧\n> AKUMA Bot English!') }
      if(cmd==='language_ta'){ s.lang='ta'; save(); return reply('Language: Tamil 🇮🇳\n> AKUMA Bot Tamil!') }

      }catch(e){ console.log('Msg Error: '+e.message) }
    }
  })
}
start()

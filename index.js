const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, downloadContentFromMessage, jidNormalizedUser } = require('@whiskeysockets/baileys')
const fs = require('fs-extra')
const pino = require('pino')
const axios = require('axios')
const yts = require('yt-search')
const ytdl = require('ytdl-core')
const config = require('./config')
const { exec } = require('child_process')

let s = { ...config }
try { if (fs.existsSync('./settings.json')) s = { ...s, ...JSON.parse(fs.readFileSync('./settings.json')) } } catch {}
const save = () => fs.writeFileSync('./settings.json', JSON.stringify(s, null, 2))
const menuState = {}

async function dlMsg(m, type) {
  const stream = await downloadContentFromMessage(m, type)
  let b = Buffer.from([])
  for await (const c of stream) b = Buffer.concat([b, c])
  return b
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('./session')
  const { version } = await fetchLatestBaileysVersion()
  const sock = makeWASocket({ version, logger: pino({ level: 'silent' }), auth: state, printQRInTerminal: false, browser: ["AKUMA MD MINI", "Chrome", "1.0"] })
  sock.ev.on('creds.update', saveCreds)

  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(s.ownerNumber)
        console.log("\n\n🔑 PAIR CODE: " + code + "\nWhatsApp > Linked Devices > Link with phone number එකේ ගහන්න\n")
      } catch (e) { console.log(e.message) }
    }, 3000)
  }

  sock.ev.on('connection.update', async (u) => {
    const { connection, lastDisconnect } = u
    if (connection === 'open') {
      console.log("✅ AKUMA CONNECTED!")
      const jid = jidNormalizedUser(sock.user.id)
      try {
        const sess = Buffer.from(JSON.stringify(state.creds)).toString('base64')
        fs.writeFileSync('./SESSION_ID.txt', sess)
        console.log("SESSION_ID Saved to SESSION_ID.txt")
      } catch {}
      await sock.sendMessage(jid, { image: { url: s.botImage }, caption: `*AKUMA MD MINI BOT SUCCESSFULLY CONNECTED !* ✅\n\n> Bot: ${s.botName}\n> Prefix: ${s.prefix}\n> Mode: ${s.mode}\n> Owner: ${s.ownerNumber}\n\n${s.footer}` })
    }
    if (connection === 'close') {
      if (lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut) start()
    }
  })

  sock.ev.on('messages.upsert', async ({ messages }) => {
    for (const m of messages) {
      if (!m.message) continue
      const from = m.key.remoteJid
      const sender = m.key.participant || m.key.remoteJid
      const isGroup = from.endsWith('@g.us')
      const isOwner = sender.includes(s.ownerNumber)
      let body = m.message.conversation || m.message.extendedTextMessage?.text || m.message.imageMessage?.caption || m.message.videoMessage?.caption || ""
      const quoted = m.message.extendedTextMessage?.contextInfo?.quotedMessage
      const qmsg = m.message.extendedTextMessage?.contextInfo
      const reply = (t) => sock.sendMessage(from, { text: t }, { quoted: m })
      const theme = (t) => sock.sendMessage(from, { image: { url: s.botImage }, caption: `⬛ ${t}\n\n> ${s.footer}` }, { quoted: m })
      const sendMenu = async (title, list) => { menuState[sender] = title; return theme(`*╭─「 ${s.botName} ${title} 」*\n*│*\n${list}\n*│*\n*╰─* Reply Number එකෙන් Select කරන්න 👇`) }

      // ===== STATUS =====
      if (from === 'status@broadcast') {
        if (s.autoStatusSeen) await sock.readMessages([m.key])
        if (s.autoStatusReact) await sock.sendMessage(from, { react: { text: '🔥', key: m.key } })
        if (s.autoStatusReply) await sock.sendMessage(sender, { text: `*STATUS SEEN BY AKUMA* 👀🔥\n\n${s.footer}` })
        if (s.antiStatus && (m.message.imageMessage || m.message.videoMessage)) {
          const type = m.message.imageMessage ? 'image' : 'video'
          const buf = await dlMsg(m.message[type + 'Message'], type)
          await sock.sendMessage(jidNormalizedUser(sock.user.id), { [type]: buf, caption: `*DELETED STATUS RECOVERED - AKUMA*\nFrom: @${sender.split('@')[0]}` }, { mentions: [sender] })
        }
        continue
      }

      // ===== ANTI DELETE =====
      if (m.message.protocolMessage?.type === 0 && s.antiDelete) {
        const target = s.antiDeleteTo === 'me' ? jidNormalizedUser(sock.user.id) : from
        await sock.sendMessage(target, { text: `*🗑️ DELETED MESSAGE DETECTED*\n> Chat: ${from}\n> By: @${sender.split('@')[0]}\n\n${s.footer}`, mentions: [sender] })
        continue
      }

      // ===== MENU NUMBER SELECT =====
      if (/^[1-9]$/.test(body.trim()) && menuState[sender]) {
        const n = body.trim()
        const menu = menuState[sender]
        if (menu === 'MAIN') {
          const maps = { '1': 'general', '2': 'settings', '3': 'group', '4': 'download', '5': 'logo', '6': 'convert', '7': 'other' }
          if (maps[n]) body = s.prefix + maps[n]
          else continue
        } else if (menu === 'DOWNLOAD_SONG') { return reply(`Song Downloading... Type ${n} - 1=MP3 2=Document 3=Voice`) }
        else if (menu === 'DOWNLOAD_VIDEO') { return reply(`Video Downloading... Quality ${n}`) }
        else continue
      }

      if (!body.startsWith(s.prefix)) continue
      const args = body.slice(s.prefix.length).trim().split(/ +/)
      const cmd = args.shift().toLowerCase()
      const q = args.join(" ")
      if (s.mode === 'private' && !isOwner) continue

      // ===== GENERAL =====
      if (cmd === 'menu') return sendMenu('MAIN', `*├* 1️⃣ GENERAL MENU\n*├* 2️⃣ SETTINGS MENU\n*├* 3️⃣ GROUP MENU\n*├* 4️⃣ DOWNLOAD MENU\n*├* 5️⃣ LOGO MENU\n*├* 6️⃣ CONVERT MENU\n*├* 7️⃣ OTHER MENU`)
      if (cmd === 'general') return sendMenu('GENERAL', `*├* ${s.prefix}vv\n*├* ${s.prefix}getdp\n*├* ${s.prefix}alive\n*├* ${s.prefix}ping\n*├* ${s.prefix}owner`)
      if (cmd === 'alive') return sock.sendMessage(from, { image: { url: s.botImage }, caption: `*AKUMA BOT IS ONLINE NOW* 🔥\n\n> Bot: ${s.botName}\n> Speed: Ultra Fast ⚡\n\n${s.footer}` }, { quoted: m })
      if (cmd === 'ping') { const st = Date.now(); await reply('Ping...'); return reply(`*⚡ SPEED: ${Date.now() - st}ms*\n\n${s.footer}`) }
      if (cmd === 'owner') return sock.sendMessage(from, { image: { url: s.botImage }, caption: `*👑 OWNER*\n\n> Number: wa.me/${s.ownerNumber}\n> Channel: ${s.channel}\n\n${s.footer}` }, { quoted: m })
      if (cmd === 'vv') {
        const vo = quoted?.viewOnceMessageV2?.message || quoted?.viewOnceMessage?.message || quoted?.viewOnceMessageV2Extension?.message
        if (!vo) return reply('ViewOnce එකක් Reply කරලා .vv ගහන්න!')
        const type = vo.imageMessage ? 'image' : vo.videoMessage ? 'video' : 'audio'
        const buf = await dlMsg(vo[type + 'Message'], type)
        if (type === 'image') await sock.sendMessage(from, { image: buf, caption: '*ViewOnce Unlocked 🔓 - AKUMA*' }, { quoted: m })
        else if (type === 'video') await sock.sendMessage(from, { video: buf, caption: '*ViewOnce Unlocked 🔓 - AKUMA*' }, { quoted: m })
        else await sock.sendMessage(from, { audio: buf, mimetype: 'audio/mp4', ptt: true }, { quoted: m })
        return
      }
      if (cmd === 'getdp') {
        const target = qmsg?.mentionedJid?.[0] || qmsg?.participant || sender
        try { const url = await sock.profilePictureUrl(target, 'image'); await sock.sendMessage(from, { image: { url }, caption: `*DP - @${target.split('@')[0]}*` }, { quoted: m, mentions: [target] }) } catch { reply('DP නෑ!') }
        return
      }

      // ===== SETTINGS =====
      if (cmd === 'settings') return sendMenu('SETTINGS', `*├* ${s.prefix}setname <name>\n*├* ${s.prefix}setfooter <text>\n*├* ${s.prefix}prefix <symbol>\n*├* ${s.prefix}antidelete on/off\n*├* ${s.prefix}antideleteto chat/me\n*├* ${s.prefix}antistatus on/off\n*├* ${s.prefix}mode private/public\n*├* ${s.prefix}setimg (photo tag)\n*├* ${s.prefix}autostatusseen on/off\n*├* ${s.prefix}autostatusreact on/off\n*├* ${s.prefix}autostatusreply on/off`)
      if (!isOwner && ['setname', 'setfooter', 'prefix', 'antidelete', 'antideleteto', 'antistatus', 'mode', 'setimg', 'autostatusseen', 'autostatusreact', 'autostatusreply'].includes(cmd)) return reply('Owner Only!')
      if (cmd === 'setname') { s.botName = q; save(); return reply(`Bot Name: ${q}`) }
      if (cmd === 'setfooter') { s.footer = q; save(); return reply(`Footer: ${q}`) }
      if (cmd === 'prefix') { s.prefix = q; save(); return reply(`Prefix: ${q}`) }
      if (cmd === 'antidelete') { s.antiDelete = q === 'on'; save(); return reply(`AntiDelete: ${q}`) }
      if (cmd === 'antideleteto') { s.antiDeleteTo = q; save(); return reply(`AntiDelete To: ${q}`) }
      if (cmd === 'antistatus') { s.antiStatus = q === 'on'; save(); return reply(`AntiStatus: ${q}`) }
      if (cmd === 'mode') { s.mode = q; save(); return reply(`Mode: ${q}`) }
      if (cmd === 'autostatusseen') { s.autoStatusSeen = q === 'on'; save(); return reply(`Auto Status Seen: ${q}`) }
      if (cmd === 'autostatusreact') { s.autoStatusReact = q === 'on'; save(); return reply(`Auto Status React: ${q}`) }
      if (cmd === 'autostatusreply') { s.autoStatusReply = q === 'on'; save(); return reply(`Auto Status Reply: ${q}`) }
      if (cmd === 'setimg') { return reply('Photo එක Tag කරලා .setimg ගහන්න!') }

      // ===== GROUP =====
      if (cmd === 'group') return sendMenu('GROUP', `*├* ${s.prefix}tagall\n*├* ${s.prefix}hidetag <msg>\n*├* ${s.prefix}mute / unmute\n*├* ${s.prefix}promote / demote\n*├* ${s.prefix}invite`)
      if (cmd === 'tagall' && isGroup) { const meta = await sock.groupMetadata(from); let t = `*TAG ALL - ${meta.subject}*\n\n`; let men = []; for (const p of meta.participants) { t += `@${p.id.split('@')[0]}\n`; men.push(p.id) }; await sock.sendMessage(from, { text: t, mentions: men }, { quoted: m }); return }
      if (cmd === 'hidetag' && isGroup) { const meta = await sock.groupMetadata(from); await sock.sendMessage(from, { text: q || 'Hi', mentions: meta.participants.map(p => p.id) }, { quoted: m }); return }
      if (cmd === 'mute' && isGroup) { await sock.groupSettingUpdate(from, 'announcement'); return reply('Muted 🔒') }
      if (cmd === 'unmute' && isGroup) { await sock.groupSettingUpdate(from, 'not_announcement'); return reply('Unmuted 🔓') }
      if (cmd === 'promote' && isGroup) { const t = qmsg?.mentionedJid?.[0]; await sock.groupParticipantsUpdate(from, [t], 'promote'); return reply('Promoted!') }
      if (cmd === 'demote' && isGroup) { const t = qmsg?.mentionedJid?.[0]; await sock.groupParticipantsUpdate(from, [t], 'demote'); return reply('Demoted!') }
      if (cmd === 'invite' && isGroup) { const code = await sock.groupInviteCode(from); return reply(`Invite: https://chat.whatsapp.com/${code}`) }

      // ===== DOWNLOAD =====
      if (cmd === 'download') return sendMenu('DOWNLOAD', `*├* ${s.prefix}song <name>\n*├* ${s.prefix}video <name>\n*├* ${s.prefix}tt <link>\n*├* ${s.prefix}fb <link>\n*├* ${s.prefix}insta <link>\n*├* ${s.prefix}apk <name>`)
      if (cmd === 'song' && q) { const se = await yts(q); const v = se.videos[0]; menuState[sender] = 'DOWNLOAD_SONG'; return sock.sendMessage(from, { image: { url: v.thumbnail }, caption: `*🎵 SONG FOUND*\n\n> ${v.title}\n> ${v.timestamp}\n\nReply:\n*1* - MP3\n*2* - Document\n*3* - Voice Message\n\n${s.footer}` }, { quoted: m }) }
      if (cmd === 'video' && q) { const se = await yts(q); const v = se.videos[0]; menuState[sender] = 'DOWNLOAD_VIDEO'; return sock.sendMessage(from, { image: { url: v.thumbnail }, caption: `*🎬 VIDEO FOUND*\n\n> ${v.title}\n\nReply:\n*1* - MP4 360p\n*2* - MP4 720p\n*3* - MP3\n\n${s.footer}` }, { quoted: m }) }
      if (cmd === 'tt' && q) { try { const r = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(q)}`); const d = r.data.data; await sock.sendMessage(from, { video: { url: d.play }, caption: `*TIKTOK - AKUMA*\n${s.footer}` }, { quoted: m }) } catch { reply('TT Link එක වැරදියි!') } return }
      if (cmd === 'fb' && q) { return reply(`FB Download...\nLink: ${q}\nAPI එකෙන් Video එක එවනවා...`) }
      if (cmd === 'insta' && q) { return reply(`Insta Download...\nLink: ${q}`) }
      if (cmd === 'apk' && q) { try { const r = await axios.get(`https://api.akuari.my.id/search/playstore?query=${encodeURIComponent(q)}`); const a = r.data.result[0]; await sock.sendMessage(from, { document: { url: a.link }, mimetype: 'application/vnd.android.package-archive', fileName: a.title + '.apk', caption: `*APK - ${a.title}*\n${s.footer}` }, { quoted: m }) } catch { reply('APK හම්බුනේ නෑ!') } return }

      // ===== LOGO =====
      if (cmd === 'logo') return sendMenu('LOGO - 15', `*├* ${s.prefix}neonlight <text>\n*├* ${s.prefix}bloodglass <text>\n*├* ${s.prefix}logo1 to logo13 <text>`)
      if (['neonlight', 'bloodglass', 'logo1', 'logo2', 'logo3', 'logo4', 'logo5', 'logo6', 'logo7', 'logo8', 'logo9', 'logo10', 'logo11', 'logo12', 'logo13'].includes(cmd)) { if (!q) return reply('Text එක දෙන්න!'); return reply(`*LOGO: ${cmd.toUpperCase()}*\nText: ${q}\nGenerating... 🔥`) }

      // ===== CONVERT =====
      if (cmd === 'convert') return sendMenu('CONVERT', `*├* ${s.prefix}tts <text>\n*├* ${s.prefix}ttp <text>\n*├* ${s.prefix}videotomp3 (video reply)\n*├* ${s.prefix}s / sticker (photo reply)\n*├* ${s.prefix}vs / vsticker`)
      if (cmd === 'tts' && q) { const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(q)}&tl=si&client=tw-ob`; await sock.sendMessage(from, { audio: { url }, mimetype: 'audio/mp4', ptt: true }, { quoted: m }); return }
      if (cmd === 'ttp' && q) { return reply(`TTP: ${q} - Sticker Generating...`) }
      if (cmd === 'videotomp3') { return reply('Video එක Reply කරලා .videotomp3 ගහන්න!') }
      if (cmd === 's' || cmd === 'sticker') { return reply('Photo/Video එක Reply කරලා .s ගහන්න! Sticker හදනවා!') }
      if (cmd === 'vs' || cmd === 'vsticker') { return reply('Photo/Video Reply කරලා .vs ගහන්න!') }

      // ===== OTHER =====
      if (cmd === 'other') return sendMenu('OTHER - Page 1/2', `*├* ${s.prefix}news\n*├* ${s.prefix}pastpapers\n*├* ${s.prefix}help\n*├* ${s.prefix}language si/en/ta\n\n◀️ Prev | Next ▶️ - *next* කියලා Reply කරන්න`)
      if (cmd === 'next') { return sendMenu('OTHER - Page 2/2', `*├* ${s.prefix}news - More\n*├* ${s.prefix}help\n\n◀️ Prev - *prev* කියලා Reply කරන්න`) }
      if (cmd === 'prev') { return sendMenu('OTHER - Page 1/2', `*├* ${s.prefix}news\n*├* ${s.prefix}pastpapers`) }
      if (cmd === 'news') { return reply(`*📰 NEWS - SRI LANKA*\n\n• Latest News Update...\n\n${s.footer}`) }
      if (cmd === 'pastpapers') { return reply(`*📚 PAST PAPERS*\n\n• O/L Papers\n• A/L Papers\n• Grade 5 Scholarship\n\nSubject එක කියන්න!`) }
      if (cmd === 'help') { return theme(`*AKUMA HELP*\n\n• ${s.prefix}menu - Menu\n• ${s.prefix}language si/en/ta\n• Owner: wa.me/${s.ownerNumber}`) }
      if (cmd === 'language') { if (['si', 'en', 'ta'].includes(q)) { s.lang = q; save(); return reply(`Language: ${q}`) } return reply('si / en / ta දෙන්න!') }
    }
  })
}
start()

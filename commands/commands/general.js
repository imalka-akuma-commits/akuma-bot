const fs = require('fs-extra');
const config = require('../config');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');

function themeBox(title, body) {
  return `⬛ *${title}* ⬛\n\n━━━━━━━━━━━━━━━━━━\n\n${body}\n\n━━━━━━━━━━━━━━━━━━\n\n${config.footer}`;
}

async function handleCommand(sock, m, config) {
  const msg = m.message?.conversation || m.message?.extendedTextMessage?.text || m.message?.imageMessage?.caption || '';
  if (!msg.startsWith(config.prefix)) return;
  const cmd = msg.slice(config.prefix.length).trim().split(' ')[0].toLowerCase();
  const args = msg.slice(config.prefix.length).trim().split(' ').slice(1).join(' ');
  const jid = m.key.remoteJid;
  const sender = m.key.participant || m.key.remoteJid;
  const isOwner = sender.includes(config.ownerNumber);
  const botImg = await fs.readFile(config.botImage).catch(() => null);

  if (cmd === 'menu' || cmd === 'general' || cmd === 'help') {
    const sections = [{
      title: "⬛ AKUMA GENERAL ⬛",
      rows: [
        { title: "👁️ View Once Unlock", rowId: `${config.prefix}vv`, description: "OneView Photo/Video/Voice Unlock" },
        { title: "🖼️ Get DP", rowId: `${config.prefix}getdp`, description: "Get Profile Picture" },
        { title: "💚 Alive", rowId: `${config.prefix}alive`, description: "Check Bot Online" },
        { title: "⚡ Ping", rowId: `${config.prefix}ping`, description: "Check Bot Speed" },
        { title: "👑 Owner", rowId: `${config.prefix}owner`, description: "Owner Details" },
        { title: "⚙️ Settings", rowId: `${config.prefix}settings`, description: "Bot Settings" },
        { title: "👥 Group Menu", rowId: `${config.prefix}groupmenu`, description: "Group Commands" },
        { title: "⬇️ Download Menu", rowId: `${config.prefix}dlmenu`, description: "Download Commands" },
        { title: "🎨 Logo Menu", rowId: `${config.prefix}logomenu`, description: "Logo Maker" },
        { title: "🔄 Convert Menu", rowId: `${config.prefix}convertmenu`, description: "Convert Tools" },
        { title: "✨ Other Menu", rowId: `${config.prefix}othermenu`, description: "News, Papers, Help" },
      ]
    }];
    await sock.sendMessage(jid, {
      image: botImg, caption: themeBox("AKUMA MD MINI - MAIN MENU", "Select karanna oni Menu eka thooranna 👇\n\nType karala gahannath puluwan:\n.menu / .settings / .groupmenu / .dlmenu"),
      footer: config.footer, title: "⬛ AKUMA ⬛", buttonText: "SELECT MENU 📋", sections
    }, { quoted: m });
    return;
  }

  if (cmd === 'alive') {
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("AKUMA BOT IS ONLINE NOW ✅", `🤖 Bot: AKUMA MD MINI\n⚡ Speed: Ultra Fast\n👑 Owner: ${config.ownerNumber}\n📢 Status: ONLINE\n\nType ${config.prefix}menu for Commands`) }, { quoted: m });
    return;
  }

  if (cmd === 'ping') {
    const start = Date.now();
    await sock.sendMessage(jid, { text: "Pinging..." }, { quoted: m });
    const speed = Date.now() - start;
    await sock.sendMessage(jid, { text: themeBox("PING - SPEED TEST", `⚡ Speed: *${speed}ms*\n📶 Status: ${speed < 100 ? 'SUPER FAST 🔥' : speed < 300 ? 'FAST ⚡' : 'NORMAL'}\n🤖 Bot: AKUMA MD MINI`) }, { quoted: m });
    return;
  }

  if (cmd === 'owner') {
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("👑 BOT OWNER 👑", `👤 Name: AKUMA OWNER\n📱 Number: +${config.ownerNumber}\n📢 Channel: ${config.channelLink}\n\nClick karala Channel eka Follow karanna! 🔥`) }, { quoted: m });
    return;
  }

  if (cmd === 'vv') {
    const quoted = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!quoted) return sock.sendMessage(jid, { text: themeBox("VIEW ONCE UNLOCK", "OneView Photo/Video ekak Reply karala .vv gahanna!") }, { quoted: m });
    try {
      const viewOnce = quoted.viewOnceMessageV2 || quoted.viewOnceMessage;
      const inner = viewOnce?.message;
      const type = inner?.imageMessage ? 'image' : inner?.videoMessage ? 'video' : 'audio';
      const stream = await downloadContentFromMessage(inner[`${type}Message`], type);
      let buffer = Buffer.from([]);
      for await (const chunk of stream) buffer = Buffer.concat([buffer, chunk]);
      if (type === 'image') await sock.sendMessage(jid, { image: buffer, caption: themeBox("VIEW ONCE UNLOCKED 👁️", "OneView Photo Unlocked!") }, { quoted: m });
      else if (type === 'video') await sock.sendMessage(jid, { video: buffer, caption: themeBox("VIEW ONCE UNLOCKED 👁️", "OneView Video Unlocked!") }, { quoted: m });
      else await sock.sendMessage(jid, { audio: buffer, mimetype: 'audio/mp4', ptt: true }, { quoted: m });
    } catch (e) { await sock.sendMessage(jid, { text: "❌ Unlock karanna bari una!" }, { quoted: m }); }
    return;
  }

  if (cmd === 'getdp') {
    const target = m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || m.message?.extendedTextMessage?.contextInfo?.participant || sender;
    try {
      const url = await sock.profilePictureUrl(target, 'image');
      await sock.sendMessage(jid, { image: { url }, caption: themeBox("PROFILE PICTURE", `👤 User: @${target.split('@')[0]}`) }, { quoted: m, mentions: [target] });
    } catch { await sock.sendMessage(jid, { text: "❌ DP ekak naha!" }, { quoted: m }); }
    return;
  }

  if (cmd === 'settings') {
    if (!isOwner) return sock.sendMessage(jid, { text: "❌ Owner witharak!" }, { quoted: m });
    const sections = [{
      title: "⬛ AKUMA SETTINGS ⬛",
      rows: [
        { title: "✏️ Bot Name Change", rowId: `${config.prefix}setname `, description: "Ex: .setname AKUMA" },
        { title: "🦶 Footer Change", rowId: `${config.prefix}setfooter `, description: "Ex: .setfooter AKUMA" },
        { title: "🔣 Prefix Change", rowId: `${config.prefix}setprefix `, description: "Ex: .setprefix !" },
        { title: "🖼️ Bot Image Change", rowId: `${config.prefix}setpp`, description: "Photo ekak Tag karala .setpp" },
        { title: "🔄 Mode: Public/Private", rowId: `${config.prefix}mode public`, description: "Change Mode" },
        { title: "🗑️ Anti Delete ON/OFF", rowId: `${config.prefix}antidelete on`, description: "Delete Msg Recover" },
        { title: "📱 Anti Delete Status ON/OFF", rowId: `${config.prefix}antideletestatus on`, description: "Status Recover" },
        { title: "👀 Auto Status Seen ON/OFF", rowId: `${config.prefix}autoseen on`, description: "Status Seen" },
        { title: "❤️ Auto Status React ON/OFF", rowId: `${config.prefix}autoreact on`, description: "Status React" },
        { title: "💬 Auto Status Reply ON/OFF", rowId: `${config.prefix}autoreply on`, description: "Status Reply" },
      ]
    }];
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("SETTINGS MENU", "Settings eka select karanna 👇"), footer: config.footer, title: "⬛ SETTINGS ⬛", buttonText: "SELECT SETTING ⚙️", sections }, { quoted: m });
    return;
  }

  if (cmd === 'setname' && isOwner) { config.botName = args; return sock.sendMessage(jid, { text: `✅ Bot Name Changed: ${args}` }, { quoted: m }); }
  if (cmd === 'setfooter' && isOwner) { config.footer = args; return sock.sendMessage(jid, { text: `✅ Footer Changed: ${args}` }, { quoted: m }); }
  if (cmd === 'setprefix' && isOwner) { config.prefix = args; return sock.sendMessage(jid, { text: `✅ Prefix Changed: ${args}\nDan idan ${args}menu gahanna` }, { quoted: m }); }
  if (cmd === 'mode' && isOwner) { config.mode = args; return sock.sendMessage(jid, { text: `✅ Mode: ${args}` }, { quoted: m }); }
  if (cmd === 'antidelete' && isOwner) { config.antiDelete = args === 'on'; return sock.sendMessage(jid, { text: `✅ Anti Delete: ${args}` }, { quoted: m }); }
  if (cmd === 'autoseen' && isOwner) { config.autoStatusSeen = args === 'on'; return sock.sendMessage(jid, { text: `✅ Auto Seen: ${args}` }, { quoted: m }); }
  if (cmd === 'autoreact' && isOwner) { config.autoStatusReact = args === 'on'; return sock.sendMessage(jid, { text: `✅ Auto React: ${args}` }, { quoted: m }); }
  if (cmd === 'autoreply' && isOwner) { config.autoStatusReply = args === 'on'; return sock.sendMessage(jid, { text: `✅ Auto Reply: ${args}` }, { quoted: m }); }
  if (cmd === 'setpp' && isOwner) {
    const imgMsg = m.message?.extendedTextMessage?.contextInfo?.quotedMessage?.imageMessage;
    if (!imgMsg) return sock.sendMessage(jid, { text: "Photo ekak Tag karala .setpp gahanna!" }, { quoted: m });
    const stream = await downloadContentFromMessage(imgMsg, 'image');
    let buf = Buffer.from([]); for await (const c of stream) buf = Buffer.concat([buf, c]);
    await fs.writeFile(config.botImage, buf);
    return sock.sendMessage(jid, { text: "✅ Bot Image Changed!" }, { quoted: m });
  }
}

module.exports = { handleCommand, themeBox };

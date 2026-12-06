const fs = require('fs-extra');
const config = require('../config');

function themeBox(title, body) {
  return `⬛ *${title}* ⬛\n\n━━━━━━━━━━━━━━━━━━\n\n${body}\n\n━━━━━━━━━━━━━━━━━━\n\n${config.footer}`;
}

async function handleGroup(sock, m, config) {
  const msg = m.message?.conversation || m.message?.extendedTextMessage?.text || m.message?.imageMessage?.caption || '';
  if (!msg.startsWith(config.prefix)) return;
  const cmd = msg.slice(config.prefix.length).trim().split(' ')[0].toLowerCase();
  const args = msg.slice(config.prefix.length).trim().split(' ').slice(1).join(' ');
  const jid = m.key.remoteJid;
  const sender = m.key.participant || m.key.remoteJid;
  const isGroup = jid.endsWith('@g.us');
  const botImg = await fs.readFile(config.botImage).catch(() => null);

  // ===== .groupmenu =====
  if (cmd === 'groupmenu' || cmd === 'gmenu') {
    const sections = [{
      title: "⬛ AKUMA GROUP ⬛",
      rows: [
        { title: "📢 Tag All", rowId: `${config.prefix}tagall`, description: "Group eke hamoma mention" },
        { title: "👻 Hide Tag", rowId: `${config.prefix}hidetag`, description: "Hide mention all" },
        { title: "🔇 Mute Group", rowId: `${config.prefix}mute`, description: "Only Admins can send" },
        { title: "🔊 Unmute Group", rowId: `${config.prefix}unmute`, description: "Everyone can send" },
        { title: "⬆️ Promote", rowId: `${config.prefix}promote`, description: "Member wa Admin karanna" },
        { title: "⬇️ Demote", rowId: `${config.prefix}demote`, description: "Admin wa ain karanna" },
        { title: "🔗 Invite Link", rowId: `${config.prefix}invite`, description: "Group Invite Link" },
      ]
    }];
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("GROUP MENU", "Group Command ekak select karanna 👇"), footer: config.footer, title: "⬛ GROUP ⬛", buttonText: "SELECT GROUP CMD 👥", sections }, { quoted: m });
    return;
  }

  if (!isGroup) {
    if (['tagall','hidetag','mute','unmute','promote','demote','invite'].includes(cmd)) {
      return sock.sendMessage(jid, { text: "❌ Me command eka Group wala witharai!" }, { quoted: m });
    }
    return;
  }

  const metadata = await sock.groupMetadata(jid);
  const participants = metadata.participants;
  const isAdmin = participants.find(p => p.id === sender)?.admin;
  const botAdmin = participants.find(p => p.id === sock.user.id.split(':')[0] + '@s.whatsapp.net')?.admin || participants.find(p => p.id.includes(sock.user.id.split(':')[0]))?.admin;
  const getTarget = () => m.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || m.message?.extendedTextMessage?.contextInfo?.participant;

  // ===== .tagall =====
  if (cmd === 'tagall') {
    const text = args ? `📢 *TAG ALL*\n\n${args}\n\n` : `📢 *TAG ALL*\n\n`;
    let final = themeBox("GROUP TAG ALL", text);
    const mentions = participants.map(p => p.id);
    for (let p of participants) final += `@${p.id.split('@')[0]} `;
    await sock.sendMessage(jid, { text: final, mentions }, { quoted: m });
    return;
  }

  // ===== .hidetag =====
  if (cmd === 'hidetag') {
    const mentions = participants.map(p => p.id);
    const textToSend = args || "👻 Hide Tag by AKUMA";
    await sock.sendMessage(jid, { text: themeBox("HIDE TAG", textToSend), mentions }, { quoted: m });
    return;
  }

  // ===== .mute / .unmute =====
  if (cmd === 'mute') {
    if (!isAdmin) return sock.sendMessage(jid, { text: "❌ Admin la witharai!" }, { quoted: m });
    await sock.groupSettingUpdate(jid, 'announcement');
    return sock.sendMessage(jid, { text: themeBox("GROUP MUTED 🔇", "Dan Admin la witharai message danna puluwan!") }, { quoted: m });
  }
  if (cmd === 'unmute') {
    if (!isAdmin) return sock.sendMessage(jid, { text: "❌ Admin la witharai!" }, { quoted: m });
    await sock.groupSettingUpdate(jid, 'not_announcement');
    return sock.sendMessage(jid, { text: themeBox("GROUP UNMUTED 🔊", "Dan hamotama message danna puluwan!") }, { quoted: m });
  }

  // ===== .promote / .demote =====
  if (cmd === 'promote') {
    if (!isAdmin) return sock.sendMessage(jid, { text: "❌ Admin la witharai!" }, { quoted: m });
    const target = getTarget();
    if (!target) return sock.sendMessage(jid, { text: "Tag karala .promote gahanna! Ex: .promote @user" }, { quoted: m });
    await sock.groupParticipantsUpdate(jid, [target], 'promote');
    return sock.sendMessage(jid, { text: themeBox("PROMOTED ⬆️", `👤 @${target.split('@')[0]} dan Admin!`) , mentions: [target] }, { quoted: m });
  }
  if (cmd === 'demote') {
    if (!isAdmin) return sock.sendMessage(jid, { text: "❌ Admin la witharai!" }, { quoted: m });
    const target = getTarget();
    if (!target) return sock.sendMessage(jid, { text: "Tag karala .demote gahanna!" }, { quoted: m });
    await sock.groupParticipantsUpdate(jid, [target], 'demote');
    return sock.sendMessage(jid, { text: themeBox("DEMOTED ⬇️", `👤 @${target.split('@')[0]} Admin nemei dan!`), mentions: [target] }, { quoted: m });
  }

  // ===== .invite =====
  if (cmd === 'invite') {
    const code = await sock.groupInviteCode(jid);
    return sock.sendMessage(jid, { text: themeBox("GROUP INVITE LINK 🔗", `https://chat.whatsapp.com/${code}`) }, { quoted: m });
  }
}

module.exports = { handleGroup };

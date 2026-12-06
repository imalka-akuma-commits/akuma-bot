const fs = require('fs-extra');
const config = require('../config');
const { downloadContentFromMessage } = require('@whiskeysockets/baileys');
const axios = require('axios');
const { Sticker, StickerTypes } = require('wa-sticker-formatter');

function themeBox(title, body) {
  return `⬛ *${title}* ⬛\n\n━━━━━━━━━━━━━━━━━━\n\n${body}\n\n━━━━━━━━━━━━━━━━━━\n\n${config.footer}`;
}

async function getBuffer(sock, m) {
  const quoted = m.message?.extendedTextMessage?.contextInfo?.quotedMessage;
  const msg = quoted || m.message;
  const type = msg?.imageMessage ? 'image' : msg?.videoMessage ? 'video' : msg?.audioMessage ? 'audio' : null;
  if (!type) return null;
  const stream = await downloadContentFromMessage(msg[`${type}Message`], type);
  let buf = Buffer.from([]);
  for await (const c of stream) buf = Buffer.concat([buf, c]);
  return { buf, type };
}

async function handleConvert(sock, m, config) {
  const msg = m.message?.conversation || m.message?.extendedTextMessage?.text || m.message?.imageMessage?.caption || m.message?.videoMessage?.caption || '';
  if (!msg.startsWith(config.prefix)) return;
  const cmd = msg.slice(config.prefix.length).trim().split(' ')[0].toLowerCase();
  const args = msg.slice(config.prefix.length).trim().split(' ').slice(1).join(' ');
  const jid = m.key.remoteJid;
  const botImg = await fs.readFile(config.botImage).catch(() => null);

  // ===== .convertmenu =====
  if (cmd === 'convertmenu' || cmd === 'cmenu') {
    const sections = [{
      title: "⬛ AKUMA CONVERT ⬛",
      rows: [
        { title: "🔊 TTS - Text to Voice", rowId: `${config.prefix}tts `, description: "Ex: .tts Hello" },
        { title: "🎨 TTP - Text to Sticker", rowId: `${config.prefix}ttp `, description: "Ex: .ttp AKUMA" },
        { title: "🎬 Video to MP3", rowId: `${config.prefix}videotomp3`, description: "Video ekak Reply karala" },
        { title: "🏷️ Sticker - .s", rowId: `${config.prefix}s`, description: "Photo/Video to Sticker" },
        { title: "🎙️ Voice Sticker - .vs", rowId: `${config.prefix}vs`, description: "Photo/Video to Voice Sticker" },
      ]
    }];
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("CONVERT MENU", "Convert ekak select karanna 👇"), footer: config.footer, title: "⬛ CONVERT ⬛", buttonText: "SELECT CONVERT 🔄", sections }, { quoted: m });
    return;
  }

  // ===== .tts =====
  if (cmd === 'tts') {
    if (!args) return sock.sendMessage(jid, { text: themeBox("TTS", "Ex: .tts Hello Akuma") }, { quoted: m });
    try {
      const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=si&client=tw-ob&q=${encodeURIComponent(args)}`;
      const res = await axios.get(url, { responseType: 'arraybuffer', headers: { 'User-Agent': 'Mozilla/5.0' } });
      await sock.sendMessage(jid, { audio: Buffer.from(res.data), mimetype: 'audio/mp4', ptt: true }, { quoted: m });
    } catch { await sock.sendMessage(jid, { text: "❌ TTS bari una!" }, { quoted: m }); }
    return;
  }

  // ===== .ttp =====
  if (cmd === 'ttp') {
    if (!args) return sock.sendMessage(jid, { text: themeBox("TTP", "Ex: .ttp AKUMA") }, { quoted: m });
    try {
      const res = await axios.get(`https://dummyimage.com/512x512/000/fff&text=${encodeURIComponent(args)}`, { responseType: 'arraybuffer' });
      const sticker = new Sticker(Buffer.from(res.data), { pack: 'AKUMA', author: 'AKUMA MD MINI', type: StickerTypes.FULL, quality: 80 });
      await sock.sendMessage(jid, { sticker: await sticker.toBuffer() }, { quoted: m });
    } catch { await sock.sendMessage(jid, { text: "❌ TTP bari una!" }, { quoted: m }); }
    return;
  }

  // ===== .videotomp3 =====
  if (cmd === 'videotomp3') {
    const data = await getBuffer(sock, m);
    if (!data || data.type !== 'video') return sock.sendMessage(jid, { text: themeBox("VIDEO TO MP3", "Video ekak Reply karala .videotomp3 gahanna!") }, { quoted: m });
    await sock.sendMessage(jid, { audio: data.buf, mimetype: 'audio/mpeg' }, { quoted: m });
    return;
  }

  // ===== .s / .sticker =====
  if (cmd === 's' || cmd === 'sticker') {
    const data = await getBuffer(sock, m);
    if (!data) return sock.sendMessage(jid, { text: themeBox("STICKER", "Photo/Video ekak Reply karala .s gahanna!") }, { quoted: m });
    try {
      const sticker = new Sticker(data.buf, { pack: 'AKUMA', author: 'AKUMA MD MINI', type: StickerTypes.FULL, quality: 80 });
      await sock.sendMessage(jid, { sticker: await sticker.toBuffer() }, { quoted: m });
    } catch { await sock.sendMessage(jid, { text: "❌ Sticker hadanna bari una!" }, { quoted: m }); }
    return;
  }

  // ===== .vs / .vsticker =====
  if (cmd === 'vs' || cmd === 'vsticker') {
    const data = await getBuffer(sock, m);
    if (!data) return sock.sendMessage(jid, { text: themeBox("VOICE STICKER", "Photo/Video ekak Reply karala .vs gahanna!") }, { quoted: m });
    try {
      const sticker = new Sticker(data.buf, { pack: 'AKUMA', author: 'AKUMA MD MINI', type: StickerTypes.CROPPED, quality: 80 });
      const buf = await sticker.toBuffer();
      await sock.sendMessage(jid, { audio: buf, mimetype: 'audio/mp4', ptt: true }, { quoted: m });
      await sock.sendMessage(jid, { sticker: buf }, { quoted: m });
    } catch { await sock.sendMessage(jid, { text: "❌ Voice Sticker bari una!" }, { quoted: m }); }
    return;
  }
}

module.exports = { handleConvert };

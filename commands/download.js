const fs = require('fs-extra');
const config = require('../config');
const yts = require('yt-search');
const ytdl = require('ytdl-core');
const axios = require('axios');

function themeBox(title, body) {
  return `⬛ *${title}* ⬛\n\n━━━━━━━━━━━━━━━━━━\n\n${body}\n\n━━━━━━━━━━━━━━━━━━\n\n${config.footer}`;
}

async function handleDownload(sock, m, config) {
  const msg = m.message?.conversation || m.message?.extendedTextMessage?.text || m.message?.imageMessage?.caption || '';
  if (!msg.startsWith(config.prefix)) return;
  const cmd = msg.slice(config.prefix.length).trim().split(' ')[0].toLowerCase();
  const args = msg.slice(config.prefix.length).trim().split(' ').slice(1).join(' ');
  const jid = m.key.remoteJid;
  const botImg = await fs.readFile(config.botImage).catch(() => null);

  // ===== .dlmenu =====
  if (cmd === 'dlmenu' || cmd === 'downloadmenu') {
    const sections = [{
      title: "⬛ AKUMA DOWNLOAD ⬛",
      rows: [
        { title: "🎵 Song", rowId: `${config.prefix}song`, description: "YouTube Song - mp3/doc/voice" },
        { title: "🎬 Video", rowId: `${config.prefix}video`, description: "YouTube Video - mp4/mp3" },
        { title: "🎵 TikTok", rowId: `${config.prefix}tt`, description: "TikTok Video Download" },
        { title: "📘 Facebook", rowId: `${config.prefix}fb`, description: "FB Video Download" },
        { title: "📸 Instagram", rowId: `${config.prefix}insta`, description: "Insta Video Download" },
        { title: "📱 APK", rowId: `${config.prefix}apk`, description: "APK File Download" },
      ]
    }];
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("DOWNLOAD MENU", "Download Command ekak select karanna 👇\n\nEx:\n.song Hanthanata\n.video Hanthanata"), footer: config.footer, title: "⬛ DOWNLOAD ⬛", buttonText: "SELECT DOWNLOAD ⬇️", sections }, { quoted: m });
    return;
  }

  // ===== .song =====
  if (cmd === 'song') {
    if (!args) return sock.sendMessage(jid, { text: themeBox("SONG DOWNLOAD", "Ex: .song Hanthanata\n\nType Select karanna:\n.song mp3 Hanthanata\n.song doc Hanthanata\n.song voice Hanthanata") }, { quoted: m });
    let type = 'mp3';
    let query = args;
    if (args.startsWith('mp3 ') || args.startsWith('doc ') || args.startsWith('voice ')) {
      type = args.split(' ')[0];
      query = args.split(' ').slice(1).join(' ');
    }
    await sock.sendMessage(jid, { text: themeBox("DOWNLOADING...", `🎵 Song: ${query}\n📦 Type: ${type}\n⏳ Poddak inna...`) }, { quoted: m });
    try {
      const search = await yts(query);
      const video = search.videos[0];
      if (!video) return sock.sendMessage(jid, { text: "❌ Song ekak hamba une naha!" }, { quoted: m });
      const stream = ytdl(video.url, { filter: 'audioonly', quality: 'highestaudio' });
      const chunks = [];
      for await (const c of stream) chunks.push(c);
      const buffer = Buffer.concat(chunks);
      const caption = themeBox("SONG DOWNLOADED 🎵", `🎵 Title: ${video.title}\n👤 Author: ${video.author.name}\n⏱️ Duration: ${video.timestamp}\n\nType: ${type}`);
      if (type === 'doc') await sock.sendMessage(jid, { document: buffer, mimetype: 'audio/mpeg', fileName: `${video.title}.mp3`, caption }, { quoted: m });
      else if (type === 'voice') await sock.sendMessage(jid, { audio: buffer, mimetype: 'audio/mp4', ptt: true }, { quoted: m });
      else await sock.sendMessage(jid, { audio: buffer, mimetype: 'audio/mpeg', caption }, { quoted: m });
    } catch (e) { await sock.sendMessage(jid, { text: "❌ Download karanna bari una! Ayeth try karanna." }, { quoted: m }); }
    return;
  }

  // ===== .video =====
  if (cmd === 'video') {
    if (!args) return sock.sendMessage(jid, { text: themeBox("VIDEO DOWNLOAD", "Ex: .video Hanthanata\n.video mp4 Hanthanata\n.video mp3 Hanthanata") }, { quoted: m });
    let type = 'mp4';
    let query = args;
    if (args.startsWith('mp4 ') || args.startsWith('mp3 ')) { type = args.split(' ')[0]; query = args.split(' ').slice(1).join(' '); }
    await sock.sendMessage(jid, { text: themeBox("DOWNLOADING...", `🎬 Video: ${query}\n📦 Type: ${type}\n⏳ Poddak inna...`) }, { quoted: m });
    try {
      const search = await yts(query);
      const video = search.videos[0];
      const url = video.url;
      if (type === 'mp3') {
        const stream = ytdl(url, { filter: 'audioonly', quality: 'highestaudio' });
        const chunks = []; for await (const c of stream) chunks.push(c);
        await sock.sendMessage(jid, { audio: Buffer.concat(chunks), mimetype: 'audio/mpeg', caption: themeBox("VIDEO TO MP3", video.title) }, { quoted: m });
      } else {
        // Quality: 360p default for speed
        const stream = ytdl(url, { filter: 'videoandaudio', quality: 'lowestvideo' });
        const chunks = []; for await (const c of stream) chunks.push(c);
        await sock.sendMessage(jid, { video: Buffer.concat(chunks), caption: themeBox("VIDEO DOWNLOADED 🎬", `🎬 ${video.title}\n👤 ${video.author.name}\n📺 Quality: 360p`) }, { quoted: m });
      }
    } catch (e) { await sock.sendMessage(jid, { text: "❌ Video download bari una!" }, { quoted: m }); }
    return;
  }

  // ===== .tt / .fb / .insta =====
  if (cmd === 'tt' || cmd === 'tiktok') {
    if (!args) return sock.sendMessage(jid, { text: themeBox("TIKTOK DOWNLOAD", "Ex: .tt <TikTok Link>") }, { quoted: m });
    await sock.sendMessage(jid, { text: themeBox("DOWNLOADING...", "TikTok Video Download wenawa...") }, { quoted: m });
    try {
      const res = await axios.get(`https://api.tikwm.com/api/?url=${encodeURIComponent(args)}`);
      const videoUrl = res.data?.data?.play;
      if (!videoUrl) throw new Error('No video');
      const vid = await axios.get(videoUrl, { responseType: 'arraybuffer' });
      await sock.sendMessage(jid, { video: Buffer.from(vid.data), caption: themeBox("TIKTOK DOWNLOADED", "TikTok Video by AKUMA") }, { quoted: m });
    } catch { await sock.sendMessage(jid, { text: "❌ TikTok download bari una! Link eka check karanna." }, { quoted: m }); }
    return;
  }

  if (cmd === 'fb') {
    if (!args) return sock.sendMessage(jid, { text: themeBox("FB DOWNLOAD", "Ex: .fb <FB Video Link>") }, { quoted: m });
    await sock.sendMessage(jid, { text: themeBox("DOWNLOADING...", "FB Video Download wenawa...") }, { quoted: m });
    try {
      const res = await axios.get(`https://api.vreden.my.id/api/fbdl?url=${encodeURIComponent(args)}`);
      const videoUrl = res.data?.result?.video || res.data?.url;
      const vid = await axios.get(videoUrl, { responseType: 'arraybuffer' });
      await sock.sendMessage(jid, { video: Buffer.from(vid.data), caption: themeBox("FB DOWNLOADED", "FB Video by AKUMA") }, { quoted: m });
    } catch { await sock.sendMessage(jid, { text: "❌ FB download bari una! Public video ekak daanna." }, { quoted: m }); }
    return;
  }

  if (cmd === 'insta') {
    if (!args) return sock.sendMessage(jid, { text: themeBox("INSTA DOWNLOAD", "Ex: .insta <Insta Link>") }, { quoted: m });
    await sock.sendMessage(jid, { text: themeBox("DOWNLOADING...", "Insta Video Download wenawa...") }, { quoted: m });
    try {
      const res = await axios.get(`https://api.vreden.my.id/api/instadl?url=${encodeURIComponent(args)}`);
      const videoUrl = res.data?.result?.[0]?.url || res.data?.result?.url;
      const vid = await axios.get(videoUrl, { responseType: 'arraybuffer' });
      await sock.sendMessage(jid, { video: Buffer.from(vid.data), caption: themeBox("INSTA DOWNLOADED", "Insta Video by AKUMA") }, { quoted: m });
    } catch { await sock.sendMessage(jid, { text: "❌ Insta download bari una! Public post ekak daanna." }, { quoted: m }); }
    return;
  }

  // ===== .apk =====
  if (cmd === 'apk') {
    if (!args) return sock.sendMessage(jid, { text: themeBox("APK DOWNLOAD", "Ex: .apk WhatsApp") }, { quoted: m });
    await sock.sendMessage(jid, { text: themeBox("SEARCHING...", `📱 APK: ${args}\n⏳ Hoya hoya innawa...`) }, { quoted: m });
    try {
      const res = await axios.get(`https://api.vreden.my.id/api/apk?query=${encodeURIComponent(args)}`);
      const app = res.data?.result?.[0] || res.data?.result;
      if (!app) throw new Error('Not found');
      const dl = await axios.get(app.download || app.link, { responseType: 'arraybuffer' });
      await sock.sendMessage(jid, { document: Buffer.from(dl.data), mimetype: 'application/vnd.android.package-archive', fileName: `${app.name || args}.apk`, caption: themeBox("APK DOWNLOADED 📱", `📱 App: ${app.name || args}\n📦 Type: Document`) }, { quoted: m });
    } catch { await sock.sendMessage(jid, { text: "❌ APK ekak hamba une naha!" }, { quoted: m }); }
    return;
  }
}

module.exports = { handleDownload };

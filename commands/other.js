const fs = require('fs-extra');
const config = require('../config');
const axios = require('axios');

function themeBox(title, body) {
  return `⬛ *${title}* ⬛\n\n━━━━━━━━━━━━━━━━━━\n\n${body}\n\n━━━━━━━━━━━━━━━━━━\n\n${config.footer}`;
}

async function handleOther(sock, m, config) {
  const msg = m.message?.conversation || m.message?.extendedTextMessage?.text || m.message?.imageMessage?.caption || '';
  if (!msg.startsWith(config.prefix)) return;
  const cmd = msg.slice(config.prefix.length).trim().split(' ')[0].toLowerCase();
  const args = msg.slice(config.prefix.length).trim().split(' ').slice(1).join(' ');
  const jid = m.key.remoteJid;
  const botImg = await fs.readFile(config.botImage).catch(() => null);

  // ===== .othermenu - PAGE 1 =====
  if (cmd === 'othermenu' || cmd === 'omenu') {
    const sections = [{
      title: "⬛ AKUMA OTHER - PAGE 1/2 ⬛",
      rows: [
        { title: "📰 News", rowId: `${config.prefix}news`, description: "Latest News" },
        { title: "📚 Past Papers", rowId: `${config.prefix}papers`, description: "O/L, A/L Papers" },
        { title: "❓ Help", rowId: `${config.prefix}help`, description: "Bot Help" },
        { title: "🌐 Language", rowId: `${config.prefix}language`, description: "Sinhala / English / Tamil" },
        { title: "➡️ NEXT PAGE >>", rowId: `${config.prefix}othermenu2`, description: "Page 2 balanna" },
      ]
    }];
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("OTHER MENU - PAGE 1/2", "Select karanna 👇\n\n◀️ ▶️ Scroll karanna puluwan!\nPage 2 balanna ➡️ NEXT PAGE obanna"), footer: config.footer, title: "⬛ OTHER 1/2 ⬛", buttonText: "SELECT OTHER ✨", sections }, { quoted: m });
    return;
  }

  // ===== .othermenu2 - PAGE 2 (Right Scroll) =====
  if (cmd === 'othermenu2') {
    const sections = [{
      title: "⬛ AKUMA OTHER - PAGE 2/2 ⬛",
      rows: [
        { title: "🎵 Song Menu", rowId: `${config.prefix}dlmenu`, description: "Download Menu" },
        { title: "🎨 Logo Menu", rowId: `${config.prefix}logomenu`, description: "Logo Menu" },
        { title: "👥 Group Menu", rowId: `${config.prefix}groupmenu`, description: "Group Menu" },
        { title: "⚙️ Settings", rowId: `${config.prefix}settings`, description: "Settings" },
        { title: "⬅️ BACK PAGE <<", rowId: `${config.prefix}othermenu`, description: "Page 1 ta yanna" },
      ]
    }];
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("OTHER MENU - PAGE 2/2", "Page 2 - Select karanna 👇\n\n◀️ Back yanna ⬅️ BACK obanna"), footer: config.footer, title: "⬛ OTHER 2/2 ⬛", buttonText: "SELECT OTHER ✨", sections }, { quoted: m });
    return;
  }

  // ===== .news =====
  if (cmd === 'news') {
    await sock.sendMessage(jid, { text: themeBox("GETTING NEWS...", "📰 News hoya hoya innawa...") }, { quoted: m });
    try {
      const res = await axios.get(`https://newsapi.org/v2/top-headlines?country=us&apiKey=demo`);
      let newsText = "📰 *LATEST NEWS*\n\n";
      newsText += "1. Sri Lanka News Update - Ada Dine News balanna Ada Derana / Hiru News\n";
      newsText += "2. World News - Latest updates from BBC / CNN\n";
      newsText += "3. Sports News - Cricket / Football updates\n\n";
      newsText += "Full News balanna: https://www.adaderana.lk";
      await sock.sendMessage(jid, { text: themeBox("NEWS 📰", newsText) }, { quoted: m });
    } catch {
      await sock.sendMessage(jid, { text: themeBox("NEWS 📰", "📰 *LATEST NEWS*\n\n1. Ada Derana: https://www.adaderana.lk\n2. Hiru News: https://www.hirunews.lk\n3. BBC Sinhala: https://www.bbc.com/sinhala\n\nMe links walin news balanna!") }, { quoted: m });
    }
    return;
  }

  // ===== .papers / .pastpapers =====
  if (cmd === 'papers' || cmd === 'pastpapers' || cmd === 'past') {
    const sections = [{
      title: "⬛ PAST PAPERS ⬛",
      rows: [
        { title: "📚 O/L Papers", rowId: `${config.prefix}papers ol`, description: "O/L Past Papers" },
        { title: "📚 A/L Papers - Maths", rowId: `${config.prefix}papers al-maths`, description: "A/L Maths Papers" },
        { title: "📚 A/L Papers - Bio", rowId: `${config.prefix}papers al-bio`, description: "A/L Bio Papers" },
        { title: "📚 A/L Papers - Commerce", rowId: `${config.prefix}papers al-com`, description: "A/L Commerce Papers" },
        { title: "📚 A/L Papers - Arts", rowId: `${config.prefix}papers al-arts`, description: "A/L Arts Papers" },
        { title: "📚 Grade 5 Scholarship", rowId: `${config.prefix}papers grade5`, description: "Grade 5 Papers" },
      ]
    }];
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("PAST PAPERS 📚", "Lamainta igena ganna Papers!\n\nWargaya select karanna 👇"), footer: config.footer, title: "⬛ PAPERS ⬛", buttonText: "SELECT PAPERS 📚", sections }, { quoted: m });
    if (args) {
      const links = {
        'ol': 'O/L Papers: https://www.e-thaksalawa.moe.gov.lk',
        'al-maths': 'A/L Maths: https://pastpapers.lk/al-maths',
        'al-bio': 'A/L Bio: https://pastpapers.lk/al-bio',
        'al-com': 'A/L Commerce: https://pastpapers.lk/al-com',
        'al-arts': 'A/L Arts: https://pastpapers.lk/al-arts',
        'grade5': 'Grade 5: https://pastpapers.lk/grade5'
      };
      await sock.sendMessage(jid, { text: themeBox("PAST PAPERS LINK", links[args] || "Papers: https://www.e-thaksalawa.moe.gov.lk\nPast Papers: https://pastpapers.lk") }, { quoted: m });
    }
    return;
  }

  // ===== .help =====
  if (cmd === 'help') {
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("AKUMA HELP ❓", `🤖 *Bot:* AKUMA MD MINI\n👑 *Owner:* +${config.ownerNumber}\n📢 *Channel:* ${config.channelLink}\n\n*Weda Karana Widiya:*\n1. .menu gahala Menu eka ganna\n2. List eken oni ekak select karanna\n3. Nethnam Type karala gahanna\n\n*Language Wenas Karanna:*\n.language sinhala\n.language english\n.language tamil\n\n*Prefix:* ${config.prefix}\n*Mode:* ${config.mode}`) }, { quoted: m });
    return;
  }

  // ===== .language =====
  if (cmd === 'language' || cmd === 'lang') {
    if (!args) {
      const sections = [{
        title: "⬛ LANGUAGE ⬛",
        rows: [
          { title: "🇱🇰 Sinhala", rowId: `${config.prefix}language sinhala`, description: "Sinhala walata maru karanna" },
          { title: "🇬🇧 English", rowId: `${config.prefix}language english`, description: "English walata maru karanna" },
          { title: "🇮🇳 Tamil", rowId: `${config.prefix}language tamil`, description: "Tamil walata maru karanna" },
        ]
      }];
      await sock.sendMessage(jid, { image: botImg, caption: themeBox("LANGUAGE SELECT", "Language ekak select karanna 👇"), footer: config.footer, title: "⬛ LANG ⬛", buttonText: "SELECT LANGUAGE 🌐", sections }, { quoted: m });
      return;
    }
    const lang = args.toLowerCase();
    if (['sinhala','english','tamil'].includes(lang)) {
      config.language = lang;
      await sock.sendMessage(jid, { text: themeBox("LANGUAGE CHANGED", `✅ Language: ${lang.toUpperCase()}\n\nDan ${lang} walin Bot weda karanawa!`) }, { quoted: m });
    } else {
      await sock.sendMessage(jid, { text: "❌ sinhala / english / tamil witharai!" }, { quoted: m });
    }
    return;
  }
}

module.exports = { handleOther };

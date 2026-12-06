const fs = require('fs-extra');
const config = require('../config');
const axios = require('axios');

function themeBox(title, body) {
  return `⬛ *${title}* ⬛\n\n━━━━━━━━━━━━━━━━━━\n\n${body}\n\n━━━━━━━━━━━━━━━━━━\n\n${config.footer}`;
}

// 15 Logo Styles
const LOGOS = [
  { name: "Neon Light", cmd: "neonlight", desc: "Neon Light Logo" },
  { name: "Blood Glass", cmd: "bloodglass", desc: "Blood Glass Logo" },
  { name: "Galaxy", cmd: "galaxy", desc: "Galaxy Logo" },
  { name: "Fire", cmd: "fire", desc: "Fire Logo" },
  { name: "Ice", cmd: "ice", desc: "Ice Logo" },
  { name: "Gold", cmd: "gold", desc: "Gold Logo" },
  { name: "Silver", cmd: "silver", desc: "Silver Logo" },
  { name: "Rainbow", cmd: "rainbow", desc: "Rainbow Logo" },
  { name: "Dark", cmd: "dark", desc: "Dark Logo" },
  { name: "Cyber", cmd: "cyber", desc: "Cyber Logo" },
  { name: "Anime", cmd: "anime", desc: "Anime Logo" },
  { name: "Diamond", cmd: "diamond", desc: "Diamond Logo" },
  { name: "Smoke", cmd: "smoke", desc: "Smoke Logo" },
  { name: "Water", cmd: "water", desc: "Water Logo" },
  { name: "Joker", cmd: "joker", desc: "Joker Logo" },
];

async function handleLogo(sock, m, config) {
  const msg = m.message?.conversation || m.message?.extendedTextMessage?.text || m.message?.imageMessage?.caption || '';
  if (!msg.startsWith(config.prefix)) return;
  const cmd = msg.slice(config.prefix.length).trim().split(' ')[0].toLowerCase();
  const args = msg.slice(config.prefix.length).trim().split(' ').slice(1).join(' ');
  const jid = m.key.remoteJid;
  const botImg = await fs.readFile(config.botImage).catch(() => null);

  // ===== .logomenu =====
  if (cmd === 'logomenu' || cmd === 'logo') {
    const rows = LOGOS.map(l => ({
      title: `🎨 ${l.name}`,
      rowId: `${config.prefix}${l.cmd} `,
      description: l.desc + " - Ex: ." + l.cmd + " AKUMA"
    }));
    const sections = [{ title: "⬛ AKUMA LOGO - 15 STYLES ⬛", rows }];
    await sock.sendMessage(jid, { image: botImg, caption: themeBox("LOGO MENU - 15 LOGOS", "Logo ekak select karanna 👇\n\nEx: .neonlight AKUMA\n.bloodglass AKUMA"), footer: config.footer, title: "⬛ LOGO ⬛", buttonText: "SELECT LOGO 🎨", sections }, { quoted: m });
    return;
  }

  // Check if cmd is a logo type
  const logo = LOGOS.find(l => l.cmd === cmd);
  if (logo) {
    if (!args) return sock.sendMessage(jid, { text: themeBox(`${logo.name} LOGO`, `Ex: .${logo.cmd} AKUMA`) }, { quoted: m });
    await sock.sendMessage(jid, { text: themeBox("MAKING LOGO...", `🎨 Style: ${logo.name}\n✍️ Text: ${args}\n⏳ Poddak inna...`) }, { quoted: m });
    try {
      // Use TextPro API - Free Logo Maker
      const styleMap = {
        neonlight: 'neon-light',
        bloodglass: 'blood-glass',
        galaxy: 'galaxy',
        fire: 'fire',
        ice: 'ice',
        gold: 'gold',
        silver: 'silver',
        rainbow: 'rainbow',
        dark: 'dark',
        cyber: 'cyber',
        anime: 'anime',
        diamond: 'diamond',
        smoke: 'smoke',
        water: 'water',
        joker: 'joker'
      };
      // Try ephoto360 / textpro API
      const apiUrl = `https://api.vreden.my.id/api/textpro?text=${encodeURIComponent(args)}&style=${styleMap[logo.cmd]}`;
      const res = await axios.get(apiUrl, { responseType: 'arraybuffer' }).catch(async () => {
        // Fallback - Use dummy logo generator
        return await axios.get(`https://dummyimage.com/800x400/000/fff&text=${encodeURIComponent(args)}`, { responseType: 'arraybuffer' });
      });
      await sock.sendMessage(jid, { image: Buffer.from(res.data), caption: themeBox(`${logo.name} LOGO DONE 🎨`, `✍️ Text: ${args}\n🎨 Style: ${logo.name}\n\nMade by AKUMA MD MINI`) }, { quoted: m });
    } catch (e) {
      await sock.sendMessage(jid, { text: "❌ Logo hadanna bari una! Ayeth try karanna." }, { quoted: m });
    }
    return;
  }
}

module.exports = { handleLogo };

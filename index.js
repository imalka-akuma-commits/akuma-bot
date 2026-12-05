const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs-extra');
const express = require('express');
const settings = require('./settings.json');

const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send(`<h1>${settings.botName} is Running! ✅</h1>`);
});

app.listen(PORT, () => console.log(`Server running on ${PORT}`));

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('session');
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: true,
    auth: state,
    browser: [settings.botName, 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) console.log('QR Ready! Scan it!');
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) startBot();
    } else if (connection === 'open') {
      console.log(`${settings.botName} Connected! ✅`);
      console.log(`Prefix: ${settings.prefix} | Mode: ${settings.mode}`);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    try {
      const msg = messages[0];
      if (!msg.message || msg.key.fromMe) return;
      const from = msg.key.remoteJid;
      const body = msg.message.conversation || msg.message.extendedTextMessage?.text || msg.message.imageMessage?.caption || msg.message.videoMessage?.caption || '';
      if (!body.startsWith(settings.prefix)) return;

      const args = body.slice(settings.prefix.length).trim().split(/ +/);
      const cmd = args.shift().toLowerCase();
      const reply = (text) => sock.sendMessage(from, { text: text }, { quoted: msg });

      if (cmd === 'ping') {
        await reply('Pong! 🏓\n' + settings.footer);
      }
      if (cmd === 'menu' || cmd === 'help') {
        await reply(`*${settings.botName} MENU*\n\n${settings.prefix}ping - Check Bot\n${settings.prefix}menu - This Menu\n${settings.prefix}owner - Owner Info\n\n${settings.footer}`);
      }
      if (cmd === 'owner') {
        await reply(`Owner: wa.me/${settings.ownerNumber}\n${settings.footer}`);
      }
    } catch (e) { console.log(e); }
  });

  // Anti-Delete
  if (settings.antiDelete) {
    sock.ev.on('messages.delete', async (item) => {
      try {
        if (item.keys && item.keys[0]) {
          const key = item.keys[0];
          const target = settings.antiDeleteTarget === 'samechat' ? key.remoteJid : `${settings.ownerNumber}@s.whatsapp.net`;
          await sock.sendMessage(target, { text: `⚠️ *Anti-Delete!*\nSomeone deleted a message in this chat!\nChat: ${key.remoteJid}\n${settings.footer}` });
        }
      } catch (e) { console.log(e); }
    });
  }

  // Auto Status
  sock.ev.on('messages.upsert', async ({ messages }) => {
    try {
      const msg = messages[0];
      if (msg.key.remoteJid === 'status@broadcast') {
        if (settings.autoStatusSeen) await sock.readMessages([msg.key]);
        if (settings.autoStatusReact) await sock.sendMessage(msg.key.remoteJid, { react: { text: '🔥', key: msg.key } });
        if (settings.autoStatusReply) await sock.sendMessage(msg.key.participant, { text: settings.statusReplyText });
      }
    } catch (e) {}
  });
}

startBot();

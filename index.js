// AKUMA-MD - FadeHost Ready
const express = require('express');
const pino = require('pino');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');

// --- 1. FADEHOST WEB SERVER ---
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send(`<h1>🔥 AKUMA-MD is Online!</h1><p>Bot Status: Running</p><p>Time: ${new Date().toLocaleString('en-LK', {timeZone: 'Asia/Colombo'})}</p>`);
});
app.get('/health', (req, res) => res.send('OK'));
app.get('/pair', (req, res) => {
  res.send(`<h1>Pair Code: ${global.pairCode || 'Generating... Wait 10s & Refresh'}</h1>`);
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[SERVER] Running on PORT ${PORT}`);
});

// --- 2. BOT CONFIG ---
const OWNER_NUMBER = process.env.OWNER_NUMBER || '947XXXXXXXX';
const BOT_NAME = 'AKUMA-MD';
const PREFIX = '.';
const PAIRING_NUMBER = process.env.PAIRING_NUMBER || '947XXXXXXXX'; // Pair කරන්න ඕනේ Number එක, + නැතුව

// FadeHost එකේ /data එකේ විතරයි Files මැකෙන්නේ නැත්තේ!
const AUTH_DIR = process.env.AUTH_DIR || '/data/auth';
if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });

global.pairCode = null;

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    auth: state,
    browser: ['AKUMA-MD', 'Chrome', '1.0.0'],
    syncFullHistory: false,
  });

  sock.ev.on('creds.update', saveCreds);

  // --- PAIRING CODE ---
  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(PAIRING_NUMBER);
        global.pairCode = code;
        console.log(`\n================================`);
        console.log(`🔑 PAIR CODE: ${code}`);
        console.log(`WhatsApp > Linked Devices > Link with phone number`);
        console.log(`Link: http://localhost:${PORT}/pair`);
        console.log(`================================\n`);
      } catch (e) { console.log('Pair Error:', e.message); }
    }, 3000);
  }

  // --- CONNECTION ---
  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed, reconnecting:', shouldReconnect);
      if (shouldReconnect) startBot();
    } else if (connection === 'open') {
      console.log(`✅ ${BOT_NAME} Connected!`);
      global.pairCode = 'CONNECTED ✅';
    }
  });

  // --- MESSAGES / COMMANDS ---
  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;
    const from = msg.key.remoteJid;
    const body = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
    if (!body.startsWith(PREFIX)) return;

    const args = body.slice(PREFIX.length).trim().split(/ +/);
    const cmd = args.shift().toLowerCase();
    const reply = (text) => sock.sendMessage(from, { text }, { quoted: msg });

    console.log(`[CMD] ${cmd} from ${from}`);

    if (cmd === 'ping') {
      reply(`🏓 *Pong!*\n\n⚡ Speed: Fast\n🤖 Bot: ${BOT_NAME}\n✅ Status: Online on FadeHost`);
    }
    else if (cmd === 'menu' || cmd === 'help') {
      reply(`🔥 *${BOT_NAME} MENU* 🔥\n\n╭─『 INFO 』\n│ • .ping - Speed Check\n│ • .menu - This Menu\n│ • .owner - Owner Info\n╰───────────────\n\n> Powered by FadeHost`);
    }
    else if (cmd === 'owner') {
      reply(`👑 *Owner:* wa.me/${OWNER_NUMBER}`);
    }
    else if (cmd === 'alive') {
      reply(`🔥 *AKUMA-MD IS ALIVE!*\n\n✅ Running 24/7 on FadeHost\n🌍 Region: Singapore`);
    }
  });
}

startBot();

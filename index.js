const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs-extra');
const config = require('./config');

// Commands Import
const { handleCommand } = require('./commands/general');
const { handleGroup } = require('./commands/group');
const { handleDownload } = require('./commands/download');
const { handleConvert } = require('./commands/convert');
const { handleLogo } = require('./commands/logo');
const { handleOther } = require('./commands/other');

let sock = null;
let pairRequested = false;

// === SESSION ID SETUP ===
async function setupSessionId() {
  await fs.ensureDir('./session');
  if (process.env.SESSION_ID) {
    try {
      let sessionId = process.env.SESSION_ID.trim();
      if (sessionId.startsWith('AKUMA~')) sessionId = sessionId.replace('AKUMA~', '');
      const credsData = Buffer.from(sessionId, 'base64').toString('utf-8');
      await fs.writeFile('./session/creds.json', credsData);
      console.log('✅ SESSION_ID එකෙන් Session Restore කළා!');
    } catch (e) {
      console.log('SESSION_ID Error:', e.message);
    }
  }
}

// === SESSION ID හදනවා ===
async function generateSessionId() {
  try {
    const creds = await fs.readFile('./session/creds.json', 'utf-8');
    const b64 = Buffer.from(creds).toString('base64');
    const sessionId = `AKUMA~${b64}`;
    console.log('\n========================================');
    console.log('🔑 YOUR SESSION_ID:');
    console.log(sessionId);
    console.log('========================================\n');
    return sessionId;
  } catch (e) {
    console.log('Session ID Gen Error:', e.message);
  }
}

async function startAKUMA() {
  await setupSessionId();
  const { state, saveCreds } = await useMultiFileAuthState('./session');
  const { version } = await fetchLatestBaileysVersion();

  sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    auth: state,
    browser: Browsers.macOS('Chrome'),
    markOnlineOnConnect: true,
    syncFullHistory: false,
    keepAliveIntervalMs: 10000,
    connectTimeoutMs: 60000,
    defaultQueryTimeoutMs: 60000,
  });
  sock.ev.on('creds.update', saveCreds);

  // === PAIR CODE ===
  async function requestPair() {
    if (pairRequested) return;
    if (sock.authState.creds.registered) return;
    if (process.env.SESSION_ID) return;
    pairRequested = true;
    try {
      await new Promise(r => setTimeout(r, 3000));
      const phoneNumber = process.env.PHONE_NUMBER || config.ownerNumber;
      const code = phoneNumber.replace(/[^0-9]/g, '');
      console.log('Requesting Pair Code for:', code);
      const pairCode = await sock.requestPairingCode(code);
      console.log(`\n========================================`);
      console.log(`✅ YOUR PAIR CODE: ${pairCode}`);
      console.log(`WhatsApp > Linked Devices > Link with Phone Number`);
      console.log(`========================================\n`);
    } catch (e) {
      console.log('Pair Error:', e.message);
      pairRequested = false;
    }
  }

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'connecting' && !sock.authState.creds.registered) requestPair();

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
      console.log(`Connection Closed (Code: ${statusCode}) - Reconnecting in 10s...`);
      if (shouldReconnect) setTimeout(() => { pairRequested = false; startAKUMA(); }, 10000);
    } else if (connection === 'open') {
      console.log('✅ CONNECTED! AKUMA MD ONLINE');
      const sessionId = await generateSessionId();
      try {
        const img = await fs.readFile(config.botImage);
        const caption = `⬛ *AKUMA MD MINI BOT SUCCESSFULLY CONNECTED !* ⬛\n\n🤖 Bot: AKUMA MD MINI\n👑 Owner: ${config.ownerNumber}\n📢 Channel: ${config.channelLink}\n\nType *.menu* to Start!\n\n🔑 SESSION_ID:\n\`${sessionId}\`\n\n${config.footer}`;
        await sock.sendMessage(config.ownerNumber + '@s.whatsapp.net', { image: img, caption });
      } catch (e) { console.log('Connected Msg Error', e.message); }
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    try {
      const m = messages[0];
      if (!m.message || m.key.fromMe) return;
      const jid = m.key.remoteJid;
      const sender = m.key.participant || m.key.remoteJid;
      if (jid === 'status@broadcast') {
        if (config.autoStatusSeen) await sock.readMessages([m.key]);
        if (config.autoStatusReact) await sock.sendMessage(jid, { react: { text: '🔥', key: m.key } });
        if (config.autoStatusReply) await sock.sendMessage(sender, { text: `⬛ *Status Seen by AKUMA* ⬛\n\n🔥 Your Status Seen!\n\n${config.footer}` });
        return;
      }
      if (m.message?.protocolMessage?.type === 0 && config.antiDelete) {
        const target = config.antiDeleteTo === 'owner' ? config.ownerNumber + '@s.whatsapp.net' : jid;
        await sock.sendMessage(target, { text: `⬛ *DELETED MESSAGE RECOVERED* ⬛\n\n👤 From: @${sender.split('@')[0]}\n\n${config.footer}`, mentions: [sender] });
        return;
      }
      await handleCommand(sock, m, config);
      await handleGroup(sock, m, config);
      await handleDownload(sock, m, config);
      await handleConvert(sock, m, config);
      await handleLogo(sock, m, config);
      await handleOther(sock, m, config);
    } catch (e) { console.log('Msg Error', e.message); }
  });
}

process.on('uncaughtException', (e) => console.log('Uncaught:', e.message));
process.on('unhandledRejection', (e) => console.log('Unhandled:', e.message));
startAKUMA();

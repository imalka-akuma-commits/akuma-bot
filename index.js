const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs-extra');
const config = require('./config');
const { handleCommand } = require('./commands/general');
const { handleGroup } = require('./commands/group');
const { handleDownload } = require('./commands/download');
const { handleConvert } = require('./commands/convert');
const { handleLogo } = require('./commands/logo');
const { handleOther } = require('./commands/other');

let pairingCodeRequested = false;
let currentPairCode = null;
let isPairing = false;
let sock = null;

async function startAKUMA() {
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
    // Connection එක ලේසියෙන් Close නොවෙන්න
    keepAliveIntervalMs: 10000,
    connectTimeoutMs: 60000,
    defaultQueryTimeoutMs: 60000,
    retryRequestDelayMs: 2000,
  });
  sock.ev.on('creds.update', saveCreds);

  // === PAIR CODE - CLOSE නොවී අල්ලගෙන ඉන්න ===
  async function requestPair() {
    if (isPairing) return;
    if (sock.authState.creds.registered) return;
    isPairing = true;
    pairingCodeRequested = true;

    while (!sock.authState.creds.registered) {
      try {
        await new Promise(r => setTimeout(r, 3000));
        const phoneNumber = process.env.PHONE_NUMBER || config.ownerNumber;
        const code = phoneNumber.replace(/[^0-9]/g, '');
        console.log('Requesting Pair Code for:', code);
        currentPairCode = await sock.requestPairingCode(code);
        console.log(`\n========================================`);
        console.log(`✅ YOUR PAIR CODE: ${currentPairCode}`);
        console.log(`========================================`);
        console.log(`WhatsApp > Linked Devices > Link with phone number`);
        console.log(`Connection එක Close වෙන්නේ නෑ! Code එක ගහනකන් ඉන්නවා!`);
        console.log(`========================================\n`);
        // Code එක ගහනකන්ම මෙතනම ඉන්නවා - Close වුනත් loop එකෙන් එලියට යන්නේ නෑ!
        // තත්පර 120ක් ඉඳලා ආයෙ Check කරනවා
        for (let i = 0; i < 120; i++) {
          if (sock.authState.creds.registered) break;
          await new Promise(r => setTimeout(r, 1000));
        }
        if (sock.authState.creds.registered) break;
        // තාම Connect වෙලා නැත්නම් ආයෙම Code එකම පෙන්නනවා, අලුත් එකක් හදන්නේ නෑ!
        console.log(`\n⏳ තාම Connect වෙලා නෑ! ඔයාගේ Code එක: ${currentPairCode}`);
        console.log(`ඒ Code එකම ආයෙ ගහලා බලන්න!`);
      } catch (e) {
        console.log('Pair Error:', e.message);
        console.log('Retrying in 10s... Connection එක නවත්තන්නේ නෑ!');
        await new Promise(r => setTimeout(r, 10000));
        // Socket එක Close වෙලා නම් ආයෙ හදනවා, ඒත් Session එක මකන්නේ නෑ!
        if (!sock || sock.authState.creds.registered) break;
        // Loop එක දිගටම යනවා
      }
    }
    isPairing = false;
  }

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === 'connecting' && !sock.authState.creds.registered) {
      requestPair();
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      // Pairing වෙලා ඉන්න වෙලාවේ Close වුනොත් - ඉක්මනට Reconnect වෙන්නේ නෑ!
      // තත්පර 15ක් ඉඳලා Session එක තියාගෙනම ආයෙ Connect වෙනවා!
      if (!sock.authState.creds.registered) {
        console.log(`Connection Closed (Code: ${statusCode}) - ඒත් Pairing එක නවත්තන්නේ නෑ!`);
        console.log(`තත්පර 15න් ආයෙ Connect වෙනවා... Code එක: ${currentPairCode || 'එනවා...'}`);
        setTimeout(() => {
          pairingCodeRequested = false;
          isPairing = false;
          startAKUMA();
        }, 15000);
        return;
      }

      console.log('Connection Closed, Reconnecting in 10s...');
      if (shouldReconnect) {
        setTimeout(() => startAKUMA(), 10000);
      }
    } else if (connection === 'open') {
      console.log('✅ CONNECTED! AKUMA MD ONLINE');
      currentPairCode = null;
      pairingCodeRequested = false;
      isPairing = false;
      try {
        const img = await fs.readFile(config.botImage);
        const caption = `⬛ *AKUMA MD MINI BOT SUCCESSFULLY CONNECTED !* ⬛\n\n━━━━━━━━━━━━━━━━━━\n\n🤖 *Bot Name:* AKUMA MD MINI\n👑 *Owner:* ${config.ownerNumber}\n📢 *Channel:* ${config.channelLink}\n⚡ *Speed:* Ultra Fast\n\n━━━━━━━━━━━━━━━━━━\n\nType *.menu* to Start!\n\n${config.footer}`;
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

// Crash වුනත් නවත්තන්නේ නෑ!
process.on('uncaughtException', (e) => console.log('Uncaught, Continuing...', e.message));
process.on('unhandledRejection', (e) => console.log('Unhandled, Continuing...', e.message));

startAKUMA();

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

async function startAKUMA() {
  const { state, saveCreds } = await useMultiFileAuthState('./session');
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    auth: state,
    browser: Browsers.macOS('Chrome'),
    markOnlineOnConnect: true,
    syncFullHistory: false,
  });
  sock.ev.on('creds.update', saveCreds);

  if (!sock.authState.creds.registered) {
    const phoneNumber = process.env.PHONE_NUMBER || config.ownerNumber;
    const code = phoneNumber.replace(/[^0-9]/g, '');
    const requestPair = async () => {
      try {
        if (pairingCodeRequested) return;
        pairingCodeRequested = true;
        const pairCode = await sock.requestPairingCode(code);
        console.log(`\n✅ YOUR PAIR CODE: ${pairCode}\n`);
        console.log(`WhatsApp > Linked Devices > Link with phone number`);
        setTimeout(() => { pairingCodeRequested = false; }, 45000);
      } catch (e) { console.log('Pair Error, Retrying in 45s...'); pairingCodeRequested = false; setTimeout(requestPair, 45000); }
    };
    setInterval(async () => { if (!sock.authState.creds.registered) await requestPair(); }, 45000);
    await requestPair();
  }

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection Closed, Reconnecting...');
      if (shouldReconnect) startAKUMA();
    } else if (connection === 'open') {
      console.log('✅ CONNECTED! AKUMA MD ONLINE');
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
startAKUMA();

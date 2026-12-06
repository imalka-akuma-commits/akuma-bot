const express = require('express');
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// --- FadeHost එකට ඕනේ Server එක ---
app.get('/', (req, res) => {
  res.send(`
    <h1>🔥 AKUMA-MD is Online!</h1>
    <p>Bot is Running on FadeHost</p>
    <a href="/pair">Get Pair Code</a>
  `);
});

app.get('/pair', async (req, res) => {
  res.send(`
    <h2>Pair Code</h2>
    <form method="POST" action="/pair">
      <input name="number" placeholder="947XXXXXXXX" required />
      <button type="submit">Get Code</button>
    </form>
  `);
});

app.post('/pair', async (req, res) => {
  let num = req.body.number.replace(/[^0-9]/g, '');
  try {
    const { state, saveCreds } = await useMultiFileAuthState('./session');
    const sock = makeWASocket({
      logger: pino({ level: 'silent' }),
      auth: state,
      printQRInTerminal: false,
      browser: ['AKUMA-MD', 'Chrome', '1.0.0']
    });
    sock.ev.on('creds.update', saveCreds);
    let code = await sock.requestPairingCode(num);
    res.send(`<h1>Your Pair Code: ${code}</h1><p>WhatsApp > Linked Devices > Link with phone number</p>`);
  } catch (e) {
    res.send(`Error: ${e.message}`);
  }
});

// --- WhatsApp Bot Start ---
async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('./session');
  const { version } = await fetchLatestBaileysVersion();
  const sock = makeWASocket({
    version,
    logger: pino({ level: 'silent' }),
    auth: state,
    printQRInTerminal: true,
    browser: ['AKUMA-MD', 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      console.log('Connection closed, reconnecting:', shouldReconnect);
      if (shouldReconnect) startBot();
    } else if (connection === 'open') {
      console.log('✅ AKUMA-MD Connected to WhatsApp!');
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
    const from = msg.key.remoteJid;

    if (text.toLowerCase() === '.alive' || text.toLowerCase() === '.ping') {
      await sock.sendMessage(from, { text: '🔥 *AKUMA-MD is Online!* 🔥\n\nBot Working Perfect!' });
    }
    if (text.toLowerCase() === '.menu') {
      await sock.sendMessage(from, { text: '🔥 *AKUMA-MD MENU* 🔥\n\n.alive - Check Bot\n.menu - Menu\n.ping - Ping' });
    }
  });
}

startBot();

// --- වැදගත්ම Line එක! 0.0.0.0 ---
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Server Running on Port ${PORT}`);
});

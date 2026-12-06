const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session');
    const { version } = await fetchLatestBaileysVersion();
    
    const sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        printInTerminal: true,
        auth: state,
        browser: ['AKUMA MINI', 'Chrome', '1.0']
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Connection closed, reconnecting...', shouldReconnect);
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log('✅ AKUMA MINI ONLINE!');
        }
    });

    // Pair Code - Phone Number එකෙන් Login වෙන්න
    if (!sock.authState.creds.registered) {
        const phoneNumber = "947XXXXXXXX"; // 👈 මෙතන ඔයාගේ Number එක දාන්න - 94 එක්ක!
        setTimeout(async () => {
            const code = await sock.requestPairingCode(phoneNumber);
            console.log(`\n\n🔥 YOUR PAIR CODE: ${code}\n\n`);
        }, 3000);
    }

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        
        const from = msg.key.remoteJid;
        const body = msg.message.conversation || msg.message.extendedTextMessage?.text || "";
        
        // Commands
        if (body === ".menu" || body === ".help") {
            await sock.sendMessage(from, { text: `👹 *AKUMA MINI MENU*\n\n.menu - Menu එක\n.ping - Bot Speed\n.owner - Owner\n.sticker - Sticker හදන්න\n\n> AKUMA MINI BY YOU` }, { quoted: msg });
        }
        if (body === ".ping") {
            await sock.sendMessage(from, { text: `⚡ Pong! AKUMA MINI Online!` }, { quoted: msg });
        }
        if (body === ".owner") {
            await sock.sendMessage(from, { text: `👑 Owner: wa.me/947XXXXXXXX` }, { quoted: msg });
        }
    });
}

startBot();

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');
const app = express();

app.get('/', (req, res) => res.send('AKUMA MD MINI - ONLINE ✅'));
app.listen(process.env.PORT || 3000, () => console.log('Server Running'));

async function start() {
    const { state, saveCreds } = await useMultiFileAuthState('session');
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: ['AKUMA-MD', 'Chrome', '1.0.0']
    });

    sock.ev.on('creds.update', saveCreds);

    // Pair Code එක ගන්න තැන
    if (!sock.authState.creds.registered) {
        const phone = process.env.PHONE_NUMBER;
        if (!phone) {
            console.log('❌ PHONE_NUMBER Variable එක දාලා නෑ! Railway Variables වලට දාන්න');
            return;
        }
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode(phone);
                console.log('================================');
                console.log('🔥 ඔයාගේ PAIR CODE එක: ' + code);
                console.log('================================');
            } catch (e) {
                console.log('Pair Code Error: ' + e.message);
            }
        }, 3000);
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('Connection Closed, Reconnecting...');
            if (shouldReconnect) start();
        } else if (connection === 'open') {
            console.log('✅ CONNECTED! AKUMA MD ONLINE');
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const m = messages[0];
        if (!m.message || m.key.fromMe) return;
        const text = m.message.conversation || m.message.extendedTextMessage?.text || '';
        const from = m.key.remoteJid;

        if (text.toLowerCase() === '.ping') {
            await sock.sendMessage(from, { text: '🏓 Pong! AKUMA MD Online ✅' });
        }
        if (text.toLowerCase() === '.menu') {
            await sock.sendMessage(from, { text: '🤖 *AKUMA MD MINI*\n\n.ping - Check Bot\n.menu - Menu' });
        }
    });
}
start();

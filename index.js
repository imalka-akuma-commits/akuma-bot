const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');
const app = express();

app.get('/', (req, res) => res.send('AKUMA MD MINI - ONLINE ✅'));
app.listen(process.env.PORT || 3000, () => console.log('Server Running'));

async function start() {
    // session -> session2 කරලා තියෙන්නේ පරණ Block වුණ Session එක අයින් කරන්න
    const { state, saveCreds } = await useMultiFileAuthState('session2');

    const sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: Browsers.ubuntu('Chrome'),
        syncFullHistory: false,
        markOnlineOnConnect: true
    });

    sock.ev.on('creds.update', saveCreds);

    if (!sock.authState.creds.registered) {
        const phone = process.env.PHONE_NUMBER;
        if (!phone) {
            console.log('❌ PHONE_NUMBER Variable එක දාලා නෑ!');
            return;
        }
        console.log('📱 Pair Code ඉල්ලන Number එක: ' + phone);
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode(phone);
                console.log('================================');
                console.log('🔥 ඔයාගේ PAIR CODE එක: ' + code);
                console.log('================================');
            } catch (e) {
                console.log('Pair Code Error: ' + e.message);
            }
        }, 15000);
    } else {
        console.log('✅ දැනටමත් Pair වෙලා තියෙනවා! Connecting...');
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            console.log('Connection Closed, Code:', statusCode);

            // 405 / 428 නම් ආයෙත් Try කරන්නේ නෑ - Loop එක නවත්තනවා
            if (statusCode === 405 || statusCode === 428) {
                console.log('❌ WhatsApp එක Pair Code Reject කලා. Number එක / Session එක වැරදියි. Redeploy කරන්න එපා!');
                return;
            }

            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) {
                console.log('Reconnecting in 10 seconds...');
                setTimeout(() => start(), 10000);
            }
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

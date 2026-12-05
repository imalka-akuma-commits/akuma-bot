const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const pino = require('pino');
const express = require('express');
const fs = require('fs');
const readline = require('readline');
const app = express();

app.get('/', (req, res) => res.send('AKUMA MD MINI - ONLINE ✅'));
app.listen(process.env.PORT || 3000, () => console.log('Server Running on 3000'));

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const question = (q) => new Promise((res) => rl.question(q, res));

async function start() {
    const { state, saveCreds } = await useMultiFileAuthState('session2');
    const { version } = await fetchLatestBaileysVersion();
    console.log('Using WhatsApp Version:', version);

    const sock = makeWASocket({
        version: version,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        auth: state,
        browser: Browsers.ubuntu('Chrome'),
        syncFullHistory: false,
        markOnlineOnConnect: true
    });

    sock.ev.on('creds.update', saveCreds);

    if (!sock.authState.creds.registered) {
        let phone = process.env.PHONE_NUMBER;
        // Termux එකේ Number එක අහනවා
        if (!phone) {
            console.log('📱 Phone Number එකක් නැහැ!');
            phone = await question('👉 ඔයාගේ WhatsApp Number එක දාන්න (Ex: 947XXXXXXXX): ');
            phone = phone.replace(/[^0-9]/g, '');
        }
        console.log('📱 Pair Code ඉල්ලන Number එක: ' + phone);
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode(phone);
                console.log('================================');
                console.log('🔥 ඔයාගේ PAIR CODE එක: ' + code);
                console.log('================================');
                console.log('WhatsApp > Linked Devices > Link with phone number වල ගහන්න!');
            } catch (e) {
                console.log('Pair Code Error: ' + e.message);
            }
        }, 8000);
    } else {
        console.log('✅ දැනටමත් Pair වෙලා තියෙනවා! Connecting...');
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            console.log('Connection Closed, Code:', statusCode);
            if (statusCode === 405 || statusCode === 428) {
                console.log('❌ WhatsApp එක Pair Code Reject කලා. session2 Folder එක Delete කරලා ආයේ Try කරන්න');
                return;
            }
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) {
                console.log('Reconnecting in 10 seconds...');
                setTimeout(() => start(), 10000);
            } else {
                console.log('❌ Logged Out! session2 Delete කරලා ආයේ Run කරන්න');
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

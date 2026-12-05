const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { headless: true, args: ['--no-sandbox'] }
});

client.on('qr', qr => {
    qrcode.generate(qr, { small: true });
    console.log('QR SCAN KARAPAN MACHAN!');
});

client.on('ready', () => {
    console.log('AKUMA BOT ONLINE! 🔥');
});

client.on('message', async msg => {
    const text = msg.body.toLowerCase();
    const chat = await msg.getChat();

    if (text === '.ping') {
        msg.reply('Pong! 🏓 AKUMA BOT ONLINE!');
    }

    if (text === '.menu' || text === '.help') {
        msg.reply(`*🔥 AKUMA BOT MENU 🔥*\n\n*.ping* - Bot alive da balanna\n*.menu* - Menu eka\n*.owner* - Owner\n*.sticker* - Photo ekak sticker karanna`);
    }

    if (text === '.owner') {
        msg.reply('Owner: Imalka Akuma 👑');
    }

    if (text === '.sticker') {
        if (msg.hasMedia) {
            const media = await msg.downloadMedia();
            await msg.reply(media, undefined, { sendMediaAsSticker: true });
        } else {
            msg.reply('Photo ekak ewala .sticker kiyala reply karapan!');
        }
    }
});

client.initialize();

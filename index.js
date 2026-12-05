let pairingTried = false;

sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'close') {
        const code = lastDisconnect?.error?.output?.statusCode;
        console.log('Connection Closed, Code:', code);
        // 428 = Connection Closed by WhatsApp - ආයෙත් Try කරන්න එපා
        if (code === 428) {
            console.log('❌ WhatsApp එක Connection එක Close කලා. පැය 1ක් ඉඳලා ආයෙත් Redeploy කරන්න');
            return; // Loop එක නවත්තනවා
        }
        const shouldReconnect = code !== DisconnectReason.loggedOut;
        if (shouldReconnect) {
            console.log('Reconnecting in 10 seconds...');
            setTimeout(() => start(), 10000);
        }
    } else if (connection === 'open') {
        console.log('✅ CONNECTED! AKUMA MD ONLINE');
    }
});

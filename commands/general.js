module.exports = {
  ping: async (sock, msg) => {
    await sock.sendMessage(msg.key.remoteJid, { text: '🏓 Pong! AKUMA MD Online! ⚡' }, { quoted: msg });
  },
  alive: async (sock, msg) => {
    await sock.sendMessage(msg.key.remoteJid, { text: '🔥 AKUMA MD Alive! Bot Working! 👑' }, { quoted: msg });
  },
  menu: async (sock, msg) => {
    await sock.sendMessage(msg.key.remoteJid, { text: '👑 AKUMA MD MENU\n\n.ping - Check Bot\n.alive - Alive\n.owner - Owner Info' }, { quoted: msg });
  },
  owner: async (sock, msg) => {
    await sock.sendMessage(msg.key.remoteJid, { text: '👑 Owner: AKUMA' }, { quoted: msg });
  }
};

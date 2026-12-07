const { Client, GatewayIntentBits } = require('discord.js');

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

client.once('ready', () => {
  console.log(`Akuma Online! 😈 ${client.user.tag}`);
});

client.on('messageCreate', (msg) => {
  if (msg.author.bot) return;
  if (msg.content === '!ping') {
    msg.reply(`Pong! 🏓 ${client.ws.ping}ms | Akuma Online! 😈`);
  }
});

client.login(process.env.TOKEN);

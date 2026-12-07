// Shared owner-only menu helpers. Never attach close controls to public game boards.
const {ActionRowBuilder,ButtonBuilder,ButtonStyle,MessageFlags}=require('discord.js');
const menuRegistry=new Map();
function closeButton(id){return new ButtonBuilder().setCustomId(id).setLabel('Fermer').setEmoji('🗑️').setStyle(ButtonStyle.Danger);}
function closeRow(id){return new ActionRowBuilder().addComponents(closeButton(id));}
async function closePersonalMenu(interaction){
    const ephemeral=interaction.message?.flags?.has(MessageFlags.Ephemeral);
    await interaction.deferUpdate();
    if(ephemeral)await interaction.deleteReply().catch(()=>interaction.editReply({content:'Menu fermé.',embeds:[],components:[],attachments:[]}).catch(()=>{}));
    else await interaction.message.delete().catch(()=>{});
    return true;
}
async function sendPersonalMenu(message,kind,payload){
    const key=message.channelId+':'+message.author.id+':'+kind;
    const prev=menuRegistry.get(key);
    const sent=await message.reply(payload);
    menuRegistry.set(key,sent);
    if(prev&&prev.id!==sent.id)await prev.delete().catch(()=>{});
    if(menuRegistry.size>1000)menuRegistry.delete(menuRegistry.keys().next().value);
    return sent;
}
module.exports={closeButton,closeRow,closePersonalMenu,sendPersonalMenu};

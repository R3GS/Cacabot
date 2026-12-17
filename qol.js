// Shared owner-only menu helpers. Never attach close controls to public game boards.
const {ActionRowBuilder,ButtonBuilder,ButtonStyle,MessageFlags}=require('discord.js');
const menuRegistry=new Map();
const menuOrigins=new Map();
function closeButton(id){return new ButtonBuilder().setCustomId(id).setLabel('Fermer').setEmoji('🗑️').setStyle(ButtonStyle.Danger);}
function closeRow(id){return new ActionRowBuilder().addComponents(closeButton(id));}
// Enregistrer une origine explicite si un menu a dû être envoyé sans référence Discord.
function rememberMenuOrigin(menu,command){
    if(!menu?.id||!command?.id||command.author?.bot||!command.content?.trimStart().startsWith('!')||menu.channelId!==command.channelId)return;
    menuOrigins.set(menu.id,{id:command.id,ownerId:command.author.id,channelId:command.channelId});
    if(menuOrigins.size>5000)menuOrigins.delete(menuOrigins.keys().next().value);
}
async function closePersonalMenu(interaction,{ownerId=interaction.user.id,originalMessageId=null}={}){
    const menu=interaction.message;
    const ephemeral=menu?.flags?.has(MessageFlags.Ephemeral);
    const origin=menuOrigins.get(menu?.id);
    const channel=menu?.channel||interaction.channel;
    // Les handlers restent responsables de contrôler qui a le droit de fermer.
    // Ne jamais supprimer une annonce du bot, un message quelconque ou une commande d'un tiers.
    const ref=menu?.reference;
    const refId=ref?.messageId&&(!ref.channelId||ref.channelId===channel?.id)?ref.messageId:null;
    const originId=origin?.ownerId===ownerId&&origin.channelId===channel?.id?origin.id:null;
    const commandId=originalMessageId||originId||refId;
    if(!interaction.deferred&&!interaction.replied){
        try{await interaction.deferUpdate();}catch(error){console.warn('[QOL] Fermeture non acquittée :',error?.code||error?.message);return true;}
    }
    if(ephemeral){
        await interaction.deleteReply().catch(()=>interaction.editReply({content:'Menu fermé.',embeds:[],components:[],attachments:[]}).catch(()=>{}));
    }else if(menu){
        await menu.delete().catch(()=>{});
    }
    menuOrigins.delete(menu?.id);
    for(const [key,registered] of menuRegistry)if(registered.id===menu?.id)menuRegistry.delete(key);
    if(commandId&&commandId!==menu?.id&&channel?.messages){
        const command=await channel.messages.fetch(commandId).catch(()=>null);
        if(command?.author?.id===ownerId&&!command.author.bot&&command.content?.trimStart().startsWith('!')){
            await command.delete().catch(()=>{});
        }
    }
    return true;
}
async function sendPersonalMenu(message,kind,payload){
    const key=message.channelId+':'+message.author.id+':'+kind;
    const sent=await message.reply(payload);
    const prev=menuRegistry.get(key);
    menuRegistry.delete(key);menuRegistry.set(key,sent);
    rememberMenuOrigin(sent,message);
    if(prev&&prev.id!==sent.id){menuOrigins.delete(prev.id);await prev.delete().catch(()=>{});}
    if(menuRegistry.size>1000)menuRegistry.delete(menuRegistry.keys().next().value);
    return sent;
}
module.exports={closeButton,closeRow,closePersonalMenu,sendPersonalMenu,rememberMenuOrigin};

'use strict';

const assert = require('node:assert/strict');
const net = require('node:net');
const test = require('node:test');
const { acquireInstanceGuard, getLockPort } = require('../instance-guard.js');

test('verrou : port stable pour un même jeton, sans révéler le jeton', () => {
    assert.equal(getLockPort('jeton-fictif', ''), getLockPort('jeton-fictif', ''));
    assert.throws(() => getLockPort('jeton-fictif', '0'));
    assert.throws(() => getLockPort('', ''));
});

test('verrou : une seconde instance locale est refusée puis le port est libéré', async () => {
    // Réserver un port libre fourni par l'OS, puis le libérer.
    const probe = net.createServer();
    await new Promise((resolve, reject) => {
        probe.once('error', reject);
        probe.listen(0, '127.0.0.1', resolve);
    });
    const port = probe.address().port;
    await new Promise(resolve => probe.close(resolve));

    const first = await acquireInstanceGuard('jeton-fictif', { port });
    try {
        await assert.rejects(
            acquireInstanceGuard('jeton-fictif', { port }),
            /Une autre instance Cacabot/
        );
    } finally {
        await first.release();
    }

    const restarted = await acquireInstanceGuard('jeton-fictif', { port });
    await restarted.release();
});

test('verrou partagé : deux ports locaux différents ne permettent pas deux instances', async () => {
    const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
    const dir=await fs.mkdtemp(path.join(os.tmpdir(),'cacabot-guard-'));
    const free=async()=>{const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;};
    const port1=await free();let port2=await free();while(port2===port1)port2=await free();
    let first;
    try {
        first=await acquireInstanceGuard('shared-test',{port:port1,sharedDir:dir});
        await assert.rejects(acquireInstanceGuard('shared-test',{port:port2,sharedDir:dir}),/Verrou partagé/);
        await first.release();
        const second=await acquireInstanceGuard('shared-test',{port:port2,sharedDir:dir});await second.release();
    } finally {if(first)await first.release();await fs.rm(dir,{recursive:true,force:true});}
});

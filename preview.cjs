'use strict';
const {spawn}=require('node:child_process');
const a=f=>{const i=process.argv.indexOf(f);return i<0?undefined:process.argv[i+1]};
const args=['dev','--local','--ip',a('--host')||'127.0.0.1','--port',a('--port')||process.env.PORT||'8787','--inspector-port',process.env.DECKO_INSPECTOR_PORT||'9234','--persist-to',process.env.DECKO_DO_LOCAL_DIR||'.wrangler/village-dev'];
const mod=require('node:path').join(__dirname,'node_modules','wrangler','bin','wrangler.js');
const proc=spawn(process.execPath,[mod,...args],{cwd:__dirname,stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false',XDG_CONFIG_HOME:process.env.DECKO_WRANGLER_CONFIG_DIR||require('node:path').join(require('node:os').tmpdir(),'decko-wrangler-config')}});
for(const s of ['SIGTERM','SIGINT'])process.on(s,()=>proc.kill(s));
proc.on('exit',c=>process.exitCode=c??0);

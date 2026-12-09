'use strict';
const {mkdirSync,copyFileSync,readFileSync,writeFileSync,readdirSync}=require('node:fs');
const path=require('node:path');
const root=__dirname;
const d=(dir)=>mkdirSync(path.join(root,dir),{recursive:true});
d('dist/assets');d('dist/vendor');
const assets=readdirSync(path.join(root,'assets')).filter(n=>n.endsWith('.webp')).sort();
const files=['index.html','game.js','weather.js','vendor/phaser.min.js',...assets.map(n=>'assets/'+n)];
for(const file of files)copyFileSync(path.join(root,file),path.join(root,'dist',file));
let html=readFileSync(path.join(root,'index.html'),'utf8');
for(const f of ['vendor/phaser.min.js','weather.js','game.js']){
 let src=readFileSync(path.join(root,f),'utf8').replaceAll('</script','<\\/script');
 if(f==='game.js'){
  for(const n of assets)src=src.replaceAll('assets/'+n,'data:image/webp;base64,'+readFileSync(path.join(root,'assets',n)).toString('base64'));
  src=src.replace("if(!/^https?:$/.test(location.protocol))", "if(true)");
 }
 html=html.replace('<script src="'+f+'"></script>','<script>'+src+'</script>');
}
writeFileSync(path.join(root,'덱코 마을 - 플레이.html'),html);
console.log('Built Worker assets and portable solo HTML.');

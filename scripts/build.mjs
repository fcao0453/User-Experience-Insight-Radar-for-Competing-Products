import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..');
const modular=fs.existsSync(path.join(root,'src/index.html'));
let html=fs.readFileSync(path.join(root,modular?'src/index.html':'index.html'),'utf8');
for(const file of modular?['vendor/jszip.min.js','export.js','real-data.js']:[]){const js=fs.readFileSync(path.join(root,'src',file),'utf8').replace(/<\/script/gi,'<\\/script');html=html.replace(`<script src="${file}"></script>`,`<script>\n${js}\n</script>`)}
const modules=['providers.mjs','catalog.mjs','worker.mjs'].map(file=>fs.readFileSync(path.join(root,'server',file),'utf8').replace(/^import .*?;\n/gm,''));
fs.rmSync(path.join(root,'dist'),{recursive:true,force:true});fs.mkdirSync(path.join(root,'dist/server'),{recursive:true});fs.writeFileSync(path.join(root,'dist/server/index.js'),`const APP_HTML=${JSON.stringify(html)};\n`+modules.join('\n'));
// The standalone GitHub Pages build talks to the same hosted backend.
fs.writeFileSync(path.join(root,'index.html'),html);
console.log('Built Worker and standalone HTML with the same frontend');

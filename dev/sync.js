// Deterministic offline build. Each part is a classic script in the shared viewer scope.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8').replace(/\r\n/g,'\n');
const modules='core mrc tiff zn_readers lif cache state zn_look files display native scoring projection panels tracking display_bleach movie stats zn_detect zn_roi zn_edit zn_export batch zn_analysis zn_ui zn_layout zn_3d zn_3dseg zn_space windows'.split(' ');
const version=require('../package.json').version.replace(/\.0$/,'');
const scripts=[read('fzstd.js')+'\n'+read('zstd_wasm.js'), modules.map(n=>read(n+'.js')).join('\n').replaceAll('VERSION_TOKEN',version)];
const hashes=scripts.map(body=>{
  new vm.Script(body);
  return "'sha256-"+crypto.createHash('sha256').update(body).digest('base64')+"'";
});
const html=read('shell.html').replaceAll('VERSION_TOKEN',version).replace('ZN_CSS',()=>read('zn_ui.css'))
  .replace('ZN_HASHES',hashes.join(' ')).replace('<!-- ZN_SCRIPTS -->',()=>scripts.map(s=>'<script>'+s+'</script>').join('\n'));
fs.writeFileSync(path.join(__dirname,'../viewer.html'),html);

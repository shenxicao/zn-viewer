// Deterministic offline build. Each part is a classic script in the shared viewer scope.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'), vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8').replace(/\r\n/g,'\n');
const modules='core mrc tiff video zn_seq zn_readers rec_files lif cache state zn_look files display zn_view native scoring projection panels tracking display_bleach movie stats stim zn_motion zn_tissue zn_detect zn_roi roi_io zn_regions zn_edit zn_export batch zn_analysis zn_control zn_functions zn_ui zn_layout zn_3d zn_3dseg zn_space zn_stim addon_core zn_stack zn_addon zn_addpanel zn_addtools zn_plotdrag zn_addbatch zn_addedit zn_shop zn_proof zn_hash zn_merge zn_gel zn_figure zn_rec zn_custom zn_source zn_tips zn_pages zn_samples zn_update windows zn_lang'.split(' ');
const catalog=require('./addons.js')(),languages=require('./lang.js')();
const version=require('../package.json').version.replace(/\.0$/,'');
const scripts=[read('fzstd.js')+'\n'+read('zstd_wasm.js')+'\n'+read('jxr_wasm.js'), read('jsfive.js'), modules.map(n=>read(n+'.js')).join('\n').replaceAll('VERSION_TOKEN',version).replace('ADDON_CATALOG_TOKEN',()=>JSON.stringify(catalog)).replace('LANG_LIST_TOKEN',()=>JSON.stringify(languages)).replace('ADDON_GUIDE_TOKEN',()=>JSON.stringify(fs.readFileSync(path.join(__dirname,'../addons/AI_GUIDE.md'),'utf8')).replaceAll('</','<\\/')).replace('ADDON_FORMAT_TOKEN',()=>JSON.stringify(fs.readFileSync(path.join(__dirname,'../addons/FORMAT.md'),'utf8')).replaceAll('</','<\\/'))];
const early=[...read('shell.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]); // the light or dark choice, before the first picture of the window
const hashes=[...early,...scripts].map(body=>{
  new vm.Script(body);
  return "'sha256-"+crypto.createHash('sha256').update(body).digest('base64')+"'";
});
const html=read('shell.html').replaceAll('VERSION_TOKEN',version).replace('ZN_CSS',()=>read('zn_ui.css'))
  .replace('ZN_HASHES',hashes.join(' ')).replace('<!-- ZN_SCRIPTS -->',()=>scripts.map(s=>'<script>'+s+'</script>').join('\n'));
fs.writeFileSync(path.join(__dirname,'../viewer.html'),html);
// what this version is made of: tells an installed ZN Viewer whether a quick update is enough (updates.js)
const root=path.join(__dirname,'..'),pkg=require('../package.json');
fs.writeFileSync(path.join(root,'update.json'),JSON.stringify({api:1,version:pkg.version,core:require('../updates.js').coreOf(root,pkg.devDependencies.electron),page:{bytes:Buffer.byteLength(html),sha256:crypto.createHash('sha256').update(html).digest('hex')}},null,1)+'\n');

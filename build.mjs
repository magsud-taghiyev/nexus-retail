import {readFile, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build, stop} from 'esbuild-wasm';

const project = fileURLToPath(new URL('./',import.meta.url));
try {
  const result = await build({
    absWorkingDir:project,
    entryPoints:['src/main.jsx'],
    entryNames:'assets/nexus-[hash]',
    outdir:'dist',
    format:'esm',
    jsx:'automatic',
    bundle:true,
    minify:true,
    metafile:true,
    target:['chrome110','firefox115','safari16.4']
  });
  const [script, details] = Object.entries(result.metafile.outputs).find(([,value])=>value.entryPoint==='src/main.jsx');
  const assetPath = path=>path.replace(/^dist[\\/]/,'/').replaceAll('\\','/');
  const template = await readFile(new URL('./index.html',import.meta.url),'utf8');
  const html = template.replace('</head>','  <link rel="stylesheet" href="' + assetPath(details.cssBundle) + '" />\n  </head>')
    .replace('/src/main.jsx',assetPath(script));
  await writeFile(new URL('./dist/index.html',import.meta.url),html);
  console.log('Nexus Retail production bundle built.');
} finally {
  stop();
}

import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');
const options = {
  entryPoints: ['src/index.ts'],
  bundle: true,
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  format: 'iife',
  target: ['es2018'],
  outfile: '../server/public/hostpog.js',
  legalComments: 'none',
  logLevel: 'info',
};

if (watch) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
} else {
  const res = await esbuild.build({ ...options, metafile: true });
  const out = Object.values(res.metafile.outputs)[0];
  console.log(`hostpog.js: ${(out.bytes / 1024).toFixed(1)} KB`);
}

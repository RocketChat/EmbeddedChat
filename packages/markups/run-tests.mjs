import esbuild from 'esbuild';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const stubAll = {
  name: 'stub-all',
  setup(build) {
    build.onResolve({ filter: /(^[^./]|\.\.\/react)/ }, (a) =>
      a.path.startsWith('node:') ? { external: true } : { path: a.path, namespace: 's' }
    );
    build.onLoad({ filter: /.*/, namespace: 's' }, () => ({
      contents: `
        const fn = new Proxy(function () { return fn; }, {
          get: (_, k) => k === 'createElement' ? (t, p, ...c) => ({ type: t, props: { ...p, children: c } }) : k === 'theme' ? { colors: { info: '#00f', warningForeground: '#f00' } } : fn,
          apply: () => fn,
          construct: () => fn,
        });
        export default fn;
        export const createContext = () => fn;
        export const useContext = () => fn;
        export const useMemo = (cb) => cb();
        export const useState = (v) => [v, fn];
        export const useEffect = fn;
        export const useCallback = (cb) => cb;
        export const useRef = (v) => ({ current: v });
        export const useTheme = () => fn;
        export const useUserStore = () => fn;
        export const css = () => '';
        export const Box = ({ children }) => children;
        export const CheckBox = () => null;
        export const Tooltip = ({ children }) => children;
        export const Light = () => null;
        export const darken = (c) => c;
        export const vs = {};
        export const monokai = {};
      `,
      loader: 'js',
    }));
  },
};

try {
  await esbuild.build({
    entryPoints: ['src/Markup.test.mjs'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'es2020',
    loader: { '.js': 'jsx' },
    plugins: [stubAll],
    outfile: '.test-bundle.cjs',
  });
  execFileSync(process.execPath, ['--test', '.test-bundle.cjs'], { stdio: 'inherit' });
} finally {
  fs.rmSync('.test-bundle.cjs', { force: true });
}

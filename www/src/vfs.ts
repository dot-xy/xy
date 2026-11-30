export interface VirtualFile {
  /** Path relative to `src/files/`, e.g. `"home.xy"` or `"strands/hello-world.xy"` */
  path: string;
  /** Basename, e.g. `"home.xy"` or `"hello-world.xy"` */
  name: string;
  /** Clean URL route, e.g. `"/"`, `"/xy/"`, `"/strands/hello-world/"` */
  route: string;
  /** Initial plaintext contents from disk */
  initialContent: string;
}

export interface DirectoryNode {
  name: string;
  folders: DirectoryNode[];
  files: VirtualFile[];
}

const rawFiles = import.meta.glob<string>('./files/**/*.xy', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export function pathToRoute(filePath: string): string {
  const slug = filePath.replace(/\.xy$/, '');
  if (slug === 'home' || slug === 'index') return '/';
  return `/${slug.replace(/\/index$/, '')}/`;
}

export function normalizeRoute(pathname: string): string {
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/index\.html$/, '/');
  return clean.endsWith('/') ? clean : `${clean}/`;
}

export const INITIAL_FILES: VirtualFile[] = Object.entries(rawFiles)
  .map(([globPath, initialContent]) => {
    const path = globPath.replace(/^\.\.?\/files\//, '');
    const name = path.slice(path.lastIndexOf('/') + 1);
    const route = pathToRoute(path);
    return { path, name, route, initialContent };
  })
  .sort((a, b) => {
    if (a.route === '/') return -1;
    if (b.route === '/') return 1;
    return a.path.localeCompare(b.path);
  });

export function resolveFileByRoute(pathname: string): VirtualFile {
  const normalized = normalizeRoute(pathname);
  return INITIAL_FILES.find((f) => f.route === normalized) ?? INITIAL_FILES[0];
}

export function buildDirectoryTree(files: VirtualFile[]): DirectoryNode {
  const root: DirectoryNode = { name: '', folders: [], files: [] };

  for (const file of files) {
    const parts = file.path.split('/');
    let current = root;

    for (let i = 0; i < parts.length - 1; i++) {
      const folderName = parts[i];
      let next = current.folders.find((f) => f.name === folderName);
      if (!next) {
        next = { name: folderName, folders: [], files: [] };
        current.folders.push(next);
      }
      current = next;
    }

    current.files.push(file);
  }

  return root;
}

export const DIRECTORY_TREE = buildDirectoryTree(INITIAL_FILES);

import { useEffect, useState } from 'preact/hooks';
import {
  DIRECTORY_TREE,
  INITIAL_FILES,
  resolveFileByRoute,
  type DirectoryNode,
  type VirtualFile,
} from '../vfs';
import { EditorRuler } from './EditorRuler';

interface TreeBranchProps {
  node: DirectoryNode;
  activePath: string;
  onSelect: (file: VirtualFile) => void;
}

function TreeBranch({ node, activePath, onSelect }: TreeBranchProps) {
  return (
    <>
      {node.files.map((file) => {
        const active = file.path === activePath;
        return (
          <li key={file.path}>
            <a
              href={file.route}
              class="tree-link"
              aria-current={active ? 'page' : undefined}
              onClick={(e) => {
                if (
                  e.defaultPrevented ||
                  e.button !== 0 ||
                  e.metaKey ||
                  e.ctrlKey ||
                  e.shiftKey ||
                  e.altKey
                ) {
                  return;
                }
                e.preventDefault();
                onSelect(file);
              }}
            >
              {file.name}
            </a>
          </li>
        );
      })}
      {node.folders.map((folder) => (
        <li key={folder.name}>
          <div class="tree-folder">{folder.name}/</div>
          <ul class="tree-children">
            <TreeBranch
              node={folder}
              activePath={activePath}
              onSelect={onSelect}
            />
          </ul>
        </li>
      ))}
    </>
  );
}

export interface WorkspaceProps {
  initialRoute?: string;
}

export function Workspace({ initialRoute = '/' }: WorkspaceProps) {
  const [activePath, setActivePath] = useState(
    () => resolveFileByRoute(initialRoute).path,
  );
  const [buffers, setBuffers] = useState<Record<string, string>>(() =>
    Object.fromEntries(INITIAL_FILES.map((f) => [f.path, f.initialContent])),
  );

  useEffect(() => {
    const syncFromLocation = () => {
      const file = resolveFileByRoute(window.location.pathname);
      setActivePath(file.path);
      document.title = `${file.path} — xy`;
    };

    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, []);

  const selectFile = (file: VirtualFile) => {
    if (window.location.pathname !== file.route) {
      window.history.pushState(null, '', file.route);
    }
    setActivePath(file.path);
    document.title = `${file.path} — xy`;
  };

  const content = buffers[activePath] ?? '';
  const updateBuffer = (next: string) => {
    setBuffers((prev) => ({ ...prev, [activePath]: next }));
  };

  return (
    <div class="workspace">
      <aside class="directory" aria-label="Directory">
        <nav aria-label="Workspace files">
          <ul class="tree">
            <TreeBranch
              node={DIRECTORY_TREE}
              activePath={activePath}
              onSelect={selectFile}
            />
          </ul>
        </nav>
      </aside>

      <main class="editor">
        <div class="pane-header">{activePath}</div>
        <EditorRuler
          value={content}
          onChange={updateBuffer}
          ariaLabel={activePath}
        />
      </main>

      <aside class="terminal" aria-label="Terminal">
        <div class="terminal-body">
          <span class="terminal-prompt">%</span>
        </div>
      </aside>
    </div>
  );
}

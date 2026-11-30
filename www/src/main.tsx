import { hydrate, render } from 'preact';
import './styles/global.css';
import { Workspace } from './components/Workspace';

const root = document.getElementById('app');
if (root) {
  const app = <Workspace initialRoute={window.location.pathname} />;
  if (root.hasChildNodes()) {
    hydrate(app, root);
  } else {
    render(app, root);
  }
}

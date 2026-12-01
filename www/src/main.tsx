import { render } from 'preact';
import './styles/global.css';
import { Editor } from './editor/Editor';

const root = document.getElementById('app');
if (root) {
  render(<Editor />, root);
}

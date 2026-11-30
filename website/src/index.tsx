import { hydrateRoot } from 'react-dom/client';
import { App } from './App';
import './style.css';

const root = document.getElementById('root');
if (!root) throw Error('MissingDocumentationRoot');
hydrateRoot(root, <App initialPath={location.pathname.replace(/\/$/, '') || '/'} />);

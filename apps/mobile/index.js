import { registerRootComponent } from 'expo';
import App from './App';
import { installErrorHandlers } from './src/state/crashStore';

installErrorHandlers();

registerRootComponent(App);

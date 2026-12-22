// Jest setup provided by Grafana scaffolding
import './.config/jest-setup';
import { MessageChannel } from 'worker_threads';

// The React scheduler opens a channel on import and never closes it, which keeps the Jest worker alive.
const channels = [];

global.MessageChannel = class extends MessageChannel {
  constructor() {
    super();
    channels.push(this);
  }
};

afterAll(() => channels.forEach(({ port1 }) => port1.close()));

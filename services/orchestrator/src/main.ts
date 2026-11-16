import { readConfig } from './config.js';
import { connectGateway } from './client.js';
import { createOrchestratorApp } from './server.js';

const config=readConfig();const gateway=await connectGateway(config);
const server=createOrchestratorApp(config,gateway).listen(config.port,'0.0.0.0');
const stop=()=>server.close(()=>void gateway.close().finally(()=>process.exit(0)));
process.once('SIGTERM',stop);process.once('SIGINT',stop);

import express from 'express';
import http from 'node:http';
import path from 'path';
import { fileURLToPath } from 'url';
import { server as wisp, logging as wispLogging } from '@mercuryworkshop/wisp-js/server';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';
const webAppDir = path.join(__dirname, 'script', 'Apps', 'Web');

app.get(['/sw.js', '/script/Apps/Web/sw.js'], (req, res) => {
  res.setHeader('Service-Worker-Allowed', '/');
  res.sendFile(path.join(webAppDir, 'sw.js'));
});

app.use('/scramjet', express.static(path.join(webAppDir, 'scramjet')));
app.use('/controller', express.static(path.join(webAppDir, 'controller')));
app.use('/assets', express.static(path.join(webAppDir, 'assets')));
app.get('/icon.png', (req, res) => {
  res.sendFile(path.join(webAppDir, 'icon.png'));
});

app.use(express.static(__dirname, { dotfiles: 'ignore' }));

app.use((req, res, next) => {
  if (req.method === 'GET' && req.accepts('html')) {
    return res.sendFile(path.join(__dirname, 'index.html'));
  }
  next();
});

wispLogging.set_level(wispLogging.ERROR);

const httpServer = http.createServer(app);
httpServer.on('upgrade', (req, socket, head) => {
  if (req.url?.startsWith('/wisp/')) {
    wisp.routeRequest(req, socket, head);
  } else {
    socket.destroy();
  }
});

httpServer.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
